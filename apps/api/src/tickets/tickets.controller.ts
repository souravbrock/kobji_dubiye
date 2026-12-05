import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AdminTicketStatusInput,
  AuthUserSummary,
  CreateTicketInput,
  ReplyTicketInput,
  adminTicketStatusSchema,
  createTicketSchema,
  replyTicketSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { TicketsService } from './tickets.service';

@ApiTags('Support Tickets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post('tickets')
  @ApiOperation({ summary: 'Create a support ticket' })
  createTicket(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createTicketSchema)) body: CreateTicketInput,
  ) {
    return this.ticketsService.createTicket(userId, body);
  }

  @Get('tickets/my')
  @ApiOperation({ summary: 'List current user tickets (internal notes excluded)' })
  listMyTickets(@CurrentUser('id') userId: string) {
    return this.ticketsService.listMyTickets(userId);
  }

  @Get('tickets/:id')
  getTicket(@Param('id') ticketId: string, @CurrentUser() user: AuthUserSummary) {
    return this.ticketsService.getTicketById(ticketId, user.id, user.role as UserRole);
  }

  @Post('tickets/:id/reply')
  replyToTicket(
    @Param('id') ticketId: string,
    @CurrentUser() user: AuthUserSummary,
    @Body(new ZodValidationPipe(replyTicketSchema)) body: ReplyTicketInput,
  ) {
    return this.ticketsService.replyToTicket(ticketId, user.id, user.role as UserRole, body);
  }

  @Get('admin/tickets/ongoing')
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  adminOngoing() {
    return this.ticketsService.adminListOngoing();
  }

  @Get('admin/tickets/history')
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  adminHistory() {
    return this.ticketsService.adminListHistory();
  }

  @Post('admin/tickets/:id/status')
  @Roles(UserRole.ADMIN)
  @RequireApproved()
  adminUpdateStatus(
    @Param('id') ticketId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(adminTicketStatusSchema)) body: AdminTicketStatusInput,
  ) {
    return this.ticketsService.adminUpdateStatus(ticketId, adminId, body);
  }
}
