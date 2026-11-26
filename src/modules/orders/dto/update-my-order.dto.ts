import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class UpdateMyOrderDTO {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  shippingAddress?: string;

}