import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccountStatus, ApprovalStatus, DocumentStatus } from '@prisma/client';
import { VendorChangeRequestInput, VendorOnboardingInput } from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceZoneService, haversineDistanceMeters } from '../service-zones/service-zone.service';

@Injectable()
export class VendorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly serviceZoneService: ServiceZoneService,
    private readonly auditService: AuditService,
  ) {}

  async getMyVendorProfile(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      include: {
        pickupAddress: true,
        serviceZone: true,
        documents: true,
      },
    });
    return { vendor };
  }

  async submitOnboarding(userId: string, input: VendorOnboardingInput) {
    const existing = await this.prisma.vendor.findUnique({ where: { userId } });
    if (existing?.isLocked) {
      throw new ForbiddenException(
        'Vendor profile is locked after submission. Submit a change request instead.',
      );
    }

    const zone = await this.serviceZoneService.findActiveZoneOrThrow(
      input.pickupAddress.latitude,
      input.pickupAddress.longitude,
    );

    const address = await this.prisma.address.create({
      data: {
        userId,
        serviceZoneId: zone.id,
        label: input.pickupAddress.label || 'Kitchen Pickup',
        line1: input.pickupAddress.line1,
        line2: input.pickupAddress.line2,
        landmark: input.pickupAddress.landmark,
        city: input.pickupAddress.city,
        postalCode: input.pickupAddress.postalCode,
        latitude: input.pickupAddress.latitude,
        longitude: input.pickupAddress.longitude,
        isDefault: false,
      },
    });

    const vendor = await this.prisma.vendor.create({
      data: {
        userId,
        serviceZoneId: zone.id,
        businessName: input.businessName,
        isBusiness: input.isBusiness,
        govtIdName: input.govtIdName,
        contactPhone: input.contactPhone,
        contactEmail: input.contactEmail,
        pickupAddressId: address.id,
        fssaiNumber: input.fssaiNumber,
        fssaiCertificateUrl: input.fssaiCertificateUrl,
        authorizedPersonName: input.authorizedPersonName || null,
        authorizedPersonPhone: input.authorizedPersonPhone || null,
        authorizedPersonEmail: input.authorizedPersonEmail || null,
        bankAccountNumber: input.bankAccountNumber,
        bankIfsc: input.bankIfsc,
        bankAccountName: input.bankAccountName,
        operatingHours: input.operatingHours,
        serviceRadiusMeters: input.serviceRadiusMeters,
        approvalStatus: AccountStatus.PENDING,
        isLocked: true,
        documents: {
          create: {
            docType: 'FSSAI_CERTIFICATE',
            fileUrl: input.fssaiCertificateUrl,
            status: DocumentStatus.PENDING,
          },
        },
      },
      include: {
        pickupAddress: true,
        documents: true,
      },
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: { status: AccountStatus.PENDING, statusReason: null },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'VENDOR_ONBOARDING_SUBMITTED',
      entityType: 'Vendor',
      entityId: vendor.id,
      afterState: {
        businessName: vendor.businessName,
        fssaiNumber: vendor.fssaiNumber,
        approvalStatus: vendor.approvalStatus,
        isLocked: vendor.isLocked,
      },
    });

    return vendor;
  }

  async listMyChangeRequests(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor) {
      throw new NotFoundException('Vendor profile not found');
    }

    return this.prisma.changeRequest.findMany({
      where: { targetType: 'VENDOR_PROFILE', targetId: vendor.id },
      orderBy: { createdAt: 'desc' },
    });
  }

  async submitChangeRequest(userId: string, input: VendorChangeRequestInput) {
    const vendor = await this.prisma.vendor.findUnique({ where: { userId } });
    if (!vendor) {
      throw new BadRequestException('Complete vendor onboarding before requesting changes');
    }

    const request = await this.prisma.changeRequest.create({
      data: {
        requesterId: userId,
        targetType: 'VENDOR_PROFILE',
        targetId: vendor.id,
        requestedChanges: input.requestedChanges as object,
        status: ApprovalStatus.PENDING,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'VENDOR_CHANGE_REQUEST_CREATED',
      entityType: 'ChangeRequest',
      entityId: request.id,
      afterState: request,
    });

    return request;
  }

  async listApprovedServingVendors(latitude: number, longitude: number) {
    const zone = await this.serviceZoneService.findActiveZoneOrThrow(latitude, longitude);

    const vendors = await this.prisma.vendor.findMany({
      where: {
        serviceZoneId: zone.id,
        approvalStatus: AccountStatus.APPROVED,
        user: { status: AccountStatus.APPROVED },
      },
      include: {
        pickupAddress: true,
      },
      orderBy: { businessName: 'asc' },
    });

    return vendors.filter((vendor) => {
      const distance = haversineDistanceMeters(
        vendor.pickupAddress.latitude,
        vendor.pickupAddress.longitude,
        latitude,
        longitude,
      );
      return distance <= vendor.serviceRadiusMeters;
    });
  }
}
