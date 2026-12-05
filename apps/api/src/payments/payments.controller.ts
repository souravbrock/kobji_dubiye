import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AdminPaymentDecisionInput,
  MarkPaymentPaidInput,
  adminPaymentDecisionSchema,
  markPaymentPaidSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('payments/:id/mark-paid')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.CUSTOMER)
  @RequireApproved()
  @ApiOperation({ summary: 'Customer marks UPI payment as paid with reference number' })
  markPaid(
    @Param('id') paymentId: string,
    @CurrentUser('id') customerId: string,
    @Body(new ZodValidationPipe(markPaymentPaidSchema)) body: MarkPaymentPaidInput,
  ) {
    return this.paymentsService.markPaid(paymentId, customerId, body);
  }

  @Get('admin/payments')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiOperation({ summary: 'List all payments for admin verification' })
  listPayments(@Query('status') status?: string) {
    return this.paymentsService.adminListPayments(status);
  }

  @Post('admin/payments/:id/decision')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  @ApiOperation({ summary: 'Admin verifies, rejects, or records refund for a payment' })
  decidePayment(
    @Param('id') paymentId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(adminPaymentDecisionSchema)) body: AdminPaymentDecisionInput,
  ) {
    return this.paymentsService.adminDecidePayment(paymentId, adminId, body);
  }
}
