import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MealType, UserRole } from '@prisma/client';
import {
  AdminDailyStatusInput,
  CreateDailySubscriptionInput,
  UpdateDailyCellsInput,
  adminDailyStatusSchema,
  createDailySubscriptionSchema,
  updateDailyCellsSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DailyService } from './daily.service';

@ApiTags('Daily Subscriptions')
@Controller()
export class DailyController {
  constructor(private readonly dailyService: DailyService) {}

  @Get('daily/vendor-options')
  @ApiOperation({ summary: 'List approved in-zone vendors & menus for Daily subscriptions' })
  listVendorOptions(
    @Query('lat') lat: string,
    @Query('lng') lng: string,
    @Query('mealType') mealType?: MealType,
  ) {
    return this.dailyService.listVendorOptions(Number(lat), Number(lng), mealType);
  }

  @Get('daily/subscriptions/my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  listMySubscriptions(@CurrentUser('id') customerId: string) {
    return this.dailyService.listMySubscriptions(customerId);
  }

  @Post('daily/subscriptions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  createSubscription(
    @CurrentUser('id') customerId: string,
    @Body(new ZodValidationPipe(createDailySubscriptionSchema)) body: CreateDailySubscriptionInput,
  ) {
    return this.dailyService.createSubscription(customerId, body);
  }

  @Patch('daily/subscriptions/:id/cells')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  updateCells(
    @CurrentUser('id') customerId: string,
    @Param('id') subscriptionId: string,
    @Body(new ZodValidationPipe(updateDailyCellsSchema)) body: UpdateDailyCellsInput,
  ) {
    return this.dailyService.updateSubscriptionCells(customerId, subscriptionId, body);
  }

  @Post('daily/plans/:planId/skip')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiBearerAuth()
  skipPlan(@CurrentUser('id') customerId: string, @Param('planId') planId: string) {
    return this.dailyService.skipPlan(customerId, planId);
  }

  @Post('admin/daily/generate-due-orders')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  generateDueOrders() {
    return this.dailyService.generateDueOrders();
  }

  @Get('admin/daily/subscriptions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  adminListSubscriptions() {
    return this.dailyService.adminListSubscriptions();
  }

  @Post('admin/daily/subscriptions/:id/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiBearerAuth()
  adminUpdateStatus(
    @Param('id') subscriptionId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(adminDailyStatusSchema)) body: AdminDailyStatusInput,
  ) {
    return this.dailyService.adminUpdateStatus(subscriptionId, adminId, body);
  }
}
