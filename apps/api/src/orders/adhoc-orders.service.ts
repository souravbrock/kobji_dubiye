import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus, ApprovalStatus, OrderStatus, OrderType } from '@prisma/client';
import {
  AddToCartInput,
  CheckoutAdhocInput,
  UpdateCartItemInput,
  applyPlatformMarginPaise,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService, haversineDistanceMeters } from '../service-zones/service-zone.service';

@Injectable()
export class AdhocOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceZoneService: ServiceZoneService,
    private readonly paymentsService: PaymentsService,
    private readonly auditService: AuditService,
  ) {}

  private todayUtcDate(): Date {
    return new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  }

  async listGroupedThalis(latitude: number, longitude: number) {
    const zone = await this.serviceZoneService.findActiveZoneOrThrow(latitude, longitude);
    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const today = this.todayUtcDate();

    const vendors = await this.prisma.vendor.findMany({
      where: {
        serviceZoneId: zone.id,
        approvalStatus: AccountStatus.APPROVED,
        user: { status: AccountStatus.APPROVED },
      },
      include: {
        pickupAddress: true,
        thalis: {
          where: { approvalStatus: ApprovalStatus.APPROVED, isActive: true },
          include: {
            dailyAvailability: { where: { date: today } },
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
        return dist <= v.serviceRadiusMeters && v.thalis.length > 0;
      })
      .map((v) => {
        const thalis = v.thalis.map((t) => {
          const avail = t.dailyAvailability[0]?.availableQty ?? 0;
          return {
            id: t.id,
            name: t.name,
            description: t.description,
            photoUrl: t.photoUrl,
            itemsSummary: t.itemsSummary,
            customerPricePaise: applyPlatformMarginPaise(t.vendorPricePaise, marginPercent),
            availableQty: avail,
          };
        });
        return {
          vendorId: v.id,
          vendorName: v.businessName,
          availableThaliCount: thalis.reduce((sum, t) => sum + t.availableQty, 0),
          thalis,
        };
      });
  }

  async getCart(customerId: string) {
    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const deliveryFeePaise = config?.adhocDeliveryFeePaise ?? 2000;

    const cart = await this.prisma.cart.findUnique({
      where: { customerId },
      include: {
        items: {
          include: { thali: { include: { vendor: true } } },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      return { items: [], subtotalPaise: 0, deliveryFeePaise, totalPaise: 0 };
    }

    const items = cart.items.map((item) => {
      const unitPricePaise = applyPlatformMarginPaise(item.thali.vendorPricePaise, marginPercent);
      return {
        id: item.id,
        thaliId: item.thaliId,
        thaliName: item.thali.name,
        vendorId: item.thali.vendorId,
        vendorName: item.thali.vendor.businessName,
        quantity: item.quantity,
        unitPricePaise,
        lineTotalPaise: unitPricePaise * item.quantity,
      };
    });

    const subtotalPaise = items.reduce((s, i) => s + i.lineTotalPaise, 0);
    return {
      items,
      subtotalPaise,
      deliveryFeePaise,
      totalPaise: subtotalPaise + deliveryFeePaise,
    };
  }

  async addToCart(customerId: string, input: AddToCartInput) {
    const thali = await this.prisma.thali.findUnique({
      where: { id: input.thaliId },
      include: { vendor: true },
    });
    if (
      !thali ||
      !thali.isActive ||
      thali.approvalStatus !== ApprovalStatus.APPROVED ||
      thali.vendor.approvalStatus !== AccountStatus.APPROVED
    ) {
      throw new NotFoundException('Thali is not available');
    }

    const cart = await this.prisma.cart.upsert({
      where: { customerId },
      update: {},
      create: { customerId },
      include: { items: { include: { thali: true } } },
    });

    const otherVendorItem = cart.items.find((i) => i.thali.vendorId !== thali.vendorId);
    if (otherVendorItem) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    await this.prisma.cartItem.upsert({
      where: { cartId_thaliId: { cartId: cart.id, thaliId: input.thaliId } },
      update: { quantity: { increment: input.quantity } },
      create: { cartId: cart.id, thaliId: input.thaliId, quantity: input.quantity },
    });

    return this.getCart(customerId);
  }

  async updateCartItem(customerId: string, thaliId: string, input: UpdateCartItemInput) {
    const cart = await this.prisma.cart.findUnique({ where: { customerId } });
    if (!cart) return this.getCart(customerId);

    if (input.quantity === 0) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id, thaliId } });
    } else {
      await this.prisma.cartItem.updateMany({
        where: { cartId: cart.id, thaliId },
        data: { quantity: input.quantity },
      });
    }
    return this.getCart(customerId);
  }

  async checkoutAdhoc(customerId: string, input: CheckoutAdhocInput) {
    const customer = await this.prisma.user.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');

    let deliveryAddressId = input.deliveryAddressId;
    let serviceZoneId: string;

    if (input.address) {
      const zone = await this.serviceZoneService.findActiveZoneOrThrow(
        input.address.latitude,
        input.address.longitude,
      );
      const createdAddr = await this.prisma.address.create({
        data: {
          userId: customerId,
          serviceZoneId: zone.id,
          label: input.address.label,
          line1: input.address.line1,
          line2: input.address.line2,
          landmark: input.address.landmark,
          city: input.address.city,
          postalCode: input.address.postalCode,
          latitude: input.address.latitude,
          longitude: input.address.longitude,
          isDefault: false,
        },
      });
      deliveryAddressId = createdAddr.id;
      serviceZoneId = zone.id;
    } else if (deliveryAddressId) {
      const addr = await this.prisma.address.findUnique({ where: { id: deliveryAddressId } });
      if (!addr || addr.userId !== customerId) {
        throw new NotFoundException('Delivery address not found');
      }
      const zone = await this.serviceZoneService.findActiveZoneOrThrow(
        addr.latitude,
        addr.longitude,
      );
      serviceZoneId = zone.id;
    } else {
      throw new BadRequestException('Delivery address is required');
    }

    const cart = await this.prisma.cart.findUnique({
      where: { customerId },
      include: { items: { include: { thali: true } } },
    });
    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Your cart is empty');
    }

    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const deliveryFeePaise = config?.adhocDeliveryFeePaise ?? 2000;
    const payeeUpiId = config?.businessUpiId ?? 'kobjidubiye@upi';
    const vendorId = cart.items[0]!.thali.vendorId;
    const today = this.todayUtcDate();

    const orderNumber = `KD-${Date.now().toString(36).toUpperCase()}`;

    const order = await this.prisma.$transaction(async (tx) => {
      // Atomic stock decrement per thali to prevent overselling
      for (const item of cart.items) {
        const updated = await tx.dailyAvailability.updateMany({
          where: {
            vendorId,
            thaliId: item.thaliId,
            date: today,
            availableQty: { gte: item.quantity },
          },
          data: { availableQty: { decrement: item.quantity } },
        });
        if (updated.count === 0) {
          throw new ConflictException(
            `Insufficient stock for ${item.thali.name}. It may have just sold out.`,
          );
        }
      }

      const vendorSubtotalPaise = cart.items.reduce(
        (sum, item) => sum + item.thali.vendorPricePaise * item.quantity,
        0,
      );
      const customerSubtotalPaise = cart.items.reduce(
        (sum, item) =>
          sum +
          applyPlatformMarginPaise(item.thali.vendorPricePaise, marginPercent) * item.quantity,
        0,
      );
      const customerTotalPaise = customerSubtotalPaise + deliveryFeePaise;

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          orderType: OrderType.ADHOC,
          customerId,
          vendorId,
          serviceZoneId,
          deliveryAddressId: deliveryAddressId!,
          status: OrderStatus.AWAITING_PAYMENT,
          vendorSubtotalPaise,
          platformMarginPercent: marginPercent,
          customerSubtotalPaise,
          deliveryFeePaise,
          customerTotalPaise,
          notes: input.notes ?? null,
          items: {
            create: cart.items.map((item) => ({
              thaliId: item.thaliId,
              name: item.thali.name,
              quantity: item.quantity,
              vendorUnitPricePaise: item.thali.vendorPricePaise,
              customerUnitPricePaise: applyPlatformMarginPaise(
                item.thali.vendorPricePaise,
                marginPercent,
              ),
            })),
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: OrderStatus.AWAITING_PAYMENT,
              changedById: customerId,
              reason: 'Ad-hoc order placed',
            },
          },
        },
        include: { items: true },
      });

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return createdOrder;
    });

    const payment = await this.paymentsService.createOrderPayment({
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerId,
      customerEmail: customer.email,
      amountPaise: order.customerTotalPaise,
      payeeUpiId,
      expiresInHours: 2,
    });

    return { order, payment };
  }

  async listMyOrders(customerId: string) {
    const orders = await this.prisma.order.findMany({
      where: { customerId },
      include: {
        items: true,
        payments: { orderBy: { createdAt: 'desc' } },
        vendor: { select: { id: true, businessName: true } },
        deliveryAddress: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    // Strip internal vendor prices & margin percentage from customer responses
    return orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      orderType: o.orderType,
      status: o.status,
      customerSubtotalPaise: o.customerSubtotalPaise,
      deliveryFeePaise: o.deliveryFeePaise,
      customerTotalPaise: o.customerTotalPaise,
      vendor: o.vendor,
      deliveryAddress: o.deliveryAddress,
      items: o.items.map((it) => ({
        id: it.id,
        name: it.name,
        quantity: it.quantity,
        unitPricePaise: it.customerUnitPricePaise,
      })),
      payments: o.payments,
      createdAt: o.createdAt,
    }));
  }

  async cancelMyOrder(customerId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.customerId !== customerId) throw new ForbiddenException('Access denied');

    if (order.status !== OrderStatus.AWAITING_PAYMENT && order.status !== OrderStatus.RECEIVED) {
      throw new BadRequestException(`Order cannot be cancelled once it is ${order.status}`);
    }

    const today = this.todayUtcDate();
    const cancelled = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.CANCELLED },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: OrderStatus.CANCELLED,
          changedById: customerId,
          reason: 'Cancelled by customer',
        },
      });
      for (const item of order.items) {
        if (item.thaliId && order.vendorId) {
          await tx.dailyAvailability.updateMany({
            where: { vendorId: order.vendorId, thaliId: item.thaliId, date: today },
            data: { availableQty: { increment: item.quantity } },
          });
        }
      }
      return updated;
    });

    await this.auditService.log({
      actorId: customerId,
      action: 'ORDER_CANCELLED_BY_CUSTOMER',
      entityType: 'Order',
      entityId: orderId,
      beforeState: { status: order.status },
      afterState: { status: OrderStatus.CANCELLED },
    });

    return cancelled;
  }

  async listVendorOrders(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor) throw new NotFoundException('Vendor profile not found');

    const orders = await this.prisma.order.findMany({
      where: {
        vendorId: vendor.id,
        status: { not: OrderStatus.AWAITING_PAYMENT },
      },
      include: {
        items: true,
        customer: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Vendors only ever see their own vendor prices, never platform margin or customer total
    return orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      orderType: o.orderType,
      status: o.status,
      vendorSubtotalPaise: o.vendorSubtotalPaise,
      scheduledFor: o.scheduledFor,
      customerName: o.customer.fullName,
      items: o.items.map((it) => ({
        id: it.id,
        name: it.name,
        quantity: it.quantity,
        vendorUnitPricePaise: it.vendorUnitPricePaise,
      })),
      createdAt: o.createdAt,
    }));
  }
}
