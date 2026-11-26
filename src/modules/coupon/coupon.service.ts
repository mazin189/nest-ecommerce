import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCouponDTO } from './dto/create-coupon.dto';
import { CouponType } from '../../../generated/prisma/enums';
import { QueryCouponDTO } from './dto/query-coupon.dto';
import { UpdateCouponDTO } from './dto/update-coupon.dto';

@Injectable()
export class CouponService {
  constructor(private readonly prisma: PrismaService) {}

  async createCoupon(createCouponDto: CreateCouponDTO) {
    const code = createCouponDto.code.toUpperCase();

    const existingCoupon = await this.prisma.coupon.findUnique({
      where: { code },
    });

    if (existingCoupon) {
      throw new ConflictException('Coupon code already exists');
    }

    if (
      createCouponDto.type === CouponType.PERCENTAGE &&
      createCouponDto.value > 100
    ) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }

    if (
      createCouponDto.startsAt &&
      createCouponDto.expiresAt &&
      createCouponDto.startsAt >= createCouponDto.expiresAt
    ) {
      throw new BadRequestException('Expiration date must be after start date');
    }

    return this.prisma.coupon.create({
      data: {
        ...createCouponDto,
        code,
      },
    });
  }

  async findAll(queryDTO: QueryCouponDTO) {
    const { page = 1, limit = 10 } = queryDTO;

    const skip = (page - 1) * limit;

    const [coupons, total] = await Promise.all([
      this.prisma.coupon.findMany({
        skip,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
      }),

      this.prisma.coupon.count(),
    ]);

    return {
      data: coupons,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id },
    });

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    return coupon;
  }

  async update(id: string, updateCouponDTO: UpdateCouponDTO) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id },
    });

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    const code = updateCouponDTO.code?.toUpperCase();

    if (code && code !== coupon.code) {
      const existingCoupon = await this.prisma.coupon.findUnique({
        where: { code },
      });

      if (existingCoupon) {
        throw new ConflictException('Coupon code already exists');
      }
    }

    const type = updateCouponDTO.type ?? coupon.type;
    const value = updateCouponDTO.value ?? Number(coupon.value);

    if (type === CouponType.PERCENTAGE && value > 100) {
      throw new BadRequestException('Percentage discount cannot exceed 100%');
    }

    const startsAt = updateCouponDTO.startsAt ?? coupon.startsAt;
    const expiresAt = updateCouponDTO.expiresAt ?? coupon.expiresAt;

    if (startsAt && expiresAt && startsAt >= expiresAt) {
      throw new BadRequestException('Expiration date must be after start date');
    }

    return this.prisma.coupon.update({
      where: { id },
      data: {
        ...updateCouponDTO,
        ...(code && { code }),
      },
    });
  }

  async remove(id: string) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id },
    });

    if (!coupon) {
      throw new NotFoundException('Coupon not found');
    }

    await this.prisma.coupon.delete({
      where: { id },
    });

    return {
      message: 'Coupon deleted successfully',
    };
  }
}
