import { Injectable } from '@nestjs/common';
import {
  DeliveryPricingType,
  OrderType,
  Prisma,
  ServiceZoneType,
  TransportMode,
} from '@prisma/client';
import { ServiceZoneInput, UpdateSystemConfigInput } from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getSettings() {
    const [config, serviceZones, deliveryFeeRules] = await Promise.all([
      this.prisma.systemConfig.findUnique({ where: { id: 'default' } }),
      this.prisma.serviceZone.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.deliveryFeeRule.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);

    return { config, serviceZones, deliveryFeeRules };
  }

  async updateConfig(adminId: string, input: UpdateSystemConfigInput) {
    const before = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const updated = await this.prisma.systemConfig.upsert({
      where: { id: 'default' },
      update: input,
      create: {
        id: 'default',
        businessUpiId: input.businessUpiId ?? 'kobjidubiye@upi',
        platformMarginPercent: input.platformMarginPercent ?? 10,
        dailyDeliveryFeePaise: input.dailyDeliveryFeePaise ?? 1500,
        adhocDeliveryFeePaise: input.adhocDeliveryFeePaise ?? 2500,
        dailyCutoffHours: input.dailyCutoffHours ?? 24,
        partyLockDays: input.partyLockDays ?? 7,
        partyBiddingWindowHours: input.partyBiddingWindowHours ?? 48,
        partyShortBiddingHours: input.partyShortBiddingHours ?? 24,
        partyPaymentWindowHours: input.partyPaymentWindowHours ?? 24,
        autoDispatchEnabled: input.autoDispatchEnabled ?? false,
      },
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'SYSTEM_CONFIG_UPDATED',
      entityType: 'SystemConfig',
      entityId: 'default',
      beforeState: before,
      afterState: updated,
    });

    return updated;
  }

  async createServiceZone(adminId: string, input: ServiceZoneInput) {
    const zone = await this.prisma.serviceZone.create({
      data: {
        name: input.name,
        type: input.type as ServiceZoneType,
        centerLat: input.centerLat,
        centerLng: input.centerLng,
        radiusMeters: input.radiusMeters ?? 3000,
        polygonGeoJson: input.polygonGeoJson as Prisma.InputJsonValue | undefined,
        isActive: input.isActive,
      },
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'SERVICE_ZONE_CREATED',
      entityType: 'ServiceZone',
      entityId: zone.id,
      afterState: zone,
    });

    return zone;
  }

  async updateServiceZone(zoneId: string, adminId: string, input: Partial<ServiceZoneInput>) {
    const before = await this.prisma.serviceZone.findUnique({ where: { id: zoneId } });
    const updated = await this.prisma.serviceZone.update({
      where: { id: zoneId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.centerLat !== undefined ? { centerLat: input.centerLat } : {}),
        ...(input.centerLng !== undefined ? { centerLng: input.centerLng } : {}),
        ...(input.radiusMeters !== undefined ? { radiusMeters: input.radiusMeters } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'SERVICE_ZONE_UPDATED',
      entityType: 'ServiceZone',
      entityId: zoneId,
      beforeState: before,
      afterState: updated,
    });

    return updated;
  }

  async createDeliveryFeeRule(
    adminId: string,
    input: {
      serviceZoneId: string;
      orderType: OrderType;
      pricingType: DeliveryPricingType;
      flatFeePaise?: number;
      transportMode?: TransportMode;
      baseFeePaise?: number;
      perKmFeePaise?: number;
      minGuests?: number;
      maxGuests?: number;
      isActive?: boolean;
    },
  ) {
    const rule = await this.prisma.deliveryFeeRule.create({
      data: {
        serviceZoneId: input.serviceZoneId,
        orderType: input.orderType,
        pricingType: input.pricingType,
        flatFeePaise: input.flatFeePaise ?? null,
        transportMode: input.transportMode ?? null,
        baseFeePaise: input.baseFeePaise ?? null,
        perKmFeePaise: input.perKmFeePaise ?? null,
        minGuests: input.minGuests ?? null,
        maxGuests: input.maxGuests ?? null,
        isActive: input.isActive ?? true,
      },
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'DELIVERY_FEE_RULE_CREATED',
      entityType: 'DeliveryFeeRule',
      entityId: rule.id,
      afterState: rule,
    });

    return rule;
  }
}
