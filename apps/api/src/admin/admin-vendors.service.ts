import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, ApprovalStatus, DocumentStatus } from '@prisma/client';
import { ChangeRequestDecisionInput, VendorDecisionInput } from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { PaginationQueryDto, paginate } from '../common/dto/pagination-query.dto';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

const ALLOWED_VENDOR_CHANGE_FIELDS = new Set([
  'businessName',
  'contactPhone',
  'contactEmail',
  'operatingHours',
  'serviceRadiusMeters',
  'bankAccountNumber',
  'bankIfsc',
  'bankAccountName',
  'authorizedPersonName',
  'authorizedPersonPhone',
  'authorizedPersonEmail',
]);

@Injectable()
export class AdminVendorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
  ) {}

  async listVendors(status: string | undefined, query: PaginationQueryDto) {
    const where = status && status !== 'ALL' ? { approvalStatus: status as AccountStatus } : {};

    const [items, total] = await Promise.all([
      this.prisma.vendor.findMany({
        where,
        include: {
          user: {
            select: { id: true, fullName: true, email: true, phone: true, status: true },
          },
          pickupAddress: true,
          serviceZone: true,
          documents: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.vendor.count({ where }),
    ]);

    return paginate(items, total, query);
  }

  async getVendorById(vendorId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, phone: true, status: true },
        },
        pickupAddress: true,
        serviceZone: true,
        documents: true,
      },
    });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }
    return vendor;
  }

  async decideVendor(vendorId: string, adminId: string, input: VendorDecisionInput) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
      include: { user: true },
    });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    const beforeState = {
      approvalStatus: vendor.approvalStatus,
      userStatus: vendor.user.status,
      rejectionReason: vendor.rejectionReason,
    };

    const nextStatusMap: Record<VendorDecisionInput['decision'], AccountStatus> = {
      APPROVE: AccountStatus.APPROVED,
      RESUME: AccountStatus.APPROVED,
      REJECT: AccountStatus.REJECTED,
      PAUSE: AccountStatus.PAUSED,
    };

    const nextStatus = nextStatusMap[input.decision];
    const reason =
      input.decision === 'REJECT' || input.decision === 'PAUSE' ? (input.reason ?? null) : null;

    const updatedVendor = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.vendor.update({
        where: { id: vendorId },
        data: {
          approvalStatus: nextStatus,
          rejectionReason: reason,
        },
      });

      await tx.user.update({
        where: { id: vendor.userId },
        data: {
          status: nextStatus,
          statusReason: reason,
        },
      });

      if (input.decision === 'APPROVE') {
        await tx.vendorDocument.updateMany({
          where: { vendorId, status: DocumentStatus.PENDING },
          data: { status: DocumentStatus.APPROVED },
        });
      } else if (input.decision === 'REJECT') {
        await tx.vendorDocument.updateMany({
          where: { vendorId, status: DocumentStatus.PENDING },
          data: { status: DocumentStatus.REJECTED, rejectionReason: reason },
        });
      }

      return updated;
    });

    await this.auditService.log({
      actorId: adminId,
      action: `VENDOR_${input.decision}`,
      entityType: 'Vendor',
      entityId: vendorId,
      beforeState,
      afterState: {
        approvalStatus: nextStatus,
        userStatus: nextStatus,
        rejectionReason: reason,
      },
    });

    const recipients = Array.from(new Set([vendor.user.email, vendor.contactEmail]));
    for (const to of recipients) {
      await this.emailService.sendEmail({
        to,
        subject: `Kobji Dubiye — Vendor account ${nextStatus}`,
        text: `Hello ${vendor.businessName}, your vendor account status is now ${nextStatus}.${
          reason ? ` Reason: ${reason}` : ''
        }`,
      });
    }

    return updatedVendor;
  }

  async listChangeRequests(status?: string) {
    return this.prisma.changeRequest.findMany({
      where: {
        targetType: 'VENDOR_PROFILE',
        ...(status && status !== 'ALL' ? { status: status as ApprovalStatus } : {}),
      },
      include: {
        requester: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async decideChangeRequest(
    changeRequestId: string,
    adminId: string,
    input: ChangeRequestDecisionInput,
  ) {
    const cr = await this.prisma.changeRequest.findUnique({ where: { id: changeRequestId } });
    if (!cr) {
      throw new NotFoundException('Change request not found');
    }
    if (cr.status !== ApprovalStatus.PENDING) {
      throw new BadRequestException('Change request has already been reviewed');
    }

    const vendor = await this.prisma.vendor.findUnique({
      where: { id: cr.targetId },
      include: { user: true },
    });
    if (!vendor) {
      throw new NotFoundException('Target vendor not found');
    }

    const nextStatus =
      input.decision === 'APPROVE' ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;

    if (input.decision === 'APPROVE') {
      const requested = cr.requestedChanges as Record<string, unknown>;
      const safePatch: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(requested)) {
        if (ALLOWED_VENDOR_CHANGE_FIELDS.has(key)) {
          safePatch[key] = value;
        }
      }

      if (Object.keys(safePatch).length > 0) {
        await this.prisma.vendor.update({
          where: { id: vendor.id },
          data: safePatch,
        });
      }
    }

    const updatedCr = await this.prisma.changeRequest.update({
      where: { id: changeRequestId },
      data: {
        status: nextStatus,
        reviewedById: adminId,
        reviewNote: input.reviewNote ?? null,
        reviewedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: adminId,
      action: `VENDOR_CHANGE_REQUEST_${input.decision}`,
      entityType: 'ChangeRequest',
      entityId: changeRequestId,
      beforeState: { status: cr.status },
      afterState: { status: nextStatus, reviewNote: input.reviewNote ?? null },
    });

    await this.emailService.sendEmail({
      to: vendor.contactEmail,
      subject: `Kobji Dubiye — Profile change request ${nextStatus}`,
      text: `Your vendor profile change request for ${vendor.businessName} was ${nextStatus}.${
        input.reviewNote ? ` Note: ${input.reviewNote}` : ''
      }`,
    });

    return updatedCr;
  }
}
