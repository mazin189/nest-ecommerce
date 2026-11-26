import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { OrdersService } from '../modules/orders/orders.service';

@Injectable()
export class OrderCancellationWorker implements OnModuleInit, OnModuleDestroy {

    constructor(private readonly ordersService: OrdersService){}

  private worker: Worker;
  onModuleInit() {
    this.worker = new Worker(
      'order-cancellation',
      async (job) => {
        await this.ordersService.cancelExpiredOrder(job.data.orderId)
      },
      {
        connection: {
          host: 'localhost',
          port: 6379,
        },
      },
    );
  }

  async onModuleDestroy() {
    await this.worker?.close();
  }
}
