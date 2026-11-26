import { Module } from '@nestjs/common';
import { OrderCancellationWorker } from './order-cancellation.worker';
import { OrdersModule } from '../modules/orders/orders.module';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  providers: [OrderCancellationWorker],
  imports: [
    OrdersModule,
    PrismaModule,
    ConfigModule.forRoot({
      isGlobal: true
    }),
  ],
})
export class WorkerModule {}
