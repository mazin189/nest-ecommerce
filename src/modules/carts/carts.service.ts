import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Cart,
  CartItem,
  Prisma,
  Product,
  User,
} from '../../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AddCartItemDTO } from './dto/add-cart-item.dto';
import { QueryCartsDTO } from './dto/query-carts.dto';
import { UpdateCartItemDTO } from './dto/update-cart-item.dto';

@Injectable()
export class CartsService {
  constructor(private prisma: PrismaService) {}

  async addItem(userId: string, addCartItemDTO: AddCartItemDTO) {
    const { productId, quantity } = addCartItemDTO;

    const cartItem = await this.prisma.$transaction(async (tx) => {
      const cart = await tx.cart.findFirst({
        where: { userId, checkout: false },
      });

      if (!cart) {
        throw new NotFoundException('Active cart not found');
      }

      const product = await tx.product.findUnique({
        where: { id: productId },
      });

      if (!product) {
        throw new NotFoundException('Product not found');
      }

      if (!product.isActive) {
        throw new BadRequestException('Product is not available');
      }

      const existingItem = await tx.cartItem.findFirst({
        where: {
          cartId: cart.id,
          productId,
        },
      });
      const updatedQuantity = (existingItem?.quantity ?? 0) + quantity;

      if (updatedQuantity > product.stock) {
        throw new BadRequestException(
          `Insufficient stock. Available: ${product.stock}, Requested: ${updatedQuantity}`,
        );
      }

      if (existingItem) {
        return tx.cartItem.update({
          where: { id: existingItem.id },
          data: {
            quantity: updatedQuantity,
          },
          include: { product: true },
        });
      }

      return tx.cartItem.create({
        data: {
          cartId: cart.id,
          productId,
          quantity,
        },
        include: { product: true },
      });
    });

    return {
      success: true,
      message: 'Cart item added successfully',
      data: this.mapCartItem(cartItem),
    };
  }

  async updateItem(
    userId: string,
    itemId: string,
    updateCartItemDTO: UpdateCartItemDTO,
  ) {
    const cartItem = await this.prisma.cartItem.findFirst({
      where: {
        id: itemId,
        cart: {
          is: {
            userId,
            checkout: false,
          },
        },
      },
      include: { product: true },
    });

    if (!cartItem) {
      throw new NotFoundException('Cart item not found');
    }

    if (!cartItem.product.isActive) {
      throw new BadRequestException('Product is not available');
    }

    if (updateCartItemDTO.quantity > cartItem.product.stock) {
      throw new BadRequestException(
        `Insufficient stock. Available: ${cartItem.product.stock}`,
      );
    }

    const updatedCartItem = await this.prisma.cartItem.update({
      where: { id: cartItem.id },
      data: { quantity: updateCartItemDTO.quantity },
      include: { product: true },
    });

    return {
      success: true,
      message: 'Cart item updated successfully',
      data: this.mapCartItem(updatedCartItem),
    };
  }

  async removeItem(userId: string, itemId: string) {
    const cartItem = await this.prisma.cartItem.findFirst({
      where: {
        id: itemId,
        cart: {
          is: {
            userId,
            checkout: false,
          },
        },
      },
    });

    if (!cartItem) {
      throw new NotFoundException('Cart item not found');
    }

    await this.prisma.cartItem.delete({ where: { id: cartItem.id } });

    return {
      success: true,
      message: 'Cart item deleted successfully',
    };
  }

  async clearItems(userId: string) {
    const cart = await this.prisma.cart.findFirst({
      where: { userId, checkout: false },
    });

    if (!cart) {
      throw new NotFoundException('Active cart not found');
    }

    const result = await this.prisma.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    return {
      success: true,
      message: 'Cart items deleted successfully',
      data: { deletedCount: result.count },
    };
  }

  async create(userId: string) {
    const existingCart = await this.prisma.cart.findFirst({
      where: { userId, checkout: false },
      select: { id: true },
    });

    if (existingCart) {
      throw new ConflictException('An active cart already exists');
    }

    const cart = await this.prisma.cart.create({
      data: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        cartItems: {
          include: {
            product: true,
          },
        },
      },
    });

    return {
      success: true,
      message: 'Cart created successfully',
      data: this.mapCart(cart),
    };
  }

  async findMine(userId: string) {
    const cart = await this.prisma.cart.findFirst({
      where: { userId, checkout: false },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        cartItems: {
          include: {
            product: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!cart) {
      throw new NotFoundException('Active cart not found');
    }

    return {
      success: true,
      message: 'Cart retrieved successfully',
      data: this.mapCart(cart),
    };
  }

  async removeMine(userId: string) {
    const cart = await this.prisma.cart.findFirst({
      where: { userId, checkout: false },
    });

    if (!cart) {
      throw new NotFoundException('Active cart not found');
    }

    await this.prisma.cart.delete({ where: { id: cart.id } });

    return {
      success: true,
      message: 'Cart deleted successfully',
    };
  }

  async findAll(queryDTO: QueryCartsDTO) {
    const { page = 1, limit = 10 } = queryDTO;
    const where: Prisma.CartWhereInput = {};

    const [carts, total] = await Promise.all([
      this.prisma.cart.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          cartItems: {
            include: {
              product: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.cart.count({ where }),
    ]);

    return {
      data: carts.map((cart) => this.mapCart(cart)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const cart = await this.prisma.cart.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        cartItems: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!cart) {
      throw new NotFoundException('Cart not found');
    }

    return {
      success: true,
      message: 'Cart retrieved successfully',
      data: this.mapCart(cart),
    };
  }

  private mapCart(
    cart: Cart & {
      user: Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>;
      cartItems: (CartItem & {
        product: Product;
      })[];
    },
  ) {
    return {
      id: cart.id,
      userId: cart.userId,
      checkout: cart.checkout,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
      user: cart.user,
      cartItems: cart.cartItems.map((item) => ({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        product: {
          ...item.product,
          price: item.product.price.toNumber(),
        },
      })),
    };
  }

  private mapCartItem(cartItem: CartItem & { product: Product }) {
    return {
      id: cartItem.id,
      cartId: cartItem.cartId,
      productId: cartItem.productId,
      quantity: cartItem.quantity,
      createdAt: cartItem.createdAt,
      updatedAt: cartItem.updatedAt,
      product: {
        ...cartItem.product,
        price: cartItem.product.price.toNumber(),
      },
    };
  }
}
