import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AdvanceDeliveryInput,
  AssignAgentInput,
  LocationPingInput,
  RespondAssignmentInput,
  advanceDeliverySchema,
  assignAgentSchema,
  locationPingSchema,
  respondAssignmentSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DeliveryService } from './delivery.service';

@ApiTags('Delivery & Tracking')
@ApiBearerAuth()
@Controller()
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  @Post('admin/orders/:id/assign-agent')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiOperation({ summary: 'Assign an approved online delivery agent to an order' })
  assignAgent(
    @Param('id') orderId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(assignAgentSchema)) body: AssignAgentInput,
  ) {
    return this.deliveryService.assignAgent(orderId, adminId, body);
  }

  @Get('admin/agents/online-map')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  onlineAgentsMap() {
    return this.deliveryService.adminGetOnlineAgentsMap();
  }

  @Post('admin/agents/earnings/:id/mark-paid')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  markEarningPaid(@Param('id') earningId: string, @CurrentUser('id') adminId: string) {
    return this.deliveryService.adminMarkEarningPaid(earningId, adminId);
  }

  @Get('delivery/my-assignments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  listMyAssignments(@CurrentUser('id') userId: string) {
    return this.deliveryService.listMyAssignments(userId);
  }

  @Get('delivery/assignments/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  getMyAssignment(@CurrentUser('id') userId: string, @Param('id') assignmentId: string) {
    return this.deliveryService.getMyAssignmentById(userId, assignmentId);
  }

  @Post('delivery/assignments/:id/respond')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  respondAssignment(
    @CurrentUser('id') userId: string,
    @Param('id') assignmentId: string,
    @Body(new ZodValidationPipe(respondAssignmentSchema)) body: RespondAssignmentInput,
  ) {
    return this.deliveryService.respondToAssignment(userId, assignmentId, body);
  }

  @Post('delivery/assignments/:id/advance')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  advanceDelivery(
    @CurrentUser('id') userId: string,
    @Param('id') assignmentId: string,
    @Body(new ZodValidationPipe(advanceDeliverySchema)) body: AdvanceDeliveryInput,
  ) {
    return this.deliveryService.advanceDelivery(userId, assignmentId, body);
  }

  @Post('delivery/assignments/:id/call/:target')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  initiateCall(
    @CurrentUser('id') userId: string,
    @Param('id') assignmentId: string,
    @Param('target') target: 'VENDOR' | 'CUSTOMER',
  ) {
    return this.deliveryService.initiateCall(userId, assignmentId, target);
  }

  @Post('delivery/location-consent')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  grantConsent(@CurrentUser('id') userId: string) {
    return this.deliveryService.grantLocationConsent(userId);
  }

  @Post('delivery/location-ping')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  locationPing(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(locationPingSchema)) body: LocationPingInput,
  ) {
    return this.deliveryService.recordLocationPing(userId, body);
  }

  @Get('delivery/history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  getHistory(@CurrentUser('id') userId: string) {
    return this.deliveryService.getHistory(userId);
  }

  @Get('delivery/earnings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DELIVERY_AGENT)
  @RequireApproved()
  getEarnings(@CurrentUser('id') userId: string) {
    return this.deliveryService.getEarnings(userId);
  }

  @Get('vendor/orders/:id/pickup-code')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.VENDOR)
  @RequireApproved()
  getVendorPickupCode(@CurrentUser('id') userId: string, @Param('id') orderId: string) {
    return this.deliveryService.getVendorPickupCode(userId, orderId);
  }

  @Get('orders/:id/delivery-code')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  getCustomerDeliveryCode(@CurrentUser('id') customerId: string, @Param('id') orderId: string) {
    return this.deliveryService.getCustomerDeliveryCode(customerId, orderId);
  }
}
