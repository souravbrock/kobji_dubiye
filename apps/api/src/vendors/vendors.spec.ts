import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountStatus, DocumentStatus, ServiceZoneType, UserRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createVendorTestPrisma() {
  let seq = 1;
  const nextId = () => `10000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zones = [
    {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Shukhobrishti, New Town, Kolkata',
      type: ServiceZoneType.RADIUS,
      centerLat: 22.5744,
      centerLng: 88.4904,
      radiusMeters: 3000,
      polygonGeoJson: null,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const users = [
    {
      id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      fullName: 'Platform Admin',
      email: 'admin@kobjidubiye.in',
      phone: '+919000000001',
      passwordHash: 'hash',
      role: UserRole.ADMIN,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      fullName: 'Ananya Chatterjee',
      email: 'ananya@vendor.in',
      phone: '+919876543210',
      passwordHash: 'hash',
      role: UserRole.VENDOR,
      status: AccountStatus.PENDING,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];

  const addresses: Array<Record<string, unknown>> = [];
  const vendors: Array<Record<string, unknown>> = [];
  const vendorDocuments: Array<Record<string, unknown>> = [];
  const changeRequests: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];
  let systemConfig = {
    id: 'default',
    businessUpiId: 'kobjidubiye@upi',
    platformMarginPercent: 10,
    dailyDeliveryFeePaise: 1500,
    adhocDeliveryFeePaise: 2500,
    dailyCutoffHours: 24,
    partyLockDays: 7,
    partyBiddingWindowHours: 48,
    partyShortBiddingHours: 24,
    partyPaymentWindowHours: 24,
    autoDispatchEnabled: false,
    updatedAt: new Date(),
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mock: any = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (arg: unknown): Promise<unknown> => {
      if (typeof arg === 'function') {
        return (arg as (tx: unknown) => Promise<unknown>)(mock);
      }
      return Promise.all(arg as Promise<unknown>[]);
    }),
    serviceZone: {
      findMany: jest.fn(async ({ where }: { where?: { isActive?: boolean } } = {}) =>
        where?.isActive !== undefined ? zones.filter((z) => z.isActive === where.isActive) : zones,
      ),
    },
    systemConfig: {
      findUnique: jest.fn(async () => systemConfig),
      upsert: jest.fn(async ({ update }: { update: Partial<typeof systemConfig> }) => {
        systemConfig = { ...systemConfig, ...update, updatedAt: new Date() };
        return systemConfig;
      }),
    },
    deliveryFeeRule: {
      findMany: jest.fn(async () => []),
    },
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = users.findIndex((u) => u.id === where.id);
          if (idx === -1) throw new Error('User not found');
          users[idx] = { ...users[idx]!, ...data, updatedAt: new Date() };
          return users[idx]!;
        },
      ),
    },
    address: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const addr = { id: nextId(), ...data, createdAt: new Date(), updatedAt: new Date() };
        addresses.push(addr);
        return addr;
      }),
    },
    vendor: {
      findUnique: jest.fn(async ({ where }: { where: { id?: string; userId?: string } }) => {
        const found = vendors.find(
          (v) => (where.id && v.id === where.id) || (where.userId && v.userId === where.userId),
        );
        if (!found) return null;
        return {
          ...found,
          user: users.find((u) => u.id === found.userId),
          pickupAddress: addresses.find((a) => a.id === found.pickupAddressId),
          documents: vendorDocuments.filter((d) => d.vendorId === found.id),
        };
      }),
      findMany: jest.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return vendors
          .filter((v) => {
            if (where?.approvalStatus && v.approvalStatus !== where.approvalStatus) return false;
            if (where?.serviceZoneId && v.serviceZoneId !== where.serviceZoneId) return false;
            const u = users.find((usr) => usr.id === v.userId);
            if (
              where?.user &&
              (where.user as { status?: AccountStatus }).status &&
              u?.status !== (where.user as { status?: AccountStatus }).status
            ) {
              return false;
            }
            return true;
          })
          .map((v) => ({
            ...v,
            user: users.find((u) => u.id === v.userId),
            pickupAddress: addresses.find((a) => a.id === v.pickupAddressId),
            documents: vendorDocuments.filter((d) => d.vendorId === v.id),
          }));
      }),
      count: jest.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return vendors.filter((v) =>
          where?.approvalStatus ? v.approvalStatus === where.approvalStatus : true,
        ).length;
      }),
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & { documents?: { create: Record<string, unknown> } };
        }) => {
          const { documents: docCreate, ...rest } = data;
          const vId = nextId();
          const vendor: Record<string, unknown> = {
            id: vId,
            ...rest,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          vendors.push(vendor);
          if (docCreate?.create) {
            vendorDocuments.push({
              id: nextId(),
              vendorId: vId,
              ...docCreate.create,
              createdAt: new Date(),
              updatedAt: new Date(),
            });
          }
          return {
            ...vendor,
            pickupAddress: addresses.find((a) => a.id === vendor.pickupAddressId),
            documents: vendorDocuments.filter((d) => d.vendorId === vId),
          };
        },
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = vendors.findIndex((v) => v.id === where.id);
          if (idx === -1) throw new Error('Vendor not found');
          vendors[idx] = { ...vendors[idx]!, ...data, updatedAt: new Date() };
          return vendors[idx]!;
        },
      ),
    },
    vendorDocument: {
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { vendorId: string; status: DocumentStatus };
          data: Record<string, unknown>;
        }) => {
          for (let i = 0; i < vendorDocuments.length; i += 1) {
            const d = vendorDocuments[i]!;
            if (d.vendorId === where.vendorId && d.status === where.status) {
              vendorDocuments[i] = { ...d, ...data };
            }
          }
          return { count: 1 };
        },
      ),
    },
    changeRequest: {
      findMany: jest.fn(async () => changeRequests),
      findUnique: jest.fn(
        async ({ where }: { where: { id: string } }) =>
          changeRequests.find((c) => c.id === where.id) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const cr = { id: nextId(), ...data, createdAt: new Date(), updatedAt: new Date() };
        changeRequests.push(cr);
        return cr;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = changeRequests.findIndex((c) => c.id === where.id);
          changeRequests[idx] = { ...changeRequests[idx]!, ...data };
          return changeRequests[idx]!;
        },
      ),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const log = { id: nextId(), ...data, createdAt: new Date() };
        auditLogs.push(log);
        return log;
      }),
    },
    _state: { auditLogs, vendors, users },
  };

  return mock;
}

describe('Phase 4: Vendor Onboarding, Admin Approval & Settings', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createVendorTestPrisma>;
  let sentEmails: SendEmailPayload[];
  let adminToken: string;
  let vendorToken: string;

  beforeAll(async () => {
    prismaMock = createVendorTestPrisma();
    sentEmails = [];

    const secret = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
    adminToken = signJwt(
      { sub: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', role: 'ADMIN', purpose: 'ACCESS' },
      secret,
      3600,
    );
    vendorToken = signJwt(
      { sub: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', role: 'VENDOR', purpose: 'ACCESS' },
      secret,
      3600,
    );

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(EmailService)
      .useValue({
        sendEmail: jest.fn(async (payload: SendEmailPayload) => {
          sentEmails.push(payload);
        }),
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('locks vendor profile after onboarding, hides unapproved vendors, and audit-logs admin decisions + emails', async () => {
    // 1. Submit vendor onboarding
    const onboardRes = await request(app.getHttpServer())
      .post('/vendors/me/onboarding')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        businessName: 'Maa Annapurna Kitchen',
        isBusiness: false,
        govtIdName: 'Ananya Chatterjee',
        contactPhone: '9876543210',
        contactEmail: 'ananya@vendor.in',
        pickupAddress: {
          label: 'Kitchen',
          line1: 'Tower M-12, Shukhobrishti',
          city: 'Kolkata',
          postalCode: '700135',
          latitude: 22.5744,
          longitude: 88.4904,
        },
        fssaiNumber: '12824000001001',
        fssaiCertificateUrl: 'http://localhost:9000/kobji-dubiye-uploads/fssai.pdf',
        bankAccountNumber: '00010100012345',
        bankIfsc: 'SBIN0000001',
        bankAccountName: 'Ananya Chatterjee',
        operatingHours: { lunch: '12:00-15:00' },
        serviceRadiusMeters: 3000,
      })
      .expect(201);

    const vendorId = onboardRes.body.id as string;
    expect(onboardRes.body.isLocked).toBe(true);
    expect(onboardRes.body.approvalStatus).toBe('PENDING');

    // 2. Direct re-submission is blocked while locked
    await request(app.getHttpServer())
      .post('/vendors/me/onboarding')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        businessName: 'Hack Name',
        isBusiness: false,
        govtIdName: 'Ananya Chatterjee',
        contactPhone: '9876543210',
        contactEmail: 'ananya@vendor.in',
        pickupAddress: {
          label: 'Kitchen',
          line1: 'Tower M-12, Shukhobrishti',
          city: 'Kolkata',
          postalCode: '700135',
          latitude: 22.5744,
          longitude: 88.4904,
        },
        fssaiNumber: '12824000001001',
        fssaiCertificateUrl: 'http://localhost:9000/kobji-dubiye-uploads/fssai.pdf',
        bankAccountNumber: '00010100012345',
        bankIfsc: 'SBIN0000001',
        bankAccountName: 'Ananya Chatterjee',
        operatingHours: { lunch: '12:00-15:00' },
        serviceRadiusMeters: 3000,
      })
      .expect(403);

    // 3. Unapproved vendor MUST NOT appear in customer serving list
    const servingBefore = await request(app.getHttpServer())
      .get('/vendors/serving?lat=22.5744&lng=88.4904')
      .expect(200);
    expect(servingBefore.body).toEqual([]);

    // 4. Rejection requires a reason
    await request(app.getHttpServer())
      .post(`/admin/vendors/${vendorId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECT' })
      .expect(400);

    // 5. Admin approves vendor -> audit log + email + appears in customer serving list
    await request(app.getHttpServer())
      .post(`/admin/vendors/${vendorId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' })
      .expect(201);

    const servingAfterApprove = await request(app.getHttpServer())
      .get('/vendors/serving?lat=22.5744&lng=88.4904')
      .expect(200);
    expect(servingAfterApprove.body).toHaveLength(1);
    expect(servingAfterApprove.body[0].businessName).toBe('Maa Annapurna Kitchen');

    // 6. Admin pauses vendor -> hidden from customers again + audit logged + emailed
    await request(app.getHttpServer())
      .post(`/admin/vendors/${vendorId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'PAUSE', reason: 'Kitchen maintenance' })
      .expect(201);

    const servingAfterPause = await request(app.getHttpServer())
      .get('/vendors/serving?lat=22.5744&lng=88.4904')
      .expect(200);
    expect(servingAfterPause.body).toEqual([]);

    // 7. Vendor submits change request & Admin approves it
    const crRes = await request(app.getHttpServer())
      .post('/vendors/me/change-requests')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ requestedChanges: { serviceRadiusMeters: 4500 } })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/admin/change-requests/${crRes.body.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' })
      .expect(201);

    expect(prismaMock._state.vendors[0]?.serviceRadiusMeters).toBe(4500);
    expect(prismaMock._state.auditLogs.length).toBeGreaterThanOrEqual(4);
    expect(sentEmails.length).toBeGreaterThanOrEqual(3);
  });

  it('allows admin to update platform settings and records an audit log', async () => {
    const beforeLogs = prismaMock._state.auditLogs.length;

    const res = await request(app.getHttpServer())
      .patch('/admin/settings/config')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ platformMarginPercent: 12, businessUpiId: 'kobji.merchant@okaxis' })
      .expect(200);

    expect(res.body.platformMarginPercent).toBe(12);
    expect(res.body.businessUpiId).toBe('kobji.merchant@okaxis');
    expect(prismaMock._state.auditLogs.length).toBe(beforeLogs + 1);
  });
});
