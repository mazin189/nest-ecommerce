import { ApiProperty } from "@nestjs/swagger";
import { IsNotEmpty, IsNumber, IsOptional, IsString } from "class-validator";



export class CreatePaymentIntentDTO {

    @ApiProperty({
    example: '41c8245d-00ec-4df4-be56-d01399ecb8f8',
    description: 'The order ID',
  })
    @IsNotEmpty()
    @IsString()
    orderId: string


    @IsOptional()
    @IsString()
    currency?: string = "usd"



    @IsOptional()
    @IsString()
    description?: string

}