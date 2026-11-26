import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProductDTO } from './dto/create-product.dto';
import { Prisma, Product, Category } from '../../../generated/prisma/client';
import { UpdateProductDTO } from './dto/update-product.dto';
import { QueryProductsDTO } from './dto/query-products.dto';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class ProductsService {
  constructor(
    private prisma: PrismaService,
    private redisService: RedisService,
  ) {}

  async create(createProductDTO: CreateProductDTO) {
    const category = await this.prisma.category.findUnique({
      where: { id: createProductDTO.categoryId },
    });
    if (!category) throw new BadRequestException('Invalid category ID');

    const existingSku = await this.prisma.product.findUnique({
      where: { sku: createProductDTO.sku },
    });

    if (existingSku) {
      throw new ConflictException('Product with this SKU already exists');
    }

    const product = await this.prisma.product.create({
      data: {
        ...createProductDTO,
        price: new Prisma.Decimal(createProductDTO.price),
      },
      include: {
        category: true,
      },
    });

    await this.redisService.delByPattern('products:*');

    return this.formatProduct(product);
  }

  async findAll(queryDTO: QueryProductsDTO) {
    const { category, isActive, search, page = 1, limit = 10 } = queryDTO;

    const cacheKey = `products:${JSON.stringify({ category, isActive, search, page, limit })}`;
    const cachedProducts = await this.redisService.get(cacheKey);
    if (cachedProducts) {
      return JSON.parse(cachedProducts);
    }
    const where: Prisma.ProductWhereInput = {};

    if (category) {
      where.categoryId = category;
    }

    if (isActive !== undefined) {
      where.isActive = isActive;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const total = await this.prisma.product.count({ where });

    const products = await this.prisma.product.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: { category: true },
    });

    const result = {
      data: products.map((product) => this.formatProduct(product)),

      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
    const ttl = 600 + Math.floor(Math.random() * 60);
    await this.redisService.set(cacheKey, JSON.stringify(result), ttl);

    return result;
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    return this.formatProduct(product);
  }

  async update(id: string, updateProductDTO: UpdateProductDTO) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    if (updateProductDTO.sku && updateProductDTO.sku !== existing.sku) {
      const skuTaken = await this.prisma.product.findUnique({
        where: { sku: updateProductDTO.sku },
      });
      if (skuTaken) {
        throw new ConflictException('Product with this SKU already exists');
      }
    }

    const updatedData: any = { ...updateProductDTO };
    if (updateProductDTO.price !== undefined) {
      updatedData.price = new Prisma.Decimal(updateProductDTO.price);
    }

    const updatedProduct = await this.prisma.product.update({
      where: { id },
      data: updatedData,
      include: { category: true },
    });

    await this.redisService.delByPattern('products:*');

    return this.formatProduct(updatedProduct);
  }

  async updateStock(id: string, quantity: number) {
    const existing = await this.prisma.product.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Product not found');

    const newStock = existing.stock + quantity;
    if (newStock < 0) {
      throw new BadRequestException(
        'Stock adjustment would result in negative stock',
      );
    }

    const updatedProduct = await this.prisma.product.update({
      where: { id },
      data: { stock: newStock },
      include: { category: true },
    });

    await this.redisService.delByPattern('products:*');

    return this.formatProduct(updatedProduct);
  }

  async remove(id: string) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
      include: {
        orderItems: true,
        cartItems: true,
      },
    });
    if (!existing) throw new NotFoundException('Product not found');

    if (existing.orderItems.length > 0 || existing.cartItems.length > 0) {
      throw new BadRequestException(
        'Cannot delete product that is part of existing orders or carts',
      );
    }
    await this.prisma.product.delete({ where: { id } });
    await this.redisService.delByPattern('products:*');

    return { message: 'Product deleted successfully' };
  }

  private formatProduct(product: Product & { category: Category }) {
    return {
      ...product,
      price: Number(product.price),
      category: product.category.name,
    };
  }
}
