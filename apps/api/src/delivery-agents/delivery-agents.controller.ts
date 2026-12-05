import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AgentChangeRequestInput,
  AgentOnboardingInput,
  AgentOnlineToggleInput,
  agentChangeRequestSchema,
  agentOnboardingSchema,
  agentOnlineToggleSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { DeliveryAgentsService } from './delivery-agents.service';

@ApiTags('Delivery Agents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DELIVERY_AGENT)
@Controller('delivery-agents')
export class DeliveryAgentsController {
  constructor(private readonly deliveryAgentsService: DeliveryAgentsService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current delivery agent onboarding profile' })
  getMe(@CurrentUser('id') userId: string) {
    return this.deliveryAgentsService.getMyAgentProfile(userId);
  }

  @Post('me/onboarding')
  @ApiOperation({ summary: 'Submit delivery agent onboarding details (locks after submit)' })
  submitOnboarding(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(agentOnboardingSchema)) body: AgentOnboardingInput,
  ) {
    return this.deliveryAgentsService.submitOnboarding(userId, body);
  }

  @Post('me/online')
  @RequireApproved()
  @ApiOperation({ summary: 'Toggle agent Online/Offline status (requires APPROVED)' })
  toggleOnline(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(agentOnlineToggleSchema)) body: AgentOnlineToggleInput,
  ) {
    return this.deliveryAgentsService.toggleOnline(userId, body);
  }

  @Get('me/change-requests')
  listMyChangeRequests(@CurrentUser('id') userId: string) {
    return this.deliveryAgentsService.listMyChangeRequests(userId);
  }

  @Post('me/change-requests')
  submitChangeRequest(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(agentChangeRequestSchema)) body: AgentChangeRequestInput,
  ) {
    return this.deliveryAgentsService.submitChangeRequest(userId, body);
  }
}
