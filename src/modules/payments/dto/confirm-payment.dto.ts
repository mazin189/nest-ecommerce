import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class ConfirmPaymentDTO {
  @ApiProperty({
    example: 'pi_3Qxxxxxxxxxxxx',
    description: 'Stripe Payment Intent ID',
  })
  @IsNotEmpty()
  @IsString()
  paymentIntentId: string;

  @ApiProperty({
    example: '41c8245d-00ec-4df4-be56-d01399ecb8f8',
    description: 'Order ID',
  })
  @IsNotEmpty()
  @IsString()
  orderId: string;
}