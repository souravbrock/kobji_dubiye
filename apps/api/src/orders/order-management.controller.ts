import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AdminOrderStatusUpdateInput,
  VendorOrderStatusUpdateInput,
  adminOrderStatusUpdateSchema,
  vendorOrderStatusUpdateSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { OrderManagementService } from './order-management.service';

@ApiTags('Order Management')
@ApiBearerAuth()
@Controller()
export class OrderManagementController {
  constructor(private readonly orderManagementService: OrderManagementService) {}

  @Get('vendor/orders/manage')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiOperation({ summary: 'List vendor orders filtered by PAST, PRESENT, FUTURE, or ALL' })
  listVendorOrders(
    @CurrentUser('id') userId: string,
    @Query('bucket') bucket: 'ALL' | 'PAST' | 'PRESENT' | 'FUTURE' = 'ALL',
  ) {
    return this.orderManagementService.listVendorOrdersByBucket(userId, bucket);
  }

  @Post('vendor/orders/:id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  @ApiOperation({ summary: 'Advance vendor order status (forward-only)' })
  updateVendorOrderStatus(
    @CurrentUser('id') userId: string,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(vendorOrderStatusUpdateSchema))
    body: VendorOrderStatusUpdateInput,
  ) {
    return this.orderManagementService.updateVendorOrderStatus(userId, orderId, body);
  }

  @Get('admin/orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiOperation({ summary: 'List all orders with search, status filter, and grouping' })
  adminListOrders(
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('groupBy') groupBy?: 'none' | 'vendor' | 'customer',
  ) {
    return this.orderManagementService.adminListOrders({ status, search, groupBy });
  }

  @Get('admin/order-monitoring')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiOperation({ summary: 'List active orders for live order monitoring' })
  adminOrderMonitoring() {
    return this.orderManagementService.adminListOrderMonitoring();
  }

  @Post('admin/orders/:id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiOperation({ summary: 'Update or reverse an order status with audit log' })
  adminUpdateOrderStatus(
    @CurrentUser('id') adminId: string,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(adminOrderStatusUpdateSchema))
    body: AdminOrderStatusUpdateInput,
  ) {
    return this.orderManagementService.adminUpdateOrderStatus(adminId, orderId, body);
  }

  @Get('orders/:id/tracking')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiOperation({ summary: 'Get live order tracking and status history for customer' })
  getTracking(@CurrentUser('id') customerId: string, @Param('id') orderId: string) {
    return this.orderManagementService.getCustomerOrderTracking(customerId, orderId);
  }
}
