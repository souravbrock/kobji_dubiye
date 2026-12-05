import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  ApprovalStatus,
  DietaryType,
  MealType,
  OrderStatus,
  OrderType,
  SubscriptionStatus,
} from '@prisma/client';
import {
  AdminDailyStatusInput,
  CreateDailySubscriptionInput,
  DailyPlanCellInput,
  UpdateDailyCellsInput,
  applyPlatformMarginPaise,
  computeMealCutoffUtc,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService, haversineDistanceMeters } from '../service-zones/service-zone.service';

@Injectable()
export class DailyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceZoneService: ServiceZoneService,
    private readonly paymentsService: PaymentsService,
    private readonly auditService: AuditService,
  ) {}

  async listVendorOptions(latitude: number, longitude: number, mealType?: MealType) {
    const zone = await this.serviceZoneService.findActiveZoneOrThrow(latitude, longitude);
    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;

    const vendors = await this.prisma.vendor.findMany({
      where: {
        serviceZoneId: zone.id,
        approvalStatus: AccountStatus.APPROVED,
        user: { status: AccountStatus.APPROVED },
      },
      include: {
        pickupAddress: true,
        menus: {
          where: {
            approvalStatus: ApprovalStatus.APPROVED,
            isAvailableForDaily: true,
            ...(mealType ? { mealType } : {}),
          },
        },
      },
      orderBy: { businessName: 'asc' },
    });

    return vendors
      .filter((v) => {
        const dist = haversineDistanceMeters(
          v.pickupAddress.latitude,
          v.pickupAddress.longitude,
          latitude,
          longitude,
        );
        return dist <= v.serviceRadiusMeters && v.menus.length > 0;
      })
      .map((v) => ({
        vendorId: v.id,
        vendorName: v.businessName,
        menus: v.menus.map((m) => ({
          menuId: m.id,
          mealType: m.mealType,
          label: m.label,
          customerPricePaise: applyPlatformMarginPaise(m.vendorPricePaise, marginPercent),
        })),
      }));
  }

  private async validateCellVendorAndMenu(
    cell: DailyPlanCellInput,
    zoneId: string,
    marginPercent: number,
    dailyFeePaise: number,
  ) {
    if (cell.isNotRequired) {
      return {
        vendorId: null,
        menuId: null,
        vendorPricePaise: 0,
        customerPricePaise: 0,
        deliveryFeePaise: 0,
        dietaryTypes: [] as DietaryType[],
      };
    }

    if (!cell.vendorId || !cell.menuId) {
      throw new BadRequestException(
        `Vendor and menu are required for ${cell.date} ${cell.mealType} unless marked Not Required`,
      );
    }

    const vendor = await this.prisma.vendor.findUnique({
      where: { id: cell.vendorId },
      include: { user: true },
    });
    if (
      !vendor ||
      vendor.approvalStatus !== AccountStatus.APPROVED ||
      vendor.user.status !== AccountStatus.APPROVED
    ) {
      throw new ForbiddenException('Selected vendor is not approved or is paused');
    }
    if (vendor.serviceZoneId !== zoneId) {
      throw new BadRequestException('Selected vendor is outside your service zone');
    }

    const menu = await this.prisma.menu.findUnique({ where: { id: cell.menuId } });
    if (
      !menu ||
      menu.vendorId !== vendor.id ||
      menu.approvalStatus !== ApprovalStatus.APPROVED ||
      !menu.isAvailableForDaily
    ) {
      throw new BadRequestException('Selected menu is not approved for Daily subscriptions');
    }

    return {
      vendorId: vendor.id,
      menuId: menu.id,
      vendorPricePaise: menu.vendorPricePaise,
      customerPricePaise: applyPlatformMarginPaise(menu.vendorPricePaise, marginPercent),
      deliveryFeePaise: dailyFeePaise,
      dietaryTypes: cell.dietaryTypes as DietaryType[],
    };
  }

  async createSubscription(customerId: string, input: CreateDailySubscriptionInput) {
    const customer = await this.prisma.user.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');

    let deliveryAddressId = input.deliveryAddressId;
    let serviceZoneId: string;

    if (input.address) {
      const zone = await this.serviceZoneService.findActiveZoneOrThrow(
        input.address.latitude,
        input.address.longitude,
      );
      const addr = await this.prisma.address.create({
        data: {
          userId: customerId,
          serviceZoneId: zone.id,
          label: input.address.label,
          line1: input.address.line1,
          city: input.address.city,
          postalCode: input.address.postalCode,
          latitude: input.address.latitude,
          longitude: input.address.longitude,
        },
      });
      deliveryAddressId = addr.id;
      serviceZoneId = zone.id;
    } else if (deliveryAddressId) {
      const addr = await this.prisma.address.findUnique({ where: { id: deliveryAddressId } });
      if (!addr || addr.userId !== customerId) throw new NotFoundException('Address not found');
      const zone = await this.serviceZoneService.findActiveZoneOrThrow(
        addr.latitude,
        addr.longitude,
      );
      serviceZoneId = zone.id;
    } else {
      throw new BadRequestException('Delivery address is required');
    }

    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const dailyFeePaise = config?.dailyDeliveryFeePaise ?? 1500;
    const cutoffHours = config?.dailyCutoffHours ?? 24;
    const payeeUpiId = config?.businessUpiId ?? 'kobjidubiye@upi';

    let totalVendorPaise = 0;
    let totalCustomerMealsPaise = 0;
    let totalDeliveryPaise = 0;

    const resolvedCells: Array<{
      date: Date;
      mealType: MealType;
      isNotRequired: boolean;
      cutoffAt: Date;
      vendorId: string | null;
      menuId: string | null;
      vendorPricePaise: number;
      customerPricePaise: number;
      deliveryFeePaise: number;
      dietaryTypes: DietaryType[];
    }> = [];

    for (const cell of input.cells) {
      const resolved = await this.validateCellVendorAndMenu(
        cell,
        serviceZoneId,
        marginPercent,
        dailyFeePaise,
      );
      totalVendorPaise += resolved.vendorPricePaise;
      totalCustomerMealsPaise += resolved.customerPricePaise;
      totalDeliveryPaise += resolved.deliveryFeePaise;

      resolvedCells.push({
        date: new Date(`${cell.date}T00:00:00.000Z`),
        mealType: cell.mealType as MealType,
        isNotRequired: cell.isNotRequired,
        cutoffAt: computeMealCutoffUtc(cell.date, cell.mealType, cutoffHours),
        ...resolved,
      });
    }

    const totalPayablePaise = totalCustomerMealsPaise + totalDeliveryPaise;

    const subscription = await this.prisma.dailySubscription.create({
      data: {
        customerId,
        serviceZoneId,
        deliveryAddressId: deliveryAddressId!,
        month: input.month,
        year: input.year,
        status: SubscriptionStatus.AWAITING_PAYMENT,
        totalVendorPaise,
        totalCustomerMealsPaise,
        totalDeliveryPaise,
        totalPayablePaise,
        isFrozen: true,
        plans: {
          create: resolvedCells.map((rc) => ({
            date: rc.date,
            mealType: rc.mealType,
            vendorId: rc.vendorId,
            menuId: rc.menuId,
            isNotRequired: rc.isNotRequired,
            cutoffAt: rc.cutoffAt,
            vendorPricePaise: rc.vendorPricePaise,
            customerPricePaise: rc.customerPricePaise,
            deliveryFeePaise: rc.deliveryFeePaise,
            selections: {
              create: rc.dietaryTypes.map((dt) => ({ dietaryType: dt })),
            },
          })),
        },
      },
      include: { plans: { include: { selections: true } } },
    });

    const subRef = `DAILY-${input.year}${String(input.month).padStart(2, '0')}`;
    const payment = await this.paymentsService.createOrderPayment({
      dailySubscriptionId: subscription.id,
      orderNumber: subRef,
      customerId,
      customerEmail: customer.email,
      amountPaise: totalPayablePaise,
      payeeUpiId,
    });

    return { subscription, payment };
  }

  async updateSubscriptionCells(
    customerId: string,
    subscriptionId: string,
    input: UpdateDailyCellsInput,
  ) {
    const sub = await this.prisma.dailySubscription.findUnique({
      where: { id: subscriptionId },
      include: { plans: true },
    });
    if (!sub) throw new NotFoundException('Subscription not found');
    if (sub.customerId !== customerId) throw new ForbiddenException('Access denied');

    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const dailyFeePaise = config?.dailyDeliveryFeePaise ?? 1500;
    const now = Date.now();

    for (const cell of input.cells) {
      const targetDate = `${cell.date}T00:00:00.000Z`;
      const existingPlan = sub.plans.find(
        (p) => p.date.toISOString() === targetDate && p.mealType === cell.mealType,
      );
      if (!existingPlan) {
        throw new NotFoundException(`No meal plan found for ${cell.date} ${cell.mealType}`);
      }
      if (existingPlan.cutoffAt.getTime() <= now || existingPlan.generatedOrderId) {
        throw new BadRequestException(
          `Meal ${cell.date} ${cell.mealType} is locked past its cut-off and cannot be edited`,
        );
      }

      const resolved = await this.validateCellVendorAndMenu(
        cell,
        sub.serviceZoneId,
        marginPercent,
        dailyFeePaise,
      );

      await this.prisma.$transaction(async (tx) => {
        await tx.dailySelection.deleteMany({ where: { dailyPlanId: existingPlan.id } });
        await tx.dailyPlan.update({
          where: { id: existingPlan.id },
          data: {
            vendorId: resolved.vendorId,
            menuId: resolved.menuId,
            isNotRequired: cell.isNotRequired,
            vendorPricePaise: resolved.vendorPricePaise,
            customerPricePaise: resolved.customerPricePaise,
            deliveryFeePaise: resolved.deliveryFeePaise,
            selections: {
              create: resolved.dietaryTypes.map((dt) => ({ dietaryType: dt })),
            },
          },
        });
      });
    }

    return this.prisma.dailySubscription.findUnique({
      where: { id: subscriptionId },
      include: { plans: { include: { selections: true } } },
    });
  }

  async skipPlan(customerId: string, planId: string) {
    const plan = await this.prisma.dailyPlan.findUnique({
      where: { id: planId },
      include: { subscription: true },
    });
    if (!plan) throw new NotFoundException('Meal plan not found');
    if (plan.subscription.customerId !== customerId) throw new ForbiddenException('Access denied');

    if (plan.cutoffAt.getTime() <= Date.now() || plan.generatedOrderId) {
      throw new BadRequestException('Cannot skip a meal past its cut-off time');
    }

    return this.prisma.dailyPlan.update({
      where: { id: planId },
      data: { isSkipped: true },
    });
  }

  async generateDueOrders(now: Date = new Date()) {
    const duePlans = await this.prisma.dailyPlan.findMany({
      where: {
        isSkipped: false,
        isNotRequired: false,
        generatedOrderId: null,
        cutoffAt: { lte: now },
        vendorId: { not: null },
        subscription: { status: SubscriptionStatus.ACTIVE },
      },
      include: {
        subscription: true,
        selections: true,
        menu: true,
      },
    });

    const createdOrders = [];
    for (const plan of duePlans) {
      if (!plan.vendorId) continue;
      const orderNumber = `KD-DLY-${plan.id.slice(0, 6).toUpperCase()}`;
      const prefs = plan.selections.map((s) => s.dietaryType).join(', ');

      const order = await this.prisma.$transaction(async (tx) => {
        const o = await tx.order.create({
          data: {
            orderNumber,
            orderType: OrderType.DAILY,
            customerId: plan.subscription.customerId,
            vendorId: plan.vendorId,
            serviceZoneId: plan.subscription.serviceZoneId,
            deliveryAddressId: plan.subscription.deliveryAddressId,
            status: OrderStatus.RECEIVED,
            vendorSubtotalPaise: plan.vendorPricePaise,
            platformMarginPercent: 10,
            customerSubtotalPaise: plan.customerPricePaise,
            deliveryFeePaise: plan.deliveryFeePaise,
            customerTotalPaise: plan.customerPricePaise + plan.deliveryFeePaise,
            scheduledFor: plan.date,
            notes: prefs ? `Preferences: ${prefs}` : null,
            items: {
              create: [
                {
                  menuId: plan.menuId,
                  name: `${plan.mealType} (${plan.menu?.label ?? 'Daily Plan'})`,
                  quantity: 1,
                  vendorUnitPricePaise: plan.vendorPricePaise,
                  customerUnitPricePaise: plan.customerPricePaise,
                },
              ],
            },
          },
        });
        await tx.dailyPlan.update({
          where: { id: plan.id },
          data: { generatedOrderId: o.id },
        });
        return o;
      });

      createdOrders.push(order);
    }

    return { generatedCount: createdOrders.length, orders: createdOrders };
  }

  listMySubscriptions(customerId: string) {
    return this.prisma.dailySubscription.findMany({
      where: { customerId },
      include: {
        plans: { include: { selections: true }, orderBy: [{ date: 'asc' }, { mealType: 'asc' }] },
        payments: true,
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
  }

  adminListSubscriptions() {
    return this.prisma.dailySubscription.findMany({
      include: {
        customer: { select: { id: true, fullName: true, email: true } },
        plans: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async adminUpdateStatus(subscriptionId: string, adminId: string, input: AdminDailyStatusInput) {
    const sub = await this.prisma.dailySubscription.findUnique({ where: { id: subscriptionId } });
    if (!sub) throw new NotFoundException('Subscription not found');

    const updated = await this.prisma.dailySubscription.update({
      where: { id: subscriptionId },
      data: { status: input.status as SubscriptionStatus },
    });

    await this.auditService.log({
      actorId: adminId,
      action: `DAILY_SUBSCRIPTION_${input.status}`,
      entityType: 'DailySubscription',
      entityId: subscriptionId,
      beforeState: { status: sub.status },
      afterState: { status: input.status, reason: input.reason ?? null },
    });

    return updated;
  }
}
