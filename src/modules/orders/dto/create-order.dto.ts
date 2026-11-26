import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';

class OrderItemDTO {
  @ApiProperty()
  @IsNotEmpty()
  @IsString()
  productId: string;

  @ApiProperty()
  @IsNotEmpty()
  @IsNumber()
  quantity: number;

  @ApiProperty({ example: 49.99 })
  @IsNotEmpty()
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Price must be a valid number (e.g., 49.99)' },
  )
  @Type(() => Number)
  price: number;
}

export class CreateOrderDTO {
  @ApiProperty({ type: [OrderItemDTO] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OrderItemDTO)
  @ArrayMinSize(1)
  @ArrayUnique((item: OrderItemDTO) => item.productId, {
    message: 'Duplicate products are not allowed',
  })
  items: OrderItemDTO[];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  shippingAddress: string;

  @ApiPropertyOptional({ example: 'SUMMER20' })
  @IsOptional()
  @IsString()
  couponCode?: string;
}
