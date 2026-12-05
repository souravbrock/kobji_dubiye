import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DeliveryPricingType, OrderType, TransportMode, UserRole } from '@prisma/client';
import { z } from 'zod';
import {
  ServiceZoneInput,
  UpdateSystemConfigInput,
  serviceZoneSchema,
  updateSystemConfigSchema,
} from '@kobji/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireApproved, Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { AdminSettingsService } from './admin-settings.service';

const createDeliveryRuleSchema = z.object({
  serviceZoneId: z.string().uuid(),
  orderType: z.nativeEnum(OrderType),
  pricingType: z.nativeEnum(DeliveryPricingType),
  flatFeePaise: z.coerce.number().int().min(0).optional(),
  transportMode: z.nativeEnum(TransportMode).optional(),
  baseFeePaise: z.coerce.number().int().min(0).optional(),
  perKmFeePaise: z.coerce.number().int().min(0).optional(),
  minGuests: z.coerce.number().int().min(1).optional(),
  maxGuests: z.coerce.number().int().min(1).optional(),
  isActive: z.boolean().default(true),
});

@ApiTags('Admin - Settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
@RequireApproved()
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly adminSettingsService: AdminSettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get system config, service zones, and delivery fee rules' })
  getSettings() {
    return this.adminSettingsService.getSettings();
  }

  @Patch('config')
  @ApiOperation({ summary: 'Update global platform settings' })
  updateConfig(
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(updateSystemConfigSchema)) body: UpdateSystemConfigInput,
  ) {
    return this.adminSettingsService.updateConfig(adminId, body);
  }

  @Post('service-zones')
  @ApiOperation({ summary: 'Create a new service zone' })
  createServiceZone(
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(serviceZoneSchema)) body: ServiceZoneInput,
  ) {
    return this.adminSettingsService.createServiceZone(adminId, body);
  }

  @Patch('service-zones/:id')
  @ApiOperation({ summary: 'Update a service zone' })
  updateServiceZone(
    @Param('id') id: string,
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(serviceZoneSchema.partial())) body: Partial<ServiceZoneInput>,
  ) {
    return this.adminSettingsService.updateServiceZone(id, adminId, body);
  }

  @Post('delivery-fee-rules')
  @ApiOperation({ summary: 'Create a delivery fee rule' })
  createDeliveryFeeRule(
    @CurrentUser('id') adminId: string,
    @Body(new ZodValidationPipe(createDeliveryRuleSchema))
    body: z.infer<typeof createDeliveryRuleSchema>,
  ) {
    return this.adminSettingsService.createDeliveryFeeRule(adminId, body);
  }
}
