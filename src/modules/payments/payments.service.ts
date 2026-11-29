import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import Stripe from 'stripe';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePaymentIntentDTO } from './dto/create-payment-intent.dto';
import { PaymentStatus } from '../../../generated/prisma/enums';
import { ConfirmPaymentDTO } from './dto/confirm-payment.dto';
import { Payment, Prisma } from '../../../generated/prisma/client';

type PaymentWithRelations = Prisma.PaymentGetPayload<{
  include: {
    order: {
      select: {
        id: true;
        orderNumber: true;
        status: true;
        totalAmount: true;
      };
    };
    user: {
      select: {
        id: true;
        email: true;
        firstName: true;
        lastName: true;
      };
    };
  };
}>;

@Injectable()
export class PaymentsService {
  private stripe: Stripe;

  constructor(private prisma: PrismaService) {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2026-10-28.endive',
    });
  }

  async createPaymentIntent(
    userId: string,
    createPaymentIntentDTO: CreatePaymentIntentDTO,
    IdempotencyKey: string,
  ) {
    if (!IdempotencyKey) {
      throw new BadRequestException('Idempotency-Key header is required');
    }

    const { orderId, currency = 'usd' } = createPaymentIntentDTO;

    const paymentByKey = await this.prisma.payment.findUnique({
      where: { IdempotencyKey },
    });

    if (paymentByKey) {
      if (paymentByKey.orderId !== orderId || paymentByKey.userId !== userId) {
        throw new BadRequestException(
          'Idempotency-Key already used for another request',
        );
      }
      const paymentIntent = await this.stripe.paymentIntents.retrieve(
        paymentByKey.transactionId!,
      );
      return {
        success: true,
        data: {
          clientSecret: paymentIntent.client_secret,
          paymentIntentId: paymentIntent.id,
          paymentId: paymentByKey.id,
        },
        message: 'Payment already created for this request',
      };
    }

    const order = await this.prisma.order.findFirst({
      where: { id: orderId, userId },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const existingPayment = await this.prisma.payment.findFirst({
      where: { orderId },
    });

    if (existingPayment && existingPayment.status === PaymentStatus.COMPLETED) {
      throw new BadRequestException('payment already completed for this order');
    }

    const amount = order.totalAmount.toNumber();

    const paymentIntent = await this.stripe.paymentIntents.create(
      {
        amount: Math.round(amount * 100),
        currency,
        metadata: { orderId, userId },
      },
      {
        idempotencyKey: IdempotencyKey,
      },
    );

    const payment = await this.prisma.payment.create({
      data: {
        orderId,
        userId,
        amount,
        currency,
        status: PaymentStatus.PENDING,
        paymentMethod: 'STRIPE',
        transactionId: paymentIntent.id,
        IdempotencyKey,
      },
    });

    return {
      success: true,
      data: {
        clientSecret: paymentIntent.client_secret!,
        paymentIntentId: paymentIntent.id,
        paymentId: payment.id,
      },
      message: 'Payment intent created successfully',
    };
  }

  async confirmPayment(userId: string, confirmPaymentDTO: ConfirmPaymentDTO) {
    const { orderId, paymentIntentId } = confirmPaymentDTO;

    const payment = await this.prisma.payment.findFirst({
      where: {
        orderId,
        userId,
        transactionId: paymentIntentId,
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (payment.status === PaymentStatus.COMPLETED) {
      return {
        success: true,
        data: this.mapToPaymentResponse(payment),
        message: 'Payment confirmed successfully',
      };
    }

    const paymentIntent =
      await this.stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.status !== 'succeeded') {
      throw new BadRequestException('Payment not successful');
    }

    const updatedPayment = await this.prisma.$transaction(async (tx) => {
      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: PaymentStatus.PENDING,
        },
        data: {
          status: PaymentStatus.COMPLETED,
        },
      });

      if (result.count === 0) {
        const currentPayment = await tx.payment.findUniqueOrThrow({
          where: { id: payment.id },
        });

        if (currentPayment.status === PaymentStatus.COMPLETED) {
          return currentPayment;
        }

        throw new BadRequestException('Payment cannot be confirmed');
      }

      await tx.order.update({
        where: { id: orderId },
        data: { status: 'PROCESSING' },
      });

      return tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
      });
    });

    const order = await this.prisma.order.findFirst({
      where: { id: orderId },
    });

    if (order?.cartId) {
      await this.prisma.cart.update({
        where: { id: order.cartId },
        data: { checkout: true },
      });
    }

    return {
      success: true,
      data: this.mapToPaymentResponse(updatedPayment),
      message: 'Payment confirmed successfully',
    };
  }

  async findAll(userId: string) {
    const payments = await this.prisma.payment.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return {
      success: true,
      data: payments.map((payment) => this.mapToPaymentResponse(payment)),
      message: 'Payments retrieved successfully',
    };
  }

  async findOne(id: string, userId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, userId },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return {
      success: true,
      data: this.mapToPaymentResponse(payment),
      message: 'Payment retrieved successfully',
    };
  }

  async findByOrder(orderId: string, userId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { orderId, userId },
    });

    return {
      success: true,
      data: payment ? this.mapToPaymentResponse(payment) : null,
      message: 'Payment retrieved successfully',
    };
  }

  private mapToPaymentResponse(payment: Payment | PaymentWithRelations) {
    return {
      id: payment.id,
      orderId: payment.orderId,
      userId: payment.userId,
      currency: payment.currency,
      amount: payment.amount.toNumber(),
      status: payment.status,
      paymentMethod: payment.paymentMethod,
      transactionId: payment.transactionId,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
      ...('order' in payment && {
        order: {
          id: payment.order.id,
          orderNumber: payment.order.orderNumber,
          status: payment.order.status,
          total: payment.order.totalAmount.toNumber(),
        },
      }),
      ...('user' in payment && {
        user: {
          id: payment.user.id,
          email: payment.user.email,
          firstName: payment.user.firstName,
          lastName: payment.user.lastName,
        },
      }),
    };
  }
}
