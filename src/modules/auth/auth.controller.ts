import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDTO } from './dto/register.dto';
import { AuthResponseDTO } from './dto/auth-response.dto';
import { RefreshTokenGuard } from './guards/refresh-token.guard';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { LoginDTO } from './dto/login.dto';
import { ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ForgotPasswordDTO } from './dto/forgot-password.dto';
import { ResetPasswordDTO } from './dto/reset-password.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(201)
  @ApiOperation({summary: "Register a new user", description: "Creates a new user account"})
  @ApiResponse({
    status: 201,
    description: "User successfully registered",
    type: AuthResponseDTO
  })
  @ApiResponse({
    status: 400,
    description: "Bad Request. Validation failed or user already exists"
  })
   @ApiResponse({
    status: 500,
    description: "Internal Server Error"
  })
   @ApiResponse({
    status: 429,
    description: "Too Many Requests. Rate limit exceeded"
  })
  async register(@Body() registerDTO: RegisterDTO): Promise<AuthResponseDTO> {
    return this.authService.register(registerDTO);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RefreshTokenGuard)
  @ApiBearerAuth("JWT-refresh")
  @ApiOperation({
    summary: "Refresh access token",
    description: "Generates a new access token using a valid refresh token"
  })
  @ApiResponse({
    status: 200,
    description: "New access token generated successfully",
    type: AuthResponseDTO
  })
   @ApiResponse({
    status: 401,
    description: "Unauthorized. Invalid or expired refresh token",
  })
   @ApiResponse({
    status: 429,
    description: "Too Many Requests. Rate limit exceeded",
  })
  async refresh(@GetUser('id') userId: string) {
    return await this.authService.refreshTokens(userId);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({
    summary: "Logout user",
    description: "Logs out the user and invalidates the refresh token"
  })
  @ApiResponse({
    status: 200,
    description: "User successfully logged out",
  })
   @ApiResponse({
    status: 401,
    description: "Unauthorized. Invalid or expired refresh token",
  })
   @ApiResponse({
    status: 429,
    description: "Too Many Requests. Rate limit exceeded",
  })
  async logout(@GetUser('id') userId: string) {
    await this.authService.logout(userId);
    return { message: 'Successfully logged out' };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "User login",
    description: "Authenticates a user and returns access and refresh tokens"
  })
  @ApiResponse({
    status: 200,
    description: "User successfully logged in",
    type: AuthResponseDTO
  })
   @ApiResponse({
    status: 401,
    description: "Unauthorized. Invalid credentials",
  })
   @ApiResponse({
    status: 429,
    description: "Too Many Requests. Rate limit exceeded",
  })
  async login(@Body() loginDTO: LoginDTO) {
    return await this.authService.login(loginDTO);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Request a password reset code',
    description: 'Sends a six-digit verification code when the account exists',
  })
  @ApiResponse({
    status: 200,
    description: 'A generic response that does not reveal whether the account exists',
  })
  async forgotPassword(@Body() forgotPasswordDTO: ForgotPasswordDTO) {
    return this.authService.forgotPassword(forgotPasswordDTO.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reset a password with a verification code',
    description: 'Verifies the six-digit email code and changes the password',
  })
  @ApiResponse({ status: 200, description: 'Password successfully reset' })
  @ApiResponse({ status: 400, description: 'Invalid, expired, or exhausted code' })
  async resetPassword(@Body() resetPasswordDTO: ResetPasswordDTO) {
    return this.authService.resetPassword(
      resetPasswordDTO.email,
      resetPasswordDTO.otp,
      resetPasswordDTO.newPassword,
    );
  }
}
