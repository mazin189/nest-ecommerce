import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateOrderDTO } from './dto/create-order.dto';
import { CouponType, OrderStatus } from '../../../generated/prisma/enums';
import { QueryOrdersDTO } from './dto/query-orders.dto';
import {
  Order,
  OrderItem,
  Prisma,
  Product,
  User,
} from '../../../generated/prisma/client';
import { UpdateOrderDTO } from './dto/update-order.dto';
import { UpdateMyOrderDTO } from './dto/update-my-order.dto';
import { SocketService } from '../socket/socket.service';
import { orderCancellationQueue } from '../../queues/order-cancellation.queue';

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
    private readonly socketService: SocketService,
  ) {}

  async findAll(userId: string, queryDTO: QueryOrdersDTO) {
    const { status, search, page = 1, limit = 10 } = queryDTO;
    const where: Prisma.OrderWhereInput = { userId };
    const skip = (page - 1) * limit;

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [{ id: { contains: search, mode: 'insensitive' } }];
    }

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        include: {
          orderItems: {
            include: {
              product: true,
            },
          },
          user: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map((order) => this.map(order)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findAllForAdmin(queryDTO: QueryOrdersDTO) {
    const { status, search, page = 1, limit = 10 } = queryDTO;
    const where: Prisma.OrderWhereInput = {};
    const skip = (page - 1) * limit;
    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { id: { contains: search, mode: 'insensitive' } },
        { orderNumber: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        include: {
          orderItems: {
            include: {
              product: true,
            },
          },
          user: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders.map((order) => this.map(order)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string, userId?: string) {
    const where: Prisma.OrderWhereInput = { id };

    if (userId) where.userId = userId;

    const order = await this.prisma.order.findFirst({
      where,
      include: {
        orderItems: {
          include: { product: true },
        },
        user: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    return this.wrap(order);
  }

  async update(id: string, updateOrderDTO: UpdateOrderDTO) {
    const existing = await this.prisma.order.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Order not found');
    }

    const result = await this.updateOrderData(id, updateOrderDTO);

    if (updateOrderDTO.status && updateOrderDTO.status !== existing.status) {
      this.socketService.sendToRoom(
        `user_${existing.userId}`,
        'orderStatusUpdated',
        {
          orderId: id,
          status: updateOrderDTO.status,
        },
      );
    }

    return result;
  }

  async updateMyOrder(id: string, updateDTO: UpdateMyOrderDTO, userId: string) {
    const existing = await this.prisma.order.findFirst({
      where: {
        id,
        userId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Order not found');
    }

    if (existing.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Only pending orders can be updated');
    }

    return this.updateOrderData(id, updateDTO);
  }

  async cancel(id: string, userId?: string) {
    const where: any = { id };

    if (userId) where.userId = userId;

    const order = await this.prisma.order.findFirst({
      where,
      include: {
        orderItems: true,
        user: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.status !== OrderStatus.PENDING) {
      throw new BadRequestException('Only pending orders can be cancelled');
    }

    const cancelled = await this.prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id, status: OrderStatus.PENDING },
        data: { status: OrderStatus.CANCELLED },
      });

      if (result.count === 0) {
        throw new BadRequestException('Order is no longer pending');
      }

      await tx.$executeRaw`
      UPDATE "products" AS p
      SET stock = p.stock + v.quantity
      FROM (
        VALUES
        ${Prisma.join(
          order.orderItems.map(
            (item) => Prisma.sql`(${item.productId},${item.quantity}::integer)`,
          ),
        )}
      ) AS v(id,quantity)
      where p.id = v.id
      `;

      return tx.order.findUniqueOrThrow({
        where: { id },
        include: {
          orderItems: {
            include: {
              product: true,
            },
          },
          user: true,
        },
      });
    });

    return this.wrap(cancelled);
  }

  async create(userId: string, createOrderDTO: CreateOrderDTO) {
    const { items, shippingAddress, couponCode } = createOrderDTO;

    const productIds = items.map((item) => item.productId);

    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    for (const item of items) {
      const product = products.find((p) => p.id === item.productId);

      if (!product) {
        throw new NotFoundException('Product with ID not found');
      }

      if (product.stock < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for product ${product.name}. Available: ${product.stock}, Requested: ${item.quantity}`,
        );
      }
    }

    const total = items.reduce((sum, item) => {
      const product = products.find((p) => p.id === item.productId)!;
      return sum + Number(product.price) * item.quantity;
    }, 0);

    let discount = 0;
    let couponId: string | undefined;
    let normalizedCouponCode: string | undefined;

    if (couponCode) {
      normalizedCouponCode = couponCode.trim().toUpperCase();

      const coupon = await this.prisma.coupon.findUnique({
        where: { code: normalizedCouponCode },
      });

      if (!coupon) {
        throw new NotFoundException('Coupon not found');
      }

      if (!coupon.isActive) {
        throw new BadRequestException('Coupon is not active');
      }

      const now = new Date();

      if (coupon.startsAt && now < coupon.startsAt) {
        throw new BadRequestException('Coupon is not available yet');
      }

      if (coupon.expiresAt && now > coupon.expiresAt) {
        throw new BadRequestException('Coupon has expired');
      }

      if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
        throw new BadRequestException('Coupon usage limit reached');
      }

      if (total < Number(coupon.minOrderAmount)) {
        throw new BadRequestException(
          'Order amount does not meet the minimum requirement',
        );
      }

      if (coupon.type === CouponType.PERCENTAGE) {
        discount = (total * Number(coupon.value)) / 100;
      } else {
        discount = Number(coupon.value);
      }

      if (coupon.maxDiscount !== null) {
        discount = Math.min(discount, Number(coupon.maxDiscount));
      }

      discount = Math.min(discount, total);
      discount = Number(discount.toFixed(2));

      couponId = coupon.id;
    }

    const finalTotal = Number((total - discount).toFixed(2));

    const latestCart = await this.prisma.cart.findFirst({
      where: {
        userId,
        checkout: false,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const order = await this.prisma.$transaction(async (tx) => {
      if (couponId) {
        await tx.coupon.update({
          where: { id: couponId },
          data: {
            usedCount: {
              increment: 1,
            },
          },
        });
      }

      const newOrder = await tx.order.create({
        data: {
          userId,
          status: OrderStatus.PENDING,
          totalAmount: finalTotal,
          shippingAddress,
          cartId: latestCart?.id,
          couponId,
          couponCode: normalizedCouponCode,
          discount,
          orderItems: {
            create: items.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: Number(
                products.find((p) => p.id === item.productId)!.price,
              ),
            })),
          },
        },
        include: {
          orderItems: {
            include: {
              product: true,
            },
          },
          user: true,
        },
      });

      const updatedCount = await tx.$executeRaw`
  UPDATE "products" AS p
  SET stock = p.stock - v.quantity
  FROM (
    VALUES
      ${Prisma.join(
        items.map(
          (item) => Prisma.sql`(${item.productId}, ${item.quantity}::integer)`,
        ),
      )}
  ) AS v(id, quantity)
  WHERE p.id = v.id
    AND p.stock >= v.quantity
`;

      if (updatedCount !== items.length) {
        throw new BadRequestException(
          'Insufficient stock or product not found',
        );
      }
      return newOrder;
    });

    await orderCancellationQueue.add(
      'cancel-order',
      { orderId: order.id },
      { delay: 45 * 60 * 1000, jobId: order.id },
    );

    this.socketService.sendToRoom('admins', 'newOrder', {
      id: order.id,
      totalAmount: order.totalAmount,
      status: order.status,
    });

    return this.wrap(order);
  }

  async cancelExpiredOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { orderItems: true },
    });

    if (!order || order.status !== OrderStatus.PENDING) {
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id: orderId, status: OrderStatus.PENDING },
        data: { status: OrderStatus.CANCELLED },
      });
      if (result.count === 0) {
        return;
      }

      await tx.$executeRaw`
  UPDATE "products" AS p
  SET stock = p.stock + v.quantity
  FROM (
    VALUES
      ${Prisma.join(
        order.orderItems.map(
          (item) => Prisma.sql`(${item.productId}, ${item.quantity}::integer)`,
        ),
      )}
  ) AS v(id, quantity)
  WHERE p.id = v.id
`;
    });
  }

  private wrap(
    order: Order & {
      orderItems: (OrderItem & { product: Product })[];
      user?: User;
    },
  ) {
    return {
      success: true,
      message: 'Order retreived successfully',
      data: this.map(order),
    };
  }

  private async updateOrderData(
    id: string,
    data: UpdateOrderDTO | UpdateMyOrderDTO,
  ) {
    const updatedOrder = await this.prisma.order.update({
      where: { id },
      data,
      include: {
        orderItems: {
          include: { product: true },
        },
        user: true,
      },
    });

    return this.wrap(updatedOrder);
  }

  private map(
    order: Order & {
      orderItems: (OrderItem & { product: Product })[];
      user?: User;
    },
  ) {
    return {
      id: order.id,
      userId: order.userId,
      status: order.status,
      total: Number(order.totalAmount),
      couponCode: order.couponCode,
      discount: Number(order.discount),
      shippingAddress: order.shippingAddress ?? '',
      items: order.orderItems.map((item) => ({
        id: item.id,
        productId: item.productId,
        productName: item.product.name,
        quantity: item.quantity,
        price: Number(item.price),
        subtotal: Number(item.price) * item.quantity,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      })),
      ...(order.user && {
        userEmail: order.user.email,
        userName:
          `${order.user.firstName || ''} ${order.user.lastName || ''}`.trim(),
      }),
      createAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }
}
