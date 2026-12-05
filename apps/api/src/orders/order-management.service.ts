import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationChannel, OrderStatus } from '@prisma/client';
import {
  AdminOrderStatusUpdateInput,
  VendorOrderStatusUpdateInput,
  isOrderStatusReversal,
  isValidVendorOrderTransition,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

const TERMINAL_ORDER_STATUSES = new Set<OrderStatus>([
  OrderStatus.DELIVERED,
  OrderStatus.CANCELLED,
  OrderStatus.REJECTED,
  OrderStatus.UNABLE_TO_SERVE,
]);

@Injectable()
export class OrderManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
  ) {}

  async listVendorOrdersByBucket(
    userId: string,
    bucket: 'ALL' | 'PAST' | 'PRESENT' | 'FUTURE' = 'ALL',
  ) {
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

    const endOfToday = new Date();
    endOfToday.setUTCHours(23, 59, 59, 999);

    const filtered = orders.filter((o) => {
      if (bucket === 'ALL') return true;
      const isTerminal = TERMINAL_ORDER_STATUSES.has(o.status);
      if (bucket === 'PAST') return isTerminal;
      if (bucket === 'FUTURE') {
        return (
          !isTerminal && o.scheduledFor !== null && o.scheduledFor.getTime() > endOfToday.getTime()
        );
      }
      // PRESENT
      return !isTerminal && (!o.scheduledFor || o.scheduledFor.getTime() <= endOfToday.getTime());
    });

    return filtered.map((o) => ({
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

  async updateVendorOrderStatus(
    userId: string,
    orderId: string,
    input: VendorOrderStatusUpdateInput,
  ) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor) throw new NotFoundException('Vendor profile not found');

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { customer: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.vendorId !== vendor.id) throw new ForbiddenException('Access denied');

    if (!isValidVendorOrderTransition(order.status, input.toStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${order.status} to ${input.toStatus}. Vendor statuses are forward-only.`,
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const o = await tx.order.update({
        where: { id: orderId },
        data: { status: input.toStatus as OrderStatus },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: input.toStatus as OrderStatus,
          changedById: userId,
          isReversal: false,
          reason: input.reason ?? null,
        },
      });
      await tx.notification.create({
        data: {
          userId: order.customerId,
          channel: NotificationChannel.IN_APP,
          title: `Order ${order.orderNumber} update`,
          body: `Your order status is now ${input.toStatus.replace(/_/g, ' ')}.`,
        },
      });
      return o;
    });

    await this.emailService.sendEmail({
      to: order.customer.email,
      subject: `Kobji Dubiye — Order ${order.orderNumber} is ${input.toStatus.replace(/_/g, ' ')}`,
      text: `Your order ${order.orderNumber} status has been updated to ${input.toStatus.replace(/_/g, ' ')}.`,
    });

    return updated;
  }

  async adminListOrders(params: {
    status?: string;
    search?: string;
    groupBy?: 'none' | 'vendor' | 'customer';
  }) {
    const orders = await this.prisma.order.findMany({
      where: {
        ...(params.status && params.status !== 'ALL'
          ? { status: params.status as OrderStatus }
          : {}),
      },
      include: {
        customer: { select: { id: true, fullName: true, email: true } },
        vendor: { select: { id: true, businessName: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const query = params.search?.trim().toLowerCase();
    const filtered = query
      ? orders.filter(
          (o) =>
            o.orderNumber.toLowerCase().includes(query) ||
            o.customer.fullName.toLowerCase().includes(query) ||
            (o.vendor?.businessName.toLowerCase().includes(query) ?? false),
        )
      : orders;

    if (params.groupBy === 'vendor') {
      const map = new Map<string, { key: string; label: string; orders: typeof filtered }>();
      for (const o of filtered) {
        const key = o.vendorId ?? 'unassigned';
        const label = o.vendor?.businessName ?? 'Unassigned Vendor';
        const group = map.get(key) ?? { key, label, orders: [] };
        group.orders.push(o);
        map.set(key, group);
      }
      return { groupBy: 'vendor', groups: Array.from(map.values()) };
    }

    if (params.groupBy === 'customer') {
      const map = new Map<string, { key: string; label: string; orders: typeof filtered }>();
      for (const o of filtered) {
        const key = o.customerId;
        const label = o.customer.fullName;
        const group = map.get(key) ?? { key, label, orders: [] };
        group.orders.push(o);
        map.set(key, group);
      }
      return { groupBy: 'customer', groups: Array.from(map.values()) };
    }

    return { groupBy: 'none', items: filtered };
  }

  async adminListOrderMonitoring() {
    return this.prisma.order.findMany({
      where: {
        status: {
          notIn: [
            OrderStatus.AWAITING_PAYMENT,
            OrderStatus.DELIVERED,
            OrderStatus.CANCELLED,
            OrderStatus.REJECTED,
            OrderStatus.UNABLE_TO_SERVE,
          ],
        },
      },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        vendor: { select: { id: true, businessName: true } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async adminUpdateOrderStatus(
    adminId: string,
    orderId: string,
    input: AdminOrderStatusUpdateInput,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { customer: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const isReversal = isOrderStatusReversal(order.status, input.toStatus);
    if (isReversal && !input.reason?.trim()) {
      throw new BadRequestException('A reason is required when reversing an order status');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const o = await tx.order.update({
        where: { id: orderId },
        data: { status: input.toStatus as OrderStatus },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: input.toStatus as OrderStatus,
          changedById: adminId,
          isReversal,
          reason: input.reason ?? null,
        },
      });
      await tx.notification.create({
        data: {
          userId: order.customerId,
          channel: NotificationChannel.IN_APP,
          title: `Order ${order.orderNumber} update`,
          body: `Your order status is now ${input.toStatus.replace(/_/g, ' ')}.`,
        },
      });
      return o;
    });

    await this.auditService.log({
      actorId: adminId,
      action: isReversal ? 'ORDER_STATUS_REVERSED' : 'ORDER_STATUS_UPDATED',
      entityType: 'Order',
      entityId: orderId,
      beforeState: { status: order.status },
      afterState: { status: input.toStatus, isReversal, reason: input.reason ?? null },
    });

    await this.emailService.sendEmail({
      to: order.customer.email,
      subject: `Kobji Dubiye — Order ${order.orderNumber} status updated`,
      text: `Your order ${order.orderNumber} status is now ${input.toStatus.replace(/_/g, ' ')}.`,
    });

    return updated;
  }

  async getCustomerOrderTracking(customerId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'desc' } },
        vendor: { select: { id: true, businessName: true } },
        deliveryAddress: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.customerId !== customerId) throw new ForbiddenException('Access denied');

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      customerSubtotalPaise: order.customerSubtotalPaise,
      deliveryFeePaise: order.deliveryFeePaise,
      customerTotalPaise: order.customerTotalPaise,
      vendor: order.vendor,
      deliveryAddress: order.deliveryAddress,
      items: order.items.map((it) => ({
        id: it.id,
        name: it.name,
        quantity: it.quantity,
        unitPricePaise: it.customerUnitPricePaise,
      })),
      statusHistory: order.statusHistory,
      payments: order.payments,
      createdAt: order.createdAt,
    };
  }
}
