import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AccountStatus,
  AgentEmploymentType,
  DeliveryAssignmentStatus,
  NotificationChannel,
  OrderStatus,
  PayoutStatus,
  PayoutType,
  VerificationCodeType,
} from '@prisma/client';
import { createHmac } from 'node:crypto';
import {
  AdvanceDeliveryInput,
  AssignAgentInput,
  LocationPingInput,
  RespondAssignmentInput,
  isValidDeliveryTransition,
  maskPhoneNumber,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { hashValue } from '../auth/crypto.util';
import { EmailService } from '../notifications/email.service';
import { TelephonyService } from '../notifications/telephony.service';
import { PrismaService } from '../prisma/prisma.service';

const ACTIVE_ASSIGNMENT_STATUSES: DeliveryAssignmentStatus[] = [
  DeliveryAssignmentStatus.OFFERED,
  DeliveryAssignmentStatus.ACCEPTED,
  DeliveryAssignmentStatus.REACHED_PICKUP,
  DeliveryAssignmentStatus.PICKED_UP,
  DeliveryAssignmentStatus.OUT_FOR_DELIVERY,
  DeliveryAssignmentStatus.REACHED_DESTINATION,
];

const OFFER_WINDOW_MS = 2 * 60 * 1000;
const LOCATION_RETENTION_DAYS = 30;
const DEFAULT_BASE_FEE_PAISE = 3000;
const DEFAULT_PER_KM_FEE_PAISE = 1000;

@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
    private readonly telephonyService: TelephonyService,
  ) {}

  private deriveCode(assignmentId: string, codeType: VerificationCodeType): string {
    const secret = process.env.JWT_ACCESS_SECRET ?? 'dev-code-secret';
    const digest = createHmac('sha256', secret).update(`${assignmentId}:${codeType}`).digest();
    const num = digest.readUInt32BE(0) % 10000;
    return String(num).padStart(4, '0');
  }

  async assignAgent(orderId: string, adminId: string, input: AssignAgentInput) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { vendor: true, customer: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (
      order.status !== OrderStatus.READY_FOR_PICKUP &&
      order.status !== OrderStatus.AGENT_ASSIGNED
    ) {
      throw new BadRequestException(
        `Order must be READY_FOR_PICKUP to assign an agent (current: ${order.status})`,
      );
    }

    const agent = await this.prisma.deliveryAgent.findUnique({
      where: { id: input.agentId },
      include: { user: true },
    });
    if (!agent) throw new NotFoundException('Delivery agent not found');
    if (
      agent.approvalStatus !== AccountStatus.APPROVED ||
      agent.user.status !== AccountStatus.APPROVED
    ) {
      throw new ForbiddenException('Only approved delivery agents can be assigned');
    }
    if (!agent.isOnline) {
      throw new BadRequestException('Delivery agent is currently offline');
    }

    if (!input.allowMultiple) {
      const existingActive = await this.prisma.deliveryAssignment.findFirst({
        where: {
          agentId: agent.id,
          status: { in: ACTIVE_ASSIGNMENT_STATUSES },
        },
      });
      if (existingActive) {
        throw new ConflictException(
          'Agent already has an active delivery. Pass allowMultiple=true to override.',
        );
      }
    }

    const feePaise =
      agent.employmentType === AgentEmploymentType.STAFF
        ? 0
        : DEFAULT_BASE_FEE_PAISE + Math.round(input.distanceKm * DEFAULT_PER_KM_FEE_PAISE);

    const offerExpiresAt = new Date(Date.now() + OFFER_WINDOW_MS);
    const codeExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const assignment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.deliveryAssignment.create({
        data: {
          orderId,
          agentId: agent.id,
          assignedById: adminId,
          status: DeliveryAssignmentStatus.OFFERED,
          offerExpiresAt,
          distanceKm: input.distanceKm,
          feePaise,
        },
      });

      const pickupCode = this.deriveCode(created.id, VerificationCodeType.PICKUP);
      const deliveryCode = this.deriveCode(created.id, VerificationCodeType.DELIVERY);

      await tx.deliveryVerificationCode.createMany({
        data: [
          {
            assignmentId: created.id,
            codeType: VerificationCodeType.PICKUP,
            codeHash: hashValue(pickupCode),
            expiresAt: codeExpiresAt,
          },
          {
            assignmentId: created.id,
            codeType: VerificationCodeType.DELIVERY,
            codeHash: hashValue(deliveryCode),
            expiresAt: codeExpiresAt,
          },
        ],
      });

      await tx.order.update({
        where: { id: orderId },
        data: { status: OrderStatus.AGENT_ASSIGNED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: OrderStatus.AGENT_ASSIGNED,
          changedById: adminId,
          reason: `Assigned to agent ${agent.govtIdName}`,
        },
      });

      return created;
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'DELIVERY_AGENT_ASSIGNED',
      entityType: 'DeliveryAssignment',
      entityId: assignment.id,
      afterState: { orderId, agentId: agent.id, feePaise },
    });

    await this.emailService.sendEmail({
      to: agent.email,
      subject: `Kobji Dubiye — New Delivery Offer (${order.orderNumber})`,
      text: `You have a new delivery assignment for order ${order.orderNumber}. Accept within 2 minutes.`,
    });

    return assignment;
  }

  private async getAgentForUser(userId: string) {
    const agent = await this.prisma.deliveryAgent.findUnique({ where: { userId } });
    if (!agent) throw new NotFoundException('Delivery agent profile not found');
    return agent;
  }

  async listMyAssignments(userId: string) {
    const agent = await this.getAgentForUser(userId);
    const list = await this.prisma.deliveryAssignment.findMany({
      where: {
        agentId: agent.id,
        status: { in: ACTIVE_ASSIGNMENT_STATUSES },
      },
      include: {
        order: {
          include: {
            customer: { select: { fullName: true, phone: true } },
            deliveryAddress: true,
            vendor: {
              select: {
                businessName: true,
                contactPhone: true,
                pickupAddress: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return list.map((a) => ({
      ...a,
      order: {
        id: a.order.id,
        orderNumber: a.order.orderNumber,
        status: a.order.status,
        customerFirstName: a.order.customer.fullName.split(' ')[0],
        customerMaskedPhone: maskPhoneNumber(a.order.customer.phone),
        deliveryAddress: a.order.deliveryAddress,
        vendorName: a.order.vendor?.businessName ?? 'Kitchen',
        vendorMaskedPhone: a.order.vendor ? maskPhoneNumber(a.order.vendor.contactPhone) : null,
        pickupAddress: a.order.vendor?.pickupAddress ?? null,
      },
    }));
  }

  async getMyAssignmentById(userId: string, assignmentId: string) {
    const agent = await this.getAgentForUser(userId);
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: { order: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (assignment.agentId !== agent.id) {
      throw new ForbiddenException('You can only access your own assigned deliveries');
    }
    return assignment;
  }

  async respondToAssignment(userId: string, assignmentId: string, input: RespondAssignmentInput) {
    const agent = await this.getAgentForUser(userId);
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: { order: true },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (assignment.agentId !== agent.id) {
      throw new ForbiddenException('Access denied');
    }
    if (assignment.status !== DeliveryAssignmentStatus.OFFERED) {
      throw new BadRequestException(`Assignment is already ${assignment.status}`);
    }
    if (assignment.offerExpiresAt.getTime() <= Date.now()) {
      await this.prisma.deliveryAssignment.update({
        where: { id: assignmentId },
        data: { status: DeliveryAssignmentStatus.EXPIRED },
      });
      await this.prisma.order.update({
        where: { id: assignment.orderId },
        data: { status: OrderStatus.READY_FOR_PICKUP },
      });
      throw new BadRequestException('Assignment offer expired (2-minute limit exceeded)');
    }

    if (input.decision === 'ACCEPT') {
      return this.prisma.deliveryAssignment.update({
        where: { id: assignmentId },
        data: { status: DeliveryAssignmentStatus.ACCEPTED, acceptedAt: new Date() },
      });
    }

    const rejected = await this.prisma.$transaction(async (tx) => {
      const a = await tx.deliveryAssignment.update({
        where: { id: assignmentId },
        data: {
          status: DeliveryAssignmentStatus.REJECTED,
          rejectReason: input.rejectReason ?? null,
        },
      });
      await tx.order.update({
        where: { id: assignment.orderId },
        data: { status: OrderStatus.READY_FOR_PICKUP },
      });
      return a;
    });

    await this.auditService.log({
      actorId: userId,
      action: 'DELIVERY_ASSIGNMENT_REJECTED',
      entityType: 'DeliveryAssignment',
      entityId: assignmentId,
      afterState: { rejectReason: input.rejectReason },
    });

    return rejected;
  }

  async advanceDelivery(userId: string, assignmentId: string, input: AdvanceDeliveryInput) {
    const agent = await this.getAgentForUser(userId);
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        order: { include: { customer: true, vendor: true } },
      },
    });
    if (!assignment) throw new NotFoundException('Assignment not found');
    if (assignment.agentId !== agent.id) {
      throw new ForbiddenException('You can only update your own assigned deliveries');
    }

    if (!isValidDeliveryTransition(assignment.status, input.toStatus)) {
      throw new BadRequestException(
        `Invalid delivery step from ${assignment.status} to ${input.toStatus}. Steps are forward-only.`,
      );
    }

    // Verify single-use codes on PICKED_UP and DELIVERED
    if (input.toStatus === 'PICKED_UP' || input.toStatus === 'DELIVERED') {
      const codeType =
        input.toStatus === 'PICKED_UP'
          ? VerificationCodeType.PICKUP
          : VerificationCodeType.DELIVERY;
      const codeRecord = await this.prisma.deliveryVerificationCode.findUnique({
        where: { assignmentId_codeType: { assignmentId, codeType } },
      });
      if (
        !codeRecord ||
        codeRecord.usedAt !== null ||
        codeRecord.expiresAt.getTime() <= Date.now() ||
        hashValue(input.verificationCode ?? '') !== codeRecord.codeHash
      ) {
        throw new BadRequestException(`Invalid, used, or expired ${codeType.toLowerCase()} code`);
      }

      await this.prisma.deliveryVerificationCode.update({
        where: { id: codeRecord.id },
        data: { usedAt: new Date() },
      });
    }

    const orderStatusMap: Record<string, OrderStatus | undefined> = {
      PICKED_UP: OrderStatus.PICKED_UP,
      OUT_FOR_DELIVERY: OrderStatus.OUT_FOR_DELIVERY,
      DELIVERED: OrderStatus.DELIVERED,
      UNABLE_TO_DELIVER: OrderStatus.UNABLE_TO_SERVE,
    };
    const nextOrderStatus = orderStatusMap[input.toStatus];

    const updated = await this.prisma.$transaction(async (tx) => {
      const a = await tx.deliveryAssignment.update({
        where: { id: assignmentId },
        data: {
          status: input.toStatus as DeliveryAssignmentStatus,
          ...(input.toStatus === 'PICKED_UP' ? { pickedUpAt: new Date() } : {}),
          ...(input.toStatus === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
          ...(input.packedOrderPhotoUrl ? { packedOrderPhotoUrl: input.packedOrderPhotoUrl } : {}),
          ...(input.unableReason ? { unableReason: input.unableReason } : {}),
          ...(input.unableNote ? { unableNote: input.unableNote } : {}),
          ...(input.unablePhotoUrl ? { unablePhotoUrl: input.unablePhotoUrl } : {}),
        },
      });

      if (nextOrderStatus) {
        await tx.order.update({
          where: { id: assignment.orderId },
          data: { status: nextOrderStatus },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: assignment.orderId,
            fromStatus: assignment.order.status,
            toStatus: nextOrderStatus,
            changedById: userId,
            reason: input.unableNote ?? null,
          },
        });
        await tx.notification.create({
          data: {
            userId: assignment.order.customerId,
            channel: NotificationChannel.IN_APP,
            title: `Order ${assignment.order.orderNumber} ${nextOrderStatus.replace(/_/g, ' ')}`,
            body: `Your delivery is now ${nextOrderStatus.replace(/_/g, ' ')}.`,
          },
        });
      }

      if (input.toStatus === 'DELIVERED') {
        const baseFeePaise =
          agent.employmentType === AgentEmploymentType.STAFF ? 0 : DEFAULT_BASE_FEE_PAISE;
        const distanceFeePaise =
          agent.employmentType === AgentEmploymentType.STAFF
            ? 0
            : Math.max(0, assignment.feePaise - baseFeePaise);

        await tx.agentEarning.create({
          data: {
            agentId: agent.id,
            assignmentId,
            baseFeePaise,
            distanceFeePaise,
            totalPaise: assignment.feePaise,
            payoutStatus: PayoutStatus.PENDING,
          },
        });
      }

      return a;
    });

    if (nextOrderStatus) {
      await this.emailService.sendEmail({
        to: assignment.order.customer.email,
        subject: `Kobji Dubiye — Order ${assignment.order.orderNumber} ${nextOrderStatus.replace(/_/g, ' ')}`,
        text: `Your order ${assignment.order.orderNumber} is now ${nextOrderStatus.replace(/_/g, ' ')}.`,
      });
    }

    return updated;
  }

  async getVendorPickupCode(userId: string, orderId: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor) throw new NotFoundException('Vendor not found');
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      include: { order: true, agent: true },
    });
    if (!assignment || assignment.order.vendorId !== vendor.id) {
      throw new NotFoundException('No delivery assignment for this order');
    }
    return {
      agentName: assignment.agent.govtIdName,
      agentMaskedPhone: maskPhoneNumber(assignment.agent.phone),
      pickupCode: this.deriveCode(assignment.id, VerificationCodeType.PICKUP),
    };
  }

  async getCustomerDeliveryCode(customerId: string, orderId: string) {
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { orderId },
      include: { order: true, agent: true },
    });
    if (!assignment || assignment.order.customerId !== customerId) {
      throw new NotFoundException('No delivery assignment for this order');
    }
    return {
      agentName: assignment.agent.govtIdName,
      agentMaskedPhone: maskPhoneNumber(assignment.agent.phone),
      deliveryCode: this.deriveCode(assignment.id, VerificationCodeType.DELIVERY),
    };
  }

  async grantLocationConsent(userId: string) {
    const agent = await this.getAgentForUser(userId);
    return this.prisma.deliveryAgent.update({
      where: { id: agent.id },
      data: { locationConsentGranted: true, locationConsentAt: new Date() },
    });
  }

  async recordLocationPing(userId: string, input: LocationPingInput) {
    const agent = await this.getAgentForUser(userId);
    if (!agent.locationConsentGranted) {
      throw new ForbiddenException('Location consent must be granted before sending pings');
    }
    if (!agent.isOnline && !input.assignmentId) {
      throw new ForbiddenException(
        'Location is collected only while Online or on an active delivery',
      );
    }

    const retainUntil = new Date(Date.now() + LOCATION_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    return this.prisma.agentLocationPing.create({
      data: {
        agentId: agent.id,
        assignmentId: input.assignmentId ?? null,
        latitude: input.latitude,
        longitude: input.longitude,
        accuracyMeters: input.accuracyMeters ?? null,
        retainUntil,
      },
    });
  }

  purgeExpiredLocationPings() {
    return this.prisma.agentLocationPing.deleteMany({
      where: { retainUntil: { lt: new Date() } },
    });
  }

  async getHistory(userId: string) {
    const agent = await this.getAgentForUser(userId);
    return this.prisma.deliveryAssignment.findMany({
      where: {
        agentId: agent.id,
        status: {
          in: [DeliveryAssignmentStatus.DELIVERED, DeliveryAssignmentStatus.UNABLE_TO_DELIVER],
        },
      },
      include: {
        order: { select: { orderNumber: true, createdAt: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getEarnings(userId: string) {
    const agent = await this.getAgentForUser(userId);
    const earnings = await this.prisma.agentEarning.findMany({
      where: { agentId: agent.id },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setUTCHours(0, 0, 0, 0);
    const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const dailyTotalPaise = earnings
      .filter((e) => e.createdAt.getTime() >= startOfToday.getTime())
      .reduce((s, e) => s + e.totalPaise, 0);
    const weeklyTotalPaise = earnings
      .filter((e) => e.createdAt.getTime() >= startOfWeek.getTime())
      .reduce((s, e) => s + e.totalPaise, 0);

    return {
      employmentType: agent.employmentType,
      note: 'Delivery agents never collect money from customers.',
      dailyTotalPaise,
      weeklyTotalPaise,
      earnings,
    };
  }

  async initiateCall(userId: string, assignmentId: string, target: 'VENDOR' | 'CUSTOMER') {
    const agent = await this.getAgentForUser(userId);
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: { order: { include: { vendor: true, customer: true } } },
    });
    if (!assignment || assignment.agentId !== agent.id) {
      throw new ForbiddenException('Access denied');
    }
    const targetPhone =
      target === 'VENDOR'
        ? (assignment.order.vendor?.contactPhone ?? '')
        : assignment.order.customer.phone;
    return this.telephonyService.initiateMaskedCall(agent.phone, targetPhone);
  }

  async adminMarkEarningPaid(earningId: string, adminId: string) {
    const earning = await this.prisma.agentEarning.findUnique({
      where: { id: earningId },
      include: { agent: true },
    });
    if (!earning) throw new NotFoundException('Earning record not found');

    return this.prisma.$transaction(async (tx) => {
      const payout = await tx.paymentRecord.create({
        data: {
          payoutType: PayoutType.AGENT_PAYOUT,
          recipientUserId: earning.agent.userId,
          amountPaise: earning.totalPaise,
          notes: `Delivery payout for earning ${earningId}`,
          recordedById: adminId,
        },
      });
      return tx.agentEarning.update({
        where: { id: earningId },
        data: {
          payoutStatus: PayoutStatus.PAID,
          paidAt: new Date(),
          paymentRecordId: payout.id,
        },
      });
    });
  }

  async adminGetOnlineAgentsMap() {
    const agents = await this.prisma.deliveryAgent.findMany({
      where: { approvalStatus: AccountStatus.APPROVED, isOnline: true },
      include: {
        locationPings: { orderBy: { recordedAt: 'desc' }, take: 1 },
      },
    });
    return agents.map((a) => ({
      id: a.id,
      name: a.govtIdName,
      employmentType: a.employmentType,
      latestLocation: a.locationPings[0] ?? null,
    }));
  }
}
