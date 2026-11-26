import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { OrderStatus } from '../../../../generated/prisma/enums';

export class UpdateOrderDTO {
  @ApiPropertyOptional({
    description: 'Order status',
    enum: OrderStatus,
    example: OrderStatus.PROCESSING,
  })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;


   @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shippingAddress?: string;


  @IsOptional()
  @IsString()
  trackingNumber?: string

}
