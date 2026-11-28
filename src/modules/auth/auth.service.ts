import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterDTO } from './dto/register.dto';
import { AuthResponseDTO } from './dto/auth-response.dto';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomInt } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { LoginDTO } from './dto/login.dto';
import * as nodemailer from 'nodemailer';
import { Role } from '../../../generated/prisma/enums';

@Injectable()
export class AuthService {
  private readonly SALT_ROUNDS = 10;
  private readonly MAX_RESET_ATTEMPTS = 5;
  private readonly OTP_EXPIRY = 10 * 60 * 1000;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async register(registerDTO: RegisterDTO): Promise<AuthResponseDTO> {
    const { email, password, firstName, lastName } = registerDTO;

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('User with this email already exists');
    }

    try {
      const hashedPassword = await bcrypt.hash(password, this.SALT_ROUNDS);
      const user = await this.prisma.user.create({
        data: {
          email,
          password: hashedPassword,
          firstName,
          lastName,
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          password: false,
        },
      });

      const tokens = await this.generateTokens(user.id, user.email, user.role);

      await this.updateRefreshToken(user.id, tokens.refreshToken);

      return { ...tokens, user };
    } catch (error) {
      console.log(error);
      throw new InternalServerErrorException(
        'An error occurred during registeration',
      );
    }
  }

  private async generateTokens(userId: string, email: string, role: Role) {
    const payload = { sub: userId, email, role };
    const refreshId = randomBytes(16).toString('hex');
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        expiresIn: '15m',
      }),
      this.jwtService.signAsync(
        { ...payload, refreshId },
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
          expiresIn: '7d',
        },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  async updateRefreshToken(
    userId: string,
    refreshToken: string,
  ): Promise<void> {
    const hashedRefreshToken = await bcrypt.hash(
      refreshToken,
      this.SALT_ROUNDS,
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: hashedRefreshToken },
    });
  }

  async refreshTokens(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const tokens = await this.generateTokens(user.id, user.email, user.role);
    await this.updateRefreshToken(user.id, tokens.refreshToken);

    return { ...tokens, user };
  }

  async logout(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshToken: null },
    });
  }

  async login(loginDTO: LoginDTO) {
    const { email, password } = loginDTO;

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.generateTokens(user.id, user.email, user.role);
    await this.updateRefreshToken(user.id, tokens.refreshToken);
    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    };
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return { message: 'If the email exists, a reset code has been sent.' };
    }

    const otp = randomInt(100000, 999999).toString();
    const otpHash = await bcrypt.hash(otp, this.SALT_ROUNDS);
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY);

    await this.prisma.passwordResetOtp.deleteMany({
      where: { userId: user.id },
    });

    await this.prisma.passwordResetOtp.create({
      data: {
        userId: user.id,
        otpHash,
        expiresAt,
      },
    });

    const transporter = nodemailer.createTransport({
      host: this.configService.get('SMTP_HOST'),
      port: Number(this.configService.get('SMTP_PORT')),
      secure: Number(this.configService.get('SMTP_PORT')) === 465,
      auth: {
        user: this.configService.get('SMTP_USER'),
        pass: this.configService.get('SMTP_PASSWORD'),
      },
    });

    await transporter.sendMail({
      from: this.configService.get('SMTP_FROM'),
      to: email,
      subject: 'Password Reset OTP',
      text: `Your reset code is ${otp}. It expires in 10 minutes.`,
    });

    return { message: 'If the email exists, a reset code has been sent.' };
  }

  async resetPassword(email: string, otp: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const resetOtp = await this.prisma.passwordResetOtp.findUnique({
      where: { userId: user.id },
    });

    if (!resetOtp || resetOtp.expiresAt <= new Date()) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const attempt = await this.prisma.passwordResetOtp.updateMany({
      where: {
        id: resetOtp.id,
        expiresAt: { gt: new Date() },
        attempts: { lt: this.MAX_RESET_ATTEMPTS },
      },
      data: {
        attempts: { increment: 1 },
      },
    });

    if (attempt.count !== 1) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const isValidOtp = await bcrypt.compare(otp, resetOtp.otpHash);

    if (!isValidOtp) {
      throw new BadRequestException('Invalid or expired reset code');
    }

    const isSamePassword = await bcrypt.compare(newPassword, user.password);

    if (isSamePassword) {
      throw new BadRequestException(
        'New password must be different from the old password',
      );
    }

    const hashedPassword = await bcrypt.hash(newPassword, this.SALT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      const deletedOtp = await tx.passwordResetOtp.deleteMany({
        where: {
          id: resetOtp.id,
          expiresAt: { gt: new Date() },
        },
      });

      if (deletedOtp.count !== 1) {
        throw new BadRequestException('Invalid or expired reset code');
      }

      await tx.user.update({
        where: { id: user.id },
        data: {
          password: hashedPassword,
          refreshToken: null,
        },
      });
    });

    return { message: 'Password has been reset successfully.' };
  }
}
