import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsString } from "class-validator";

export class LoginDTO{

    @ApiProperty({
        description: "User email address",
        example: "john.doe@example.com"
    })
    @IsEmail({}, {message: "Please provide a valid email address"})
    @IsNotEmpty({message: "Email is required"})
    email: string


    @IsString()
    @IsNotEmpty({message: "Password is required"})
      @ApiProperty({
        description: "User password",
        example: "StrongP@ssw0rd!"
    })
    password: string



}