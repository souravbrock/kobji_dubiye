import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus, ApprovalStatus, DocumentStatus, TransportMode } from '@prisma/client';
import {
  AgentChangeRequestInput,
  AgentOnboardingInput,
  AgentOnlineToggleInput,
} from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService } from '../service-zones/service-zone.service';

@Injectable()
export class DeliveryAgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceZoneService: ServiceZoneService,
    private readonly auditService: AuditService,
  ) {}

  async getMyAgentProfile(userId: string) {
    const agent = await this.prisma.deliveryAgent.findUnique({
      where: { userId },
      include: {
        homeAddress: true,
        serviceZone: true,
        documents: true,
        vehicles: true,
      },
    });
    return { agent };
  }

  async submitOnboarding(userId: string, input: AgentOnboardingInput) {
    const existing = await this.prisma.deliveryAgent.findUnique({ where: { userId } });
    if (existing?.isLocked) {
      throw new ForbiddenException(
        'Agent profile is locked after submission. Submit a change request instead.',
      );
    }

    const zone = await this.serviceZoneService.findActiveZoneOrThrow(
      input.homeAddress.latitude,
      input.homeAddress.longitude,
    );

    const address = await this.prisma.address.create({
      data: {
        userId,
        serviceZoneId: zone.id,
        label: input.homeAddress.label || 'Home',
        line1: input.homeAddress.line1,
        line2: input.homeAddress.line2,
        landmark: input.homeAddress.landmark,
        city: input.homeAddress.city,
        postalCode: input.homeAddress.postalCode,
        latitude: input.homeAddress.latitude,
        longitude: input.homeAddress.longitude,
        isDefault: false,
      },
    });

    const licenceExp = input.drivingLicenceExpiresAt
      ? new Date(input.drivingLicenceExpiresAt)
      : null;
    const insuranceExp = input.insuranceExpiresAt ? new Date(input.insuranceExpiresAt) : null;

    const agent = await this.prisma.deliveryAgent.create({
      data: {
        userId,
        serviceZoneId: zone.id,
        govtIdName: input.govtIdName,
        phone: input.phone,
        email: input.email,
        homeAddressId: address.id,
        profilePhotoUrl: input.profilePhotoUrl,
        govtIdUrl: input.govtIdUrl,
        drivingLicenceNumber: input.drivingLicenceNumber,
        drivingLicenceUrl: input.drivingLicenceUrl,
        drivingLicenceExpiresAt: licenceExp,
        emergencyContactName: input.emergencyContactName,
        emergencyContactPhone: input.emergencyContactPhone,
        payoutAccountDetails: {
          bankAccountNumber: input.bankAccountNumber ?? null,
          bankIfsc: input.bankIfsc ?? null,
          upiId: input.upiId ?? null,
        },
        approvalStatus: AccountStatus.PENDING,
        isOnline: false,
        isLocked: true,
        documents: {
          create: [
            { docType: 'GOVT_ID', fileUrl: input.govtIdUrl, status: DocumentStatus.PENDING },
            {
              docType: 'DRIVING_LICENCE',
              fileUrl: input.drivingLicenceUrl,
              status: DocumentStatus.PENDING,
              expiresAt: licenceExp,
            },
            { docType: 'VEHICLE_RC', fileUrl: input.rcDocumentUrl, status: DocumentStatus.PENDING },
            {
              docType: 'VEHICLE_INSURANCE',
              fileUrl: input.insuranceDocumentUrl,
              status: DocumentStatus.PENDING,
              expiresAt: insuranceExp,
            },
          ],
        },
        vehicles: {
          create: {
            vehicleType: input.vehicleType as TransportMode,
            registrationNumber: input.registrationNumber,
            rcDocumentUrl: input.rcDocumentUrl,
            insuranceDocumentUrl: input.insuranceDocumentUrl,
            insuranceExpiresAt: insuranceExp,
            isActive: true,
          },
        },
      },
      include: { documents: true, vehicles: true },
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: { status: AccountStatus.PENDING, statusReason: null },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'AGENT_ONBOARDING_SUBMITTED',
      entityType: 'DeliveryAgent',
      entityId: agent.id,
      afterState: { approvalStatus: agent.approvalStatus, isLocked: agent.isLocked },
    });

    return agent;
  }

  async toggleOnline(userId: string, input: AgentOnlineToggleInput) {
    const agent = await this.prisma.deliveryAgent.findUnique({
      where: { userId },
      include: { user: true },
    });
    if (!agent) {
      throw new NotFoundException('Delivery agent profile not found');
    }
    if (
      agent.approvalStatus !== AccountStatus.APPROVED ||
      agent.user.status !== AccountStatus.APPROVED
    ) {
      throw new ForbiddenException(
        `Agent cannot go online while status is ${agent.approvalStatus}`,
      );
    }

    return this.prisma.deliveryAgent.update({
      where: { id: agent.id },
      data: { isOnline: input.isOnline },
    });
  }

  async listMyChangeRequests(userId: string) {
    const agent = await this.prisma.deliveryAgent.findUnique({ where: { userId } });
    if (!agent) throw new NotFoundException('Delivery agent profile not found');

    return this.prisma.changeRequest.findMany({
      where: { targetType: 'AGENT_PROFILE', targetId: agent.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async submitChangeRequest(userId: string, input: AgentChangeRequestInput) {
    const agent = await this.prisma.deliveryAgent.findUnique({ where: { userId } });
    if (!agent) throw new BadRequestException('Complete agent onboarding first');

    const cr = await this.prisma.changeRequest.create({
      data: {
        requesterId: userId,
        targetType: 'AGENT_PROFILE',
        targetId: agent.id,
        requestedChanges: input.requestedChanges as object,
        status: ApprovalStatus.PENDING,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'AGENT_CHANGE_REQUEST_CREATED',
      entityType: 'ChangeRequest',
      entityId: cr.id,
      afterState: cr,
    });

    return cr;
  }
}
