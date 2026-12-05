import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AgentDecisionInput, agentDecisionSchema } from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AdminAgentsService } from './admin-agents.service';

@ApiTags('Admin - Delivery Agents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@RequireApproved()
@Controller('admin/agents')
export class AdminAgentsController {
  constructor(private readonly adminAgentsService: AdminAgentsService) {}

  @Get()
  @ApiOperation({ summary: 'List delivery agents with status filter and expiry flags' })
  listAgents(@Query('status') status?: string) {
    return this.adminAgentsService.listAgents(status);
  }

  @Get(':id/documents')
  @ApiOperation({ summary: 'Get private signed expiring links for agent documents' })
  getSignedDocuments(@Param('id') agentId: string) {
    return this.adminAgentsService.getSignedDocuments(agentId);
  }

  @Post(':id/decision')
  @ApiOperation({ summary: 'Approve, reject, suspend, or resume a delivery agent' })
  decideAgent(
    @Param('id') agentId: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(agentDecisionSchema)) body: AgentDecisionInput,
  ) {
    return this.adminAgentsService.decideAgent(agentId, adminId, body);
  }

  @Post(':id/send-expiry-reminder')
  @ApiOperation({ summary: 'Send document expiry reminder email to agent' })
  sendExpiryReminder(@Param('id') agentId: string, @CurrentUser('id') adminId: string) {
    return this.adminAgentsService.sendExpiryReminder(agentId, adminId);
  }
}
