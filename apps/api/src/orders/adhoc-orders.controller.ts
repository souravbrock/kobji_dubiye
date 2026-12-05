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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AddToCartInput,
  CheckoutAdhocInput,
  UpdateCartItemInput,
  addToCartSchema,
  checkoutAdhocSchema,
  updateCartItemSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AdhocOrdersService } from './adhoc-orders.service';

@ApiTags('Ad-hoc Ordering')
@Controller()
export class AdhocOrdersController {
  constructor(private readonly adhocOrdersService: AdhocOrdersService) {}

  @Get('adhoc/thalis')
  @ApiOperation({ summary: 'Browse approved thalis grouped by vendor for a location' })
  listThalis(@Query('lat') lat: string, @Query('lng') lng: string) {
    return this.adhocOrdersService.listGroupedThalis(Number(lat), Number(lng));
  }

  @Get('cart')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  getCart(@CurrentUser('id') customerId: string) {
    return this.adhocOrdersService.getCart(customerId);
  }

  @Post('cart/items')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  addToCart(
    @CurrentUser('id') customerId: string,
    @Body(new ZodValidationPipe(addToCartSchema)) body: AddToCartInput,
  ) {
    return this.adhocOrdersService.addToCart(customerId, body);
  }

  @Patch('cart/items/:thaliId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  updateCartItem(
    @CurrentUser('id') customerId: string,
    @Param('thaliId') thaliId: string,
    @Body(new ZodValidationPipe(updateCartItemSchema)) body: UpdateCartItemInput,
  ) {
    return this.adhocOrdersService.updateCartItem(customerId, thaliId, body);
  }

  @Delete('cart/items/:thaliId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  removeCartItem(@CurrentUser('id') customerId: string, @Param('thaliId') thaliId: string) {
    return this.adhocOrdersService.updateCartItem(customerId, thaliId, { quantity: 0 });
  }

  @Post('orders/adhoc/checkout')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  checkout(
    @CurrentUser('id') customerId: string,
    @Body(new ZodValidationPipe(checkoutAdhocSchema)) body: CheckoutAdhocInput,
  ) {
    return this.adhocOrdersService.checkoutAdhoc(customerId, body);
  }

  @Get('orders/my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  listMyOrders(@CurrentUser('id') customerId: string) {
    return this.adhocOrdersService.listMyOrders(customerId);
  }

  @Post('orders/:id/cancel')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  cancelOrder(@CurrentUser('id') customerId: string, @Param('id') orderId: string) {
    return this.adhocOrdersService.cancelMyOrder(customerId, orderId);
  }

  @Get('vendor/orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiBearerAuth()
  listVendorOrders(@CurrentUser('id') userId: string) {
    return this.adhocOrdersService.listVendorOrders(userId);
  }
}
