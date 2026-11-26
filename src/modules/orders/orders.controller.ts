import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RoleGuard } from '../../common/guards/roles.guard';
import { OrdersService } from './orders.service';
import {
  ModerateThrottle,
  RelaxedThrottle,
} from '../../common/decorators/custom-throttler.decorator';
import { CreateOrderDTO } from './dto/create-order.dto';
import { GetUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { OrderStatus, Role } from '../../../generated/prisma/enums';
import { QueryOrdersDTO } from './dto/query-orders.dto';
import { UpdateOrderDTO } from './dto/update-order.dto';
import { UpdateMyOrderDTO } from './dto/update-my-order.dto';

@ApiTags('orders')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RoleGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @RelaxedThrottle()
  @ApiOperation({ summary: 'Get the authenticated user’s orders' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    maximum: 100,
  })
  @ApiQuery({ name: 'status', required: false, enum: OrderStatus })
  @ApiOkResponse({
    description: 'Paginated user orders retrieved successfully',
  })
  @ApiBadRequestResponse({ description: 'Invalid pagination or order status' })
  async findAll(
    @Query() queryDTO: QueryOrdersDTO,
    @GetUser('id') userId: string,
  ) {
    return this.ordersService.findAll(userId, queryDTO);
  }

  @Get('admin/all')
  @Roles(Role.ADMIN)
  @RelaxedThrottle()
  @ApiOperation({ summary: 'Get all orders with pagination (Admin only)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    maximum: 100,
  })
  @ApiOkResponse({ description: 'Paginated orders retrieved successfully' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  async findAllForAdmin(@Query() queryOrderDTO: QueryOrdersDTO) {
    return this.ordersService.findAllForAdmin(queryOrderDTO);
  }

  @Get('admin/:id')
  @Roles(Role.ADMIN)
  @RelaxedThrottle()
  @ApiOperation({ summary: 'Get an order by ID (Admin only)' })
  @ApiOkResponse({ description: 'Order retrieved successfully' })
  @ApiNotFoundResponse({ description: 'Order not found' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  async findOneAdmin(@Param('id') id: string) {
    return this.ordersService.findOne(id);
  }

  @Get(':id')
  @RelaxedThrottle()
  @ApiOperation({ summary: 'Get an order by ID (Authenticated user only)' })
  @ApiOkResponse({ description: 'Order retrieved successfully' })
  @ApiNotFoundResponse({ description: 'Order not found' })
  async findOne(@Param('id') id: string, @GetUser('id') userId: string) {
    return this.ordersService.findOne(id, userId);
  }

  @Patch('admin/:id')
  @Roles(Role.ADMIN)
  @ModerateThrottle()
  @ApiOperation({ summary: 'Update an order (Admin only)' })
  @ApiBody({ type: UpdateOrderDTO })
  @ApiOkResponse({ description: 'Order updated successfully' })
  @ApiNotFoundResponse({ description: 'Order not found' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiBadRequestResponse({ description: 'Invalid update data' })
  async updateAdmin(
    @Param('id') id: string,
    @Body() updateOrderDTO: UpdateOrderDTO,
  ) {
    return this.ordersService.update(id, updateOrderDTO);
  }

  @Patch(':id')
  @ModerateThrottle()
  @ApiOperation({ summary: 'Update your own order' })
  @ApiOkResponse({ description: 'Order updated successfully' })
  @ApiNotFoundResponse({ description: 'Order not found' })
  @ApiBadRequestResponse({ description: 'Invalid update data' })
  async update(
    @Param('id') id: string,
    @Body() updateOrderDTO: UpdateMyOrderDTO,
    @GetUser('id') userId: string,
  ) {
    return this.ordersService.updateMyOrder(id, updateOrderDTO, userId);
  }

  @Delete('admin/:id')
  @Roles(Role.ADMIN)
  @ModerateThrottle()
  @ApiOperation({ summary: 'Cancel an order (Admin only)' })
  @ApiOkResponse({ description: 'Order cancelled successfully' })
  @ApiNotFoundResponse({ description: 'Order not found' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  async cancelAdmin(@Param('id') id: string) {
    return this.ordersService.cancel(id);
  }

  @Delete(':id')
  @ModerateThrottle()
  @ApiOperation({ summary: 'Cancel your own order' })
  @ApiOkResponse({ description: 'Order cancelled successfully' })
  @ApiNotFoundResponse({ description: 'Order not found' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  async cancel(@Param('id') id: string, @GetUser('id') userId: string) {
    return this.ordersService.cancel(id, userId);
  }

  @Post()
  @ModerateThrottle()
  @ApiOperation({ summary: 'Create a new order' })
  @ApiBody({ type: CreateOrderDTO })
  @ApiCreatedResponse({
    description: 'The order has been created successfully',
  })
  @ApiBadRequestResponse({
    description: 'Invalid data or insufficient stock',
  })
  @ApiNotFoundResponse({
    description: 'Cart not found or empty',
  })
  @ApiTooManyRequestsResponse({
    description: 'Too many requests - rate limit exceeded',
  })
  async create(
    @Body() createOrderDTO: CreateOrderDTO,
    @GetUser('id') userId: string,
  ) {
    return await this.ordersService.create(userId, createOrderDTO);
  }
}
