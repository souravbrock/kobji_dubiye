import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, PaymentStatus, PayoutType, SubscriptionStatus } from '@prisma/client';
import { AdminPaymentDecisionInput, MarkPaymentPaidInput } from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { ManualUpiQrPaymentProvider } from './payment-provider.interface';

@Injectable()
export class PaymentsService {
  readonly provider = new ManualUpiQrPaymentProvider();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
  ) {}

  async createOrderPayment(params: {
    orderId?: string;
    dailySubscriptionId?: string;
    partyEventId?: string;
    orderNumber: string;
    customerId: string;
    customerEmail: string;
    amountPaise: number;
    payeeUpiId: string;
    expiresInHours?: number;
  }) {
    const generated = await this.provider.createPaymentIntent({
      payeeUpiId: params.payeeUpiId,
      amountPaise: params.amountPaise,
      referenceNote: params.orderNumber,
    });

    const expiresAt = params.expiresInHours
      ? new Date(Date.now() + params.expiresInHours * 3600 * 1000)
      : null;

    const payment = await this.prisma.payment.create({
      data: {
        orderId: params.orderId ?? null,
        dailySubscriptionId: params.dailySubscriptionId ?? null,
        partyEventId: params.partyEventId ?? null,
        customerId: params.customerId,
        amountPaise: params.amountPaise,
        currency: 'INR',
        payeeUpiId: generated.payeeUpiId,
        upiPaymentLink: generated.upiPaymentLink,
        upiQrPayload: generated.upiQrPayload,
        status: PaymentStatus.AWAITING_PAYMENT,
        provider: generated.provider,
        expiresAt,
      },
    });

    await this.emailService.sendEmail({
      to: params.customerEmail,
      subject: `Kobji Dubiye — Complete UPI Payment for ${params.orderNumber}`,
      text: `Please pay ₹${(params.amountPaise / 100).toFixed(2)} to ${generated.payeeUpiId} (Note: ${params.orderNumber}). UPI Link: ${generated.upiPaymentLink}`,
    });

    return payment;
  }

  async markPaid(paymentId: string, customerId: string, input: MarkPaymentPaidInput) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.customerId !== customerId) throw new ForbiddenException('Access denied');
    if (
      payment.status !== PaymentStatus.AWAITING_PAYMENT &&
      payment.status !== PaymentStatus.REJECTED
    ) {
      throw new BadRequestException(`Cannot mark payment as paid from status ${payment.status}`);
    }

    return this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: PaymentStatus.MARKED_PAID,
        upiReferenceNumber: input.upiReferenceNumber,
        markedPaidAt: new Date(),
        rejectionReason: null,
      },
    });
  }

  adminListPayments(status?: string) {
    return this.prisma.payment.findMany({
      where: status && status !== 'ALL' ? { status: status as PaymentStatus } : {},
      include: {
        order: { select: { id: true, orderNumber: true, orderType: true, status: true } },
        customer: { select: { id: true, fullName: true, email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async adminDecidePayment(paymentId: string, adminId: string, input: AdminPaymentDecisionInput) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: { include: { items: true, vendor: true } },
        customer: true,
      },
    });
    if (!payment) throw new NotFoundException('Payment not found');

    const beforeStatus = payment.status;

    if (input.decision === 'VERIFY') {
      const updated = await this.prisma.$transaction(async (tx) => {
        const p = await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: PaymentStatus.VERIFIED,
            verifiedAt: new Date(),
            verifiedById: adminId,
            rejectionReason: null,
          },
        });

        if (payment.orderId && payment.order?.status === OrderStatus.AWAITING_PAYMENT) {
          await tx.order.update({
            where: { id: payment.orderId },
            data: { status: OrderStatus.RECEIVED },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: payment.orderId,
              fromStatus: OrderStatus.AWAITING_PAYMENT,
              toStatus: OrderStatus.RECEIVED,
              changedById: adminId,
              reason: 'Payment verified by admin',
            },
          });
        }
        if (payment.dailySubscriptionId) {
          await tx.dailySubscription.update({
            where: { id: payment.dailySubscriptionId },
            data: { status: SubscriptionStatus.ACTIVE },
          });
        }
        return p;
      });

      await this.auditService.log({
        actorId: adminId,
        action: 'PAYMENT_VERIFIED',
        entityType: 'Payment',
        entityId: paymentId,
        beforeState: { status: beforeStatus },
        afterState: { status: PaymentStatus.VERIFIED },
      });

      await this.emailService.sendEmail({
        to: payment.customer.email,
        subject: `Kobji Dubiye — Payment Verified`,
        text: `Your payment of ₹${(payment.amountPaise / 100).toFixed(2)} has been verified. Your order is now sent to the kitchen.`,
      });

      if (payment.order?.vendor?.contactEmail) {
        await this.emailService.sendEmail({
          to: payment.order.vendor.contactEmail,
          subject: `Kobji Dubiye — New Order ${payment.order.orderNumber}`,
          text: `A new verified order (${payment.order.orderNumber}) is ready in your Orders tab.`,
        });
      }

      return updated;
    }

    if (input.decision === 'REJECT') {
      const updated = await this.prisma.$transaction(async (tx) => {
        const p = await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: PaymentStatus.REJECTED,
            rejectionReason: input.reason ?? 'Payment verification failed',
          },
        });

        if (payment.orderId && payment.order) {
          await tx.order.update({
            where: { id: payment.orderId },
            data: { status: OrderStatus.CANCELLED },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: payment.orderId,
              fromStatus: payment.order.status,
              toStatus: OrderStatus.CANCELLED,
              changedById: adminId,
              reason: input.reason ?? 'Payment rejected',
            },
          });

          const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
          for (const item of payment.order.items) {
            if (item.thaliId && payment.order.vendorId) {
              await tx.dailyAvailability.updateMany({
                where: {
                  vendorId: payment.order.vendorId,
                  thaliId: item.thaliId,
                  date: today,
                },
                data: { availableQty: { increment: item.quantity } },
              });
            }
          }
        }
        return p;
      });

      await this.auditService.log({
        actorId: adminId,
        action: 'PAYMENT_REJECTED',
        entityType: 'Payment',
        entityId: paymentId,
        beforeState: { status: beforeStatus },
        afterState: { status: PaymentStatus.REJECTED, reason: input.reason },
      });

      await this.emailService.sendEmail({
        to: payment.customer.email,
        subject: `Kobji Dubiye — Payment Rejected`,
        text: `Your payment could not be verified. Reason: ${input.reason ?? 'Not found in bank statement'}`,
      });

      return updated;
    }

    // REFUND
    const refunded = await this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.update({
        where: { id: paymentId },
        data: { status: PaymentStatus.REFUNDED },
      });
      await tx.paymentRecord.create({
        data: {
          paymentId,
          payoutType: PayoutType.CUSTOMER_REFUND,
          recipientUserId: payment.customerId,
          amountPaise: payment.amountPaise,
          notes: input.reason ?? 'Refund recorded by admin',
          recordedById: adminId,
        },
      });
      return p;
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'PAYMENT_REFUNDED',
      entityType: 'Payment',
      entityId: paymentId,
      beforeState: { status: beforeStatus },
      afterState: { status: PaymentStatus.REFUNDED },
    });

    return refunded;
  }
}
