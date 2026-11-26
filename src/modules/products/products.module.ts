import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { RedisModule } from '../redis/redis.module';

@Module({
  controllers: [ProductsController],
  providers: [ProductsService],
  imports: [RedisModule]
})
export class ProductsModule {}
