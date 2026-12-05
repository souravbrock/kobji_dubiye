import { Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, AgentEmploymentType, DocumentStatus } from '@prisma/client';
import { AgentDecisionInput } from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class AdminAgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
    private readonly storageService: StorageService,
  ) {}

  async listAgents(status?: string) {
    const where = status && status !== 'ALL' ? { approvalStatus: status as AccountStatus } : {};

    const agents = await this.prisma.deliveryAgent.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
        serviceZone: true,
        documents: true,
        vehicles: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = Date.now();
    return agents.map((a) => {
      const licenceExpiringSoon =
        a.drivingLicenceExpiresAt !== null &&
        a.drivingLicenceExpiresAt.getTime() - now <= THIRTY_DAYS_MS;
      const insuranceExpiringSoon = a.vehicles.some(
        (v) =>
          v.insuranceExpiresAt !== null && v.insuranceExpiresAt.getTime() - now <= THIRTY_DAYS_MS,
      );
      return {
        ...a,
        licenceExpiringSoon,
        insuranceExpiringSoon,
      };
    });
  }

  async getSignedDocuments(agentId: string) {
    const agent = await this.prisma.deliveryAgent.findUnique({
      where: { id: agentId },
      include: { documents: true },
    });
    if (!agent) throw new NotFoundException('Delivery agent not found');

    return agent.documents.map((doc) => ({
      id: doc.id,
      docType: doc.docType,
      status: doc.status,
      expiresAt: doc.expiresAt,
      signedUrl: this.storageService.createSignedReadUrl(doc.fileUrl, 300),
    }));
  }

  async decideAgent(agentId: string, adminId: string, input: AgentDecisionInput) {
    const agent = await this.prisma.deliveryAgent.findUnique({
      where: { id: agentId },
      include: { user: true },
    });
    if (!agent) throw new NotFoundException('Delivery agent not found');

    const beforeState = {
      approvalStatus: agent.approvalStatus,
      employmentType: agent.employmentType,
      partnerCompanyName: agent.partnerCompanyName,
      isOnline: agent.isOnline,
    };

    const nextMap: Record<AgentDecisionInput['decision'], AccountStatus> = {
      APPROVE: AccountStatus.APPROVED,
      RESUME: AccountStatus.APPROVED,
      REJECT: AccountStatus.REJECTED,
      SUSPEND: AccountStatus.SUSPENDED,
    };
    const nextStatus = nextMap[input.decision];
    const reason =
      input.decision === 'REJECT' || input.decision === 'SUSPEND' ? (input.reason ?? null) : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const a = await tx.deliveryAgent.update({
        where: { id: agentId },
        data: {
          approvalStatus: nextStatus,
          rejectionReason: reason,
          ...(input.employmentType
            ? { employmentType: input.employmentType as AgentEmploymentType }
            : {}),
          ...(input.partnerCompanyName !== undefined
            ? { partnerCompanyName: input.partnerCompanyName || null }
            : {}),
          ...(nextStatus !== AccountStatus.APPROVED ? { isOnline: false } : {}),
        },
      });

      await tx.user.update({
        where: { id: agent.userId },
        data: { status: nextStatus, statusReason: reason },
      });

      if (input.decision === 'APPROVE') {
        await tx.agentDocument.updateMany({
          where: { agentId, status: DocumentStatus.PENDING },
          data: { status: DocumentStatus.APPROVED },
        });
      }

      return a;
    });

    await this.auditService.log({
      actorId: adminId,
      action: `AGENT_${input.decision}`,
      entityType: 'DeliveryAgent',
      entityId: agentId,
      beforeState,
      afterState: {
        approvalStatus: nextStatus,
        employmentType: updated.employmentType,
        isOnline: updated.isOnline,
        reason,
      },
    });

    await this.emailService.sendEmail({
      to: agent.email,
      subject: `Kobji Dubiye — Delivery Agent account ${nextStatus}`,
      text: `Hello ${agent.govtIdName}, your delivery agent account status is now ${nextStatus}.${
        reason ? ` Reason: ${reason}` : ''
      }`,
    });

    return updated;
  }

  async sendExpiryReminder(agentId: string, adminId: string) {
    const agent = await this.prisma.deliveryAgent.findUnique({ where: { id: agentId } });
    if (!agent) throw new NotFoundException('Delivery agent not found');

    await this.emailService.sendEmail({
      to: agent.email,
      subject: 'Kobji Dubiye — Document Expiry Reminder',
      text: `Hello ${agent.govtIdName}, please renew and submit updated driving licence / vehicle insurance documents before expiry.`,
    });

    await this.auditService.log({
      actorId: adminId,
      action: 'AGENT_EXPIRY_REMINDER_SENT',
      entityType: 'DeliveryAgent',
      entityId: agentId,
    });

    return { sent: true };
  }
}
