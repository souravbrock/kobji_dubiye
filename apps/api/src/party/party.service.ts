import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  ApprovalStatus,
  BidStatus,
  DeliveryPricingType,
  MenuSectionType,
  NotificationChannel,
  OrderStatus,
  OrderType,
  PartyAuctionStatus,
  TransportMode,
  UserRole,
} from '@prisma/client';
import {
  AdminPartyBoundsInput,
  CreatePartyEventInput,
  EditPartyEventInput,
  PlacePartyBidInput,
  applyPlatformMarginPaise,
  computePartyBiddingWindow,
  isPartyLockedAt,
  suggestPartyTransportMode,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService, haversineDistanceMeters } from '../service-zones/service-zone.service';

@Injectable()
export class PartyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceZoneService: ServiceZoneService,
    private readonly paymentsService: PaymentsService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
  ) {}

  private async getVendorDishIds(vendorId: string): Promise<Set<string>> {
    const menus = await this.prisma.menu.findMany({
      where: { vendorId, approvalStatus: ApprovalStatus.APPROVED },
      include: { items: true },
    });
    const set = new Set<string>();
    for (const m of menus) {
      for (const it of m.items) {
        set.add(it.catalogDishId);
      }
    }
    return set;
  }

  async createEvent(customerId: string, input: CreatePartyEventInput) {
    const eventAt = new Date(input.eventAt);
    const now = new Date();
    if (eventAt.getTime() <= now.getTime()) {
      throw new BadRequestException('Event date and time must be in the future');
    }

    const zone = await this.serviceZoneService.findActiveZoneOrThrow(
      input.deliveryLat,
      input.deliveryLng,
    );

    let deliveryAddressId = input.deliveryAddressId;
    if (input.address) {
      const addr = await this.prisma.address.create({
        data: {
          userId: customerId,
          serviceZoneId: zone.id,
          label: input.address.label,
          line1: input.address.line1,
          city: input.address.city,
          postalCode: input.address.postalCode,
          latitude: input.deliveryLat,
          longitude: input.deliveryLng,
        },
      });
      deliveryAddressId = addr.id;
    } else if (!deliveryAddressId) {
      throw new BadRequestException('Delivery address is required');
    }

    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const lockDays = config?.partyLockDays ?? 7;
    const defaultHours = config?.partyBiddingWindowHours ?? 48;
    const shortHours = config?.partyShortBiddingHours ?? 24;

    const { opensAt, closesAt, isLockedImmediately } = computePartyBiddingWindow(
      eventAt,
      now,
      lockDays,
      defaultHours,
      shortHours,
    );

    const recommendedMode = suggestPartyTransportMode(input.guestCount) as TransportMode;

    const event = await this.prisma.partyEvent.create({
      data: {
        customerId,
        serviceZoneId: zone.id,
        deliveryAddressId,
        eventName: input.eventName,
        eventAt,
        guestCount: input.guestCount,
        deliveryLat: input.deliveryLat,
        deliveryLng: input.deliveryLng,
        isLocked: isLockedImmediately,
        lockedAt: isLockedImmediately ? now : null,
        recommendedMode,
        assignedMode: recommendedMode,
        biddingStatus: PartyAuctionStatus.OPEN,
        biddingOpensAt: opensAt,
        biddingClosesAt: closesAt,
        items: {
          create: input.items.map((it) => ({
            sectionType: it.sectionType as MenuSectionType,
            catalogDishId: it.catalogDishId,
          })),
        },
      },
      include: { items: { include: { catalogDish: true } } },
    });

    return event;
  }

  async editEvent(customerId: string, eventId: string, input: EditPartyEventInput) {
    const existing = await this.prisma.partyEvent.findUnique({
      where: { id: eventId },
      include: { bids: { where: { status: BidStatus.ACTIVE }, include: { vendor: true } } },
    });
    if (!existing) throw new NotFoundException('Party event not found');
    if (existing.customerId !== customerId) throw new ForbiddenException('Access denied');

    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const lockDays = config?.partyLockDays ?? 7;
    const defaultHours = config?.partyBiddingWindowHours ?? 48;
    const shortHours = config?.partyShortBiddingHours ?? 24;
    const now = new Date();

    if (existing.isLocked || isPartyLockedAt(existing.eventAt, now, lockDays)) {
      throw new ForbiddenException('Party order is locked within 7 days of the event');
    }

    const newEventAt = new Date(input.eventAt);
    const zone = await this.serviceZoneService.findActiveZoneOrThrow(
      input.deliveryLat,
      input.deliveryLng,
    );

    const { opensAt, closesAt, isLockedImmediately } = computePartyBiddingWindow(
      newEventAt,
      now,
      lockDays,
      defaultHours,
      shortHours,
    );
    const recommendedMode = suggestPartyTransportMode(input.guestCount) as TransportMode;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.partyBid.updateMany({
        where: { partyEventId: eventId, status: BidStatus.ACTIVE },
        data: { status: BidStatus.CLEARED },
      });

      await tx.partyItem.deleteMany({ where: { partyEventId: eventId } });

      return tx.partyEvent.update({
        where: { id: eventId },
        data: {
          eventName: input.eventName,
          eventAt: newEventAt,
          guestCount: input.guestCount,
          serviceZoneId: zone.id,
          deliveryLat: input.deliveryLat,
          deliveryLng: input.deliveryLng,
          isLocked: isLockedImmediately,
          lockedAt: isLockedImmediately ? now : null,
          recommendedMode,
          assignedMode: recommendedMode,
          biddingStatus: PartyAuctionStatus.OPEN,
          biddingOpensAt: opensAt,
          biddingClosesAt: closesAt,
          items: {
            create: input.items.map((it) => ({
              sectionType: it.sectionType as MenuSectionType,
              catalogDishId: it.catalogDishId,
            })),
          },
        },
        include: { items: { include: { catalogDish: true } } },
      });
    });

    // Notify vendors whose bids were cleared
    const notifiedEmails = new Set<string>();
    for (const bid of existing.bids) {
      if (!notifiedEmails.has(bid.vendor.contactEmail)) {
        notifiedEmails.add(bid.vendor.contactEmail);
        await this.emailService.sendEmail({
          to: bid.vendor.contactEmail,
          subject: `Kobji Dubiye — Party Event Updated (${input.eventName})`,
          text: `The customer edited Party order ${input.eventName}. Existing bids were cleared and bidding has restarted.`,
        });
      }
    }

    return updated;
  }

  async listMyEvents(customerId: string) {
    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const lockDays = config?.partyLockDays ?? 7;

    const events = await this.prisma.partyEvent.findMany({
      where: { customerId },
      include: {
        items: { include: { catalogDish: true } },
        bids: {
          where: { status: { in: [BidStatus.ACTIVE, BidStatus.WON] } },
          orderBy: { perGuestVendorPaise: 'asc' },
        },
        payments: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    return events.map((ev) => {
      const lowestBid = ev.bids[0];
      const locked = ev.isLocked || isPartyLockedAt(ev.eventAt, now, lockDays);
      return {
        id: ev.id,
        eventName: ev.eventName,
        eventAt: ev.eventAt,
        guestCount: ev.guestCount,
        isLocked: locked,
        biddingStatus: ev.biddingStatus,
        biddingClosesAt: ev.biddingClosesAt,
        deliveryFeePaise: ev.deliveryFeePaise,
        lowestCustomerPerGuestPaise: lowestBid
          ? applyPlatformMarginPaise(lowestBid.perGuestVendorPaise, marginPercent)
          : null,
        items: ev.items,
        payments: ev.payments,
      };
    });
  }

  async listOpenAuctionsForVendor(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor || vendor.approvalStatus !== AccountStatus.APPROVED) {
      throw new ForbiddenException('Only approved vendors can view Party auctions');
    }

    const vendorDishIds = await this.getVendorDishIds(vendor.id);
    const events = await this.prisma.partyEvent.findMany({
      where: {
        serviceZoneId: vendor.serviceZoneId,
        biddingStatus: PartyAuctionStatus.OPEN,
        biddingClosesAt: { gt: new Date() },
      },
      include: {
        deliveryAddress: { select: { city: true, postalCode: true } },
        items: { include: { catalogDish: true } },
        bids: {
          where: { status: BidStatus.ACTIVE },
          orderBy: [{ perGuestVendorPaise: 'asc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: { biddingClosesAt: 'asc' },
    });

    return events
      .filter((ev) => ev.items.every((it) => vendorDishIds.has(it.catalogDishId)))
      .map((ev) => ({
        id: ev.id,
        eventName: ev.eventName,
        eventAt: ev.eventAt,
        area: `${ev.deliveryAddress.city} ${ev.deliveryAddress.postalCode}`,
        guestCount: ev.guestCount,
        biddingClosesAt: ev.biddingClosesAt,
        minPerGuestPaise: ev.minPerGuestPaise,
        maxPerGuestPaise: ev.maxPerGuestPaise,
        items: ev.items.map((it) => ({
          sectionType: it.sectionType,
          dishName: it.catalogDish.name,
        })),
        currentLowestBidPaise: ev.bids[0]?.perGuestVendorPaise ?? null,
        myActiveBidPaise:
          ev.bids.find((b) => b.vendorId === vendor.id)?.perGuestVendorPaise ?? null,
      }));
  }

  async placeBid(userId: string, eventId: string, input: PlacePartyBidInput) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor || vendor.approvalStatus !== AccountStatus.APPROVED) {
      throw new ForbiddenException('Only approved vendors can place bids');
    }

    const event = await this.prisma.partyEvent.findUnique({
      where: { id: eventId },
      include: { items: true },
    });
    if (!event) throw new NotFoundException('Party event not found');
    if (event.serviceZoneId !== vendor.serviceZoneId) {
      throw new ForbiddenException('Party event is outside your service zone');
    }
    if (
      event.biddingStatus !== PartyAuctionStatus.OPEN ||
      event.biddingClosesAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException('Bidding window is closed');
    }

    const vendorDishIds = await this.getVendorDishIds(vendor.id);
    if (!event.items.every((it) => vendorDishIds.has(it.catalogDishId))) {
      throw new ForbiddenException('Vendor must offer all requested menu items to bid');
    }

    if (event.minPerGuestPaise !== null && input.perGuestVendorPaise < event.minPerGuestPaise) {
      throw new BadRequestException(`Bid cannot be below minimum ₹${event.minPerGuestPaise / 100}`);
    }
    if (event.maxPerGuestPaise !== null && input.perGuestVendorPaise > event.maxPerGuestPaise) {
      throw new BadRequestException(`Bid cannot exceed maximum ₹${event.maxPerGuestPaise / 100}`);
    }

    const existingBid = await this.prisma.partyBid.findFirst({
      where: { partyEventId: eventId, vendorId: vendor.id, status: BidStatus.ACTIVE },
    });

    if (existingBid) {
      if (input.perGuestVendorPaise >= existingBid.perGuestVendorPaise) {
        throw new BadRequestException('You can only lower your existing bid in a reverse auction');
      }
      return this.prisma.partyBid.update({
        where: { id: existingBid.id },
        data: { perGuestVendorPaise: input.perGuestVendorPaise },
      });
    }

    return this.prisma.partyBid.create({
      data: {
        partyEventId: eventId,
        vendorId: vendor.id,
        perGuestVendorPaise: input.perGuestVendorPaise,
        status: BidStatus.ACTIVE,
      },
    });
  }

  private async awardBidToEvent(
    event: {
      id: string;
      eventName: string;
      eventAt: Date;
      guestCount: number;
      customerId: string;
      serviceZoneId: string;
      deliveryAddressId: string;
      deliveryLat: number;
      deliveryLng: number;
      assignedMode: TransportMode | null;
      recommendedMode: TransportMode;
      customer: { email: string };
    },
    winningBid: {
      id: string;
      vendorId: string;
      perGuestVendorPaise: number;
      vendor: { pickupAddress: { latitude: number; longitude: number } };
    },
    actorId: string,
  ) {
    const config = await this.prisma.systemConfig.findUnique({ where: { id: 'default' } });
    const marginPercent = config?.platformMarginPercent ?? 10;
    const paymentHours = config?.partyPaymentWindowHours ?? 24;
    const payeeUpiId = config?.businessUpiId ?? 'kobjidubiye@upi';

    const mode = event.assignedMode ?? event.recommendedMode;
    const distanceKm = Math.max(
      1,
      Number(
        (
          haversineDistanceMeters(
            winningBid.vendor.pickupAddress.latitude,
            winningBid.vendor.pickupAddress.longitude,
            event.deliveryLat,
            event.deliveryLng,
          ) / 1000
        ).toFixed(2),
      ),
    );

    const rule = await this.prisma.deliveryFeeRule.findFirst({
      where: {
        serviceZoneId: event.serviceZoneId,
        orderType: OrderType.PARTY,
        pricingType: DeliveryPricingType.DISTANCE_MODE,
        transportMode: mode,
        isActive: true,
      },
    });

    const baseFeePaise = rule?.baseFeePaise ?? 30000;
    const perKmFeePaise = rule?.perKmFeePaise ?? 2500;
    const deliveryFeePaise = baseFeePaise + Math.round(distanceKm * perKmFeePaise);

    const vendorSubtotalPaise = winningBid.perGuestVendorPaise * event.guestCount;
    const customerPerGuestPaise = applyPlatformMarginPaise(
      winningBid.perGuestVendorPaise,
      marginPercent,
    );
    const customerSubtotalPaise = customerPerGuestPaise * event.guestCount;
    const customerTotalPaise = customerSubtotalPaise + deliveryFeePaise;
    const paymentDueAt = new Date(Date.now() + paymentHours * 3600 * 1000);
    const orderNumber = `KD-PTY-${event.id.slice(0, 6).toUpperCase()}`;

    const order = await this.prisma.$transaction(async (tx) => {
      await tx.partyBid.update({
        where: { id: winningBid.id },
        data: { status: BidStatus.WON },
      });
      await tx.partyBid.updateMany({
        where: { partyEventId: event.id, id: { not: winningBid.id }, status: BidStatus.ACTIVE },
        data: { status: BidStatus.LOST },
      });

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          orderType: OrderType.PARTY,
          customerId: event.customerId,
          vendorId: winningBid.vendorId,
          serviceZoneId: event.serviceZoneId,
          deliveryAddressId: event.deliveryAddressId,
          status: OrderStatus.AWAITING_PAYMENT,
          vendorSubtotalPaise,
          platformMarginPercent: marginPercent,
          customerSubtotalPaise,
          deliveryFeePaise,
          customerTotalPaise,
          scheduledFor: event.eventAt,
          items: {
            create: [
              {
                name: `${event.eventName} (${event.guestCount} guests)`,
                quantity: event.guestCount,
                vendorUnitPricePaise: winningBid.perGuestVendorPaise,
                customerUnitPricePaise: customerPerGuestPaise,
              },
            ],
          },
        },
      });

      await tx.partyEvent.update({
        where: { id: event.id },
        data: {
          biddingStatus: PartyAuctionStatus.AWARDED,
          winningBidId: winningBid.id,
          distanceKm,
          deliveryFeePaise,
          paymentDueAt,
          generatedOrderId: createdOrder.id,
        },
      });

      return createdOrder;
    });

    const payment = await this.paymentsService.createOrderPayment({
      orderId: order.id,
      partyEventId: event.id,
      orderNumber,
      customerId: event.customerId,
      customerEmail: event.customer.email,
      amountPaise: customerTotalPaise,
      payeeUpiId,
      expiresInHours: paymentHours,
    });

    await this.auditService.log({
      actorId,
      action: 'PARTY_AUCTION_AWARDED',
      entityType: 'PartyEvent',
      entityId: event.id,
      afterState: { winningBidId: winningBid.id, orderId: order.id, customerTotalPaise },
    });

    return { status: PartyAuctionStatus.AWARDED, order, payment };
  }

  async closeAndAwardAuction(eventId: string, adminId: string) {
    const event = await this.prisma.partyEvent.findUnique({
      where: { id: eventId },
      include: {
        customer: true,
        bids: {
          where: { status: BidStatus.ACTIVE },
          include: { vendor: { include: { pickupAddress: true } } },
          orderBy: [{ perGuestVendorPaise: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!event) throw new NotFoundException('Party event not found');

    if (event.bids.length === 0) {
      await this.prisma.partyEvent.update({
        where: { id: eventId },
        data: { biddingStatus: PartyAuctionStatus.NO_BIDS },
      });

      const admins = await this.prisma.user.findMany({ where: { role: UserRole.ADMIN } });
      for (const adm of admins) {
        await this.prisma.notification.create({
          data: {
            userId: adm.id,
            channel: NotificationChannel.IN_APP,
            title: `No bids for Party event: ${event.eventName}`,
            body: `Party event ${event.eventName} closed with 0 vendor bids.`,
          },
        });
      }

      await this.auditService.log({
        actorId: adminId,
        action: 'PARTY_AUCTION_NO_BIDS',
        entityType: 'PartyEvent',
        entityId: eventId,
      });

      return { status: PartyAuctionStatus.NO_BIDS };
    }

    const winner = event.bids[0]!;
    return this.awardBidToEvent(event, winner, adminId);
  }

  async awardNextLowestBidder(eventId: string, adminId: string) {
    const event = await this.prisma.partyEvent.findUnique({
      where: { id: eventId },
      include: {
        customer: true,
        bids: {
          where: { status: BidStatus.LOST },
          include: { vendor: { include: { pickupAddress: true } } },
          orderBy: [{ perGuestVendorPaise: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });
    if (!event) throw new NotFoundException('Party event not found');
    const nextWinner = event.bids[0];
    if (!nextWinner) {
      throw new BadRequestException('No next-lowest bidder available');
    }
    return this.awardBidToEvent(event, nextWinner, adminId);
  }

  async adminUpdateBounds(eventId: string, adminId: string, input: AdminPartyBoundsInput) {
    const updated = await this.prisma.partyEvent.update({
      where: { id: eventId },
      data: {
        ...(input.minPerGuestPaise !== undefined
          ? { minPerGuestPaise: input.minPerGuestPaise }
          : {}),
        ...(input.maxPerGuestPaise !== undefined
          ? { maxPerGuestPaise: input.maxPerGuestPaise }
          : {}),
        ...(input.assignedMode !== undefined
          ? { assignedMode: input.assignedMode as TransportMode }
          : {}),
      },
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'PARTY_ADMIN_BOUNDS_UPDATED',
      entityType: 'PartyEvent',
      entityId: eventId,
      afterState: input,
    });
    return updated;
  }

  async adminCancelEvent(eventId: string, adminId: string) {
    const updated = await this.prisma.partyEvent.update({
      where: { id: eventId },
      data: { biddingStatus: PartyAuctionStatus.CANCELLED },
    });
    await this.auditService.log({
      actorId: adminId,
      action: 'PARTY_EVENT_CANCELLED',
      entityType: 'PartyEvent',
      entityId: eventId,
    });
    return updated;
  }

  adminListEvents() {
    return this.prisma.partyEvent.findMany({
      include: {
        customer: { select: { id: true, fullName: true, email: true } },
        items: { include: { catalogDish: true } },
        bids: {
          include: { vendor: { select: { id: true, businessName: true } } },
          orderBy: [{ perGuestVendorPaise: 'asc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
