import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { GetUser } from '../../common/decorators/get-user.decorator';
import {
  ModerateThrottle,
  RelaxedThrottle,
} from '../../common/decorators/custom-throttler.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RoleGuard } from '../../common/guards/roles.guard';
import { Role } from '../../../generated/prisma/enums';
import { CartsService } from './carts.service';
import { AddCartItemDTO } from './dto/add-cart-item.dto';
import { QueryCartsDTO } from './dto/query-carts.dto';
import { UpdateCartItemDTO } from './dto/update-cart-item.dto';

@ApiTags('carts')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, RoleGuard)
@Controller('carts')
export class CartsController {
  constructor(private readonly cartsService: CartsService) {}

  @Post('items')
  @ModerateThrottle()
  @ApiOperation({ summary: "Add a product to the authenticated user's cart" })
  @ApiCreatedResponse({ description: 'Cart item added successfully' })
  @ApiBadRequestResponse({
    description: 'Invalid quantity or product is unavailable',
  })
  @ApiNotFoundResponse({
    description: 'Active cart or product not found',
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async addItem(
    @Body() addCartItemDTO: AddCartItemDTO,
    @GetUser('id') userId: string,
  ) {
    return this.cartsService.addItem(userId, addCartItemDTO);
  }

  @Patch('items/:itemId')
  @ModerateThrottle()
  @ApiOperation({ summary: "Update an item in the authenticated user's cart" })
  @ApiOkResponse({ description: 'Cart item updated successfully' })
  @ApiBadRequestResponse({
    description: 'Invalid quantity or product is unavailable',
  })
  @ApiNotFoundResponse({
    description: 'Cart item not found in the active cart',
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async updateItem(
    @Param('itemId') itemId: string,
    @Body() updateCartItemDTO: UpdateCartItemDTO,
    @GetUser('id') userId: string,
  ) {
    return this.cartsService.updateItem(
      userId,
      itemId,
      updateCartItemDTO,
    );
  }

  @Delete('items/:itemId')
  @HttpCode(HttpStatus.OK)
  @ModerateThrottle()
  @ApiOperation({ summary: "Remove an item from the authenticated user's cart" })
  @ApiOkResponse({ description: 'Cart item deleted successfully' })
  @ApiNotFoundResponse({
    description: 'Cart item not found in the active cart',
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async removeItem(
    @Param('itemId') itemId: string,
    @GetUser('id') userId: string,
  ) {
    return this.cartsService.removeItem(userId, itemId);
  }

  @Delete('items')
  @HttpCode(HttpStatus.OK)
  @ModerateThrottle()
  @ApiOperation({
    summary: "Remove all items from the authenticated user's active cart",
  })
  @ApiOkResponse({ description: 'Cart items deleted successfully' })
  @ApiNotFoundResponse({ description: 'Active cart not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async clearItems(@GetUser('id') userId: string) {
    return this.cartsService.clearItems(userId);
  }

  @Post()
  @ModerateThrottle()
  @ApiOperation({ summary: "Create the authenticated user's active cart" })
  @ApiCreatedResponse({ description: 'Cart created successfully' })
  @ApiConflictResponse({
    description: 'The authenticated user already has an active cart',
  })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async create(@GetUser('id') userId: string) {
    return this.cartsService.create(userId);
  }

  @Get('me')
  @RelaxedThrottle()
  @ApiOperation({ summary: "Get the authenticated user's active cart" })
  @ApiOkResponse({ description: 'Cart retrieved successfully' })
  @ApiNotFoundResponse({ description: 'Active cart not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async findMine(@GetUser('id') userId: string) {
    return this.cartsService.findMine(userId);
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  @ModerateThrottle()
  @ApiOperation({ summary: "Delete the authenticated user's active cart" })
  @ApiOkResponse({ description: 'Cart deleted successfully' })
  @ApiNotFoundResponse({ description: 'Active cart not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async removeMine(@GetUser('id') userId: string) {
    return this.cartsService.removeMine(userId);
  }

  @Get()
  @Roles(Role.ADMIN)
  @RelaxedThrottle()
  @ApiOperation({ summary: 'Get all carts (Admin only)' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    maximum: 100,
  })
  @ApiOkResponse({ description: 'Paginated carts retrieved successfully' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async findAll(@Query() queryDTO: QueryCartsDTO) {
    return this.cartsService.findAll(queryDTO);
  }

  @Get(':id')
  @Roles(Role.ADMIN)
  @RelaxedThrottle()
  @ApiOperation({ summary: 'Get a cart by ID (Admin only)' })
  @ApiOkResponse({ description: 'Cart retrieved successfully' })
  @ApiNotFoundResponse({ description: 'Cart not found' })
  @ApiForbiddenResponse({ description: 'Admin access required' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  async findOne(@Param('id') id: string) {
    return this.cartsService.findOne(id);
  }

}
