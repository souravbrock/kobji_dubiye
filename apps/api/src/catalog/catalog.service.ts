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
  MenuSectionType,
  TicketStatus,
} from '@prisma/client';
import {
  CreateCatalogCategoryInput,
  CreateCatalogDishInput,
  FoodApprovalDecisionInput,
  NewDishRequestInput,
  SetDailyAvailabilityInput,
  UpsertVendorMenuInput,
  applyPlatformMarginPaise,
  formatMenuDisplayName,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService, haversineDistanceMeters } from '../service-zones/service-zone.service';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
    private readonly serviceZoneService: ServiceZoneService,
  ) {}

  listCategories() {
    return this.prisma.catalogCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  listDishes(sectionType?: MenuSectionType, mealType?: MealType) {
    return this.prisma.catalogDish.findMany({
      where: {
        isActive: true,
        category: {
          isActive: true,
          ...(sectionType ? { sectionType } : {}),
          ...(mealType ? { mealType } : {}),
        },
      },
      include: { category: true },
      orderBy: { name: 'asc' },
    });
  }

  async createCategory(adminId: string, input: CreateCatalogCategoryInput) {
    const category = await this.prisma.catalogCategory.create({
      data: {
        name: input.name,
        slug: input.slug,
        mealType: (input.mealType as MealType | undefined) ?? null,
        sectionType: input.sectionType as MenuSectionType,
        sortOrder: input.sortOrder,
        isActive: true,
      },
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'CATALOG_CATEGORY_CREATED',
      entityType: 'CatalogCategory',
      entityId: category.id,
      afterState: category,
    });
    return category;
  }

  async createDish(adminId: string, input: CreateCatalogDishInput) {
    const dish = await this.prisma.catalogDish.create({
      data: {
        categoryId: input.categoryId,
        name: input.name,
        description: input.description ?? null,
        dietaryType: input.dietaryType as DietaryType,
        imageUrl: input.imageUrl || null,
        isActive: true,
      },
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'CATALOG_DISH_CREATED',
      entityType: 'CatalogDish',
      entityId: dish.id,
      afterState: dish,
    });
    return dish;
  }

  private async getApprovedVendorForUser(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor || vendor.approvalStatus !== AccountStatus.APPROVED) {
      throw new ForbiddenException('Only approved vendors can manage menus');
    }
    return vendor;
  }

  async listVendorMenus(userId: string) {
    const vendor = await this.getApprovedVendorForUser(userId);
    const menus = await this.prisma.menu.findMany({
      where: { vendorId: vendor.id },
      include: {
        items: { include: { catalogDish: true } },
        dailyAvailability: true,
      },
      orderBy: [{ mealType: 'asc' }, { vendorPricePaise: 'asc' }, { createdAt: 'asc' }],
    });

    return menus.map((menu) => ({
      ...menu,
      displayName: formatMenuDisplayName(menu, menus),
    }));
  }

  async createVendorMenu(userId: string, input: UpsertVendorMenuInput) {
    const vendor = await this.getApprovedVendorForUser(userId);

    const menu = await this.prisma.menu.create({
      data: {
        vendorId: vendor.id,
        label: input.label || null,
        mealType: input.mealType as MealType,
        vendorPricePaise: input.vendorPricePaise,
        isAvailableForDaily: input.isAvailableForDaily,
        approvalStatus: ApprovalStatus.PENDING,
        items: {
          create: input.items.map((item) => ({
            catalogDishId: item.catalogDishId,
            sectionType: item.sectionType as MenuSectionType,
            quantityNote: item.quantityNote ?? null,
          })),
        },
      },
      include: { items: { include: { catalogDish: true } } },
    });

    const siblings = await this.prisma.menu.findMany({ where: { vendorId: vendor.id } });
    return {
      ...menu,
      displayName: formatMenuDisplayName(menu, siblings),
    };
  }

  async updateVendorMenu(userId: string, menuId: string, input: UpsertVendorMenuInput) {
    const vendor = await this.getApprovedVendorForUser(userId);
    const existing = await this.prisma.menu.findUnique({ where: { id: menuId } });
    if (!existing || existing.vendorId !== vendor.id) {
      throw new NotFoundException('Menu not found');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.menuItem.deleteMany({ where: { menuId } });
      return tx.menu.update({
        where: { id: menuId },
        data: {
          label: input.label || null,
          mealType: input.mealType as MealType,
          vendorPricePaise: input.vendorPricePaise,
          isAvailableForDaily: input.isAvailableForDaily,
          approvalStatus: ApprovalStatus.PENDING,
          rejectionReason: null,
          items: {
            create: input.items.map((item) => ({
              catalogDishId: item.catalogDishId,
              sectionType: item.sectionType as MenuSectionType,
              quantityNote: item.quantityNote ?? null,
            })),
          },
        },
        include: { items: { include: { catalogDish: true } } },
      });
    });

    const siblings = await this.prisma.menu.findMany({ where: { vendorId: vendor.id } });
    return {
      ...updated,
      displayName: formatMenuDisplayName(updated, siblings),
    };
  }

  async archiveVendorMenu(userId: string, menuId: string) {
    const vendor = await this.getApprovedVendorForUser(userId);
    const existing = await this.prisma.menu.findUnique({ where: { id: menuId } });
    if (!existing || existing.vendorId !== vendor.id) {
      throw new NotFoundException('Menu not found');
    }
    return this.prisma.menu.update({
      where: { id: menuId },
      data: { approvalStatus: ApprovalStatus.PAUSED },
    });
  }

  async setMenuAvailability(userId: string, menuId: string, input: SetDailyAvailabilityInput) {
    const vendor = await this.getApprovedVendorForUser(userId);
    const existing = await this.prisma.menu.findUnique({ where: { id: menuId } });
    if (!existing || existing.vendorId !== vendor.id) {
      throw new NotFoundException('Menu not found');
    }

    const dateObj = new Date(`${input.date}T00:00:00.000Z`);
    return this.prisma.dailyAvailability.upsert({
      where: {
        vendorId_menuId_date: {
          vendorId: vendor.id,
          menuId,
          date: dateObj,
        },
      },
      update: { availableQty: input.availableQty },
      create: {
        vendorId: vendor.id,
        menuId,
        date: dateObj,
        availableQty: input.availableQty,
      },
    });
  }

  async requestNewDish(userId: string, input: NewDishRequestInput) {
    await this.getApprovedVendorForUser(userId);
    const ticketNumber = `DISH-${Date.now().toString(36).toUpperCase()}`;
    return this.prisma.ticket.create({
      data: {
        ticketNumber,
        createdById: userId,
        subject: `New Dish Request: ${input.dishName} (${input.mealType}/${input.sectionType})`,
        category: 'NEW_DISH_REQUEST',
        status: TicketStatus.YET_TO_RESOLVE,
        messages: {
          create: {
            senderId: userId,
            message: `Dish: ${input.dishName}, Dietary: ${input.dietaryType}, Notes: ${input.notes ?? 'None'}`,
          },
        },
      },
    });
  }

  async adminListFoodGroupedByVendor(status?: string) {
    const where = status && status !== 'ALL' ? { approvalStatus: status as ApprovalStatus } : {};
    const menus = await this.prisma.menu.findMany({
      where,
      include: {
        vendor: { select: { id: true, businessName: true, approvalStatus: true } },
        items: { include: { catalogDish: true } },
      },
      orderBy: [{ vendorId: 'asc' }, { mealType: 'asc' }, { createdAt: 'asc' }],
    });

    const grouped = new Map<
      string,
      { vendorId: string; businessName: string; vendorStatus: string; menus: unknown[] }
    >();

    for (const menu of menus) {
      const vendorMenus = menus.filter((m) => m.vendorId === menu.vendorId);
      const entry = grouped.get(menu.vendorId) ?? {
        vendorId: menu.vendorId,
        businessName: menu.vendor.businessName,
        vendorStatus: menu.vendor.approvalStatus,
        menus: [],
      };
      entry.menus.push({
        ...menu,
        displayName: formatMenuDisplayName(menu, vendorMenus),
      });
      grouped.set(menu.vendorId, entry);
    }

    return Array.from(grouped.values());
  }

  async adminDecideMenu(menuId: string, adminId: string, input: FoodApprovalDecisionInput) {
    const menu = await this.prisma.menu.findUnique({
      where: { id: menuId },
      include: { vendor: true },
    });
    if (!menu) {
      throw new NotFoundException('Menu not found');
    }

    if (input.decision === 'REJECT' && !input.reason?.trim()) {
      throw new BadRequestException('A rejection reason is required');
    }

    const nextMap: Record<FoodApprovalDecisionInput['decision'], ApprovalStatus> = {
      APPROVE: ApprovalStatus.APPROVED,
      RESUME: ApprovalStatus.APPROVED,
      REJECT: ApprovalStatus.REJECTED,
      PAUSE: ApprovalStatus.PAUSED,
    };

    const nextStatus = nextMap[input.decision];
    const reason =
      input.decision === 'REJECT' || input.decision === 'PAUSE' ? (input.reason ?? null) : null;

    const updated = await this.prisma.menu.update({
      where: { id: menuId },
      data: { approvalStatus: nextStatus, rejectionReason: reason },
    });

    await this.auditService.log({
      actorId: adminId,
      action: `MENU_${input.decision}`,
      entityType: 'Menu',
      entityId: menuId,
      beforeState: { approvalStatus: menu.approvalStatus },
      afterState: { approvalStatus: nextStatus, rejectionReason: reason },
    });

    await this.emailService.sendEmail({
      to: menu.vendor.contactEmail,
      subject: `Kobji Dubiye — Menu ${nextStatus}`,
      text: `Your ${menu.mealType} menu (${menu.label ?? '₹' + menu.vendorPricePaise / 100}) is now ${nextStatus}.${
        reason ? ` Reason: ${reason}` : ''
      }`,
    });

    return updated;
  }

  async listCustomerApprovedMenus(latitude: number, longitude: number, mealType?: MealType) {
    const zone = await this.serviceZoneService.findActiveZoneOrThrow(latitude, longitude);
    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;

    const menus = await this.prisma.menu.findMany({
      where: {
        approvalStatus: ApprovalStatus.APPROVED,
        ...(mealType ? { mealType } : {}),
        vendor: {
          serviceZoneId: zone.id,
          approvalStatus: AccountStatus.APPROVED,
          user: { status: AccountStatus.APPROVED },
        },
      },
      include: {
        vendor: { include: { pickupAddress: true } },
        items: { include: { catalogDish: true } },
      },
      orderBy: [{ mealType: 'asc' }, { vendorPricePaise: 'asc' }],
    });

    return menus
      .filter((m) => {
        const dist = haversineDistanceMeters(
          m.vendor.pickupAddress.latitude,
          m.vendor.pickupAddress.longitude,
          latitude,
          longitude,
        );
        return dist <= m.vendor.serviceRadiusMeters;
      })
      .map((m) => {
        const customerPricePaise = applyPlatformMarginPaise(m.vendorPricePaise, marginPercent);
        const vendorMenus = menus.filter((x) => x.vendorId === m.vendorId);
        return {
          id: m.id,
          vendorId: m.vendorId,
          vendorName: m.vendor.businessName,
          mealType: m.mealType,
          label: m.label,
          displayName: formatMenuDisplayName(
            { ...m, vendorPricePaise: customerPricePaise },
            vendorMenus.map((vm) => ({
              ...vm,
              vendorPricePaise: applyPlatformMarginPaise(vm.vendorPricePaise, marginPercent),
            })),
          ),
          customerPricePaise,
          isAvailableForDaily: m.isAvailableForDaily,
          items: m.items.map((item) => ({
            id: item.id,
            sectionType: item.sectionType,
            dishName: item.catalogDish.name,
            dietaryType: item.catalogDish.dietaryType,
            imageUrl: item.catalogDish.imageUrl,
          })),
        };
      });
  }
}
