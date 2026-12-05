import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  AgentEmploymentType,
  DocumentStatus,
  ServiceZoneType,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createAgentTestPrisma() {
  let seq = 1;
  const nextId = () => `50000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zoneId = '11111111-1111-1111-1111-111111111111';
  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const agentUserId = 'dddddddd-0000-0000-0000-000000000001';

  const zones = [
    {
      id: zoneId,
      name: 'Shukhobrishti, New Town, Kolkata',
      type: ServiceZoneType.RADIUS,
      centerLat: 22.5744,
      centerLng: 88.4904,
      radiusMeters: 3000,
      isActive: true,
    },
  ];

  const users = [
    {
      id: adminId,
      fullName: 'Admin',
      email: 'admin@kobjidubiye.in',
      phone: '+919000000001',
      role: UserRole.ADMIN,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
    {
      id: agentUserId,
      fullName: 'Rohan Das',
      email: 'rohan@rider.in',
      phone: '+919876543220',
      role: UserRole.DELIVERY_AGENT,
      status: AccountStatus.PENDING,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
  ];

  const agents: Array<Record<string, unknown>> = [];
  const docs: Array<Record<string, unknown>> = [];
  const vehicles: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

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
      findMany: jest.fn(async () => zones),
    },
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = users.findIndex((u) => u.id === where.id);
          users[idx] = { ...users[idx]!, ...data };
          return users[idx]!;
        },
      ),
    },
    address: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: nextId(),
        ...data,
      })),
    },
    deliveryAgent: {
      findUnique: jest.fn(async ({ where }: { where: { id?: string; userId?: string } }) => {
        const a = agents.find(
          (x) => (where.id && x.id === where.id) || (where.userId && x.userId === where.userId),
        );
        if (!a) return null;
        return {
          ...a,
          user: users.find((u) => u.id === a.userId),
          documents: docs.filter((d) => d.agentId === a.id),
          vehicles: vehicles.filter((v) => v.agentId === a.id),
        };
      }),
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & {
            documents?: { create: Array<Record<string, unknown>> };
            vehicles?: { create: Record<string, unknown> };
          };
        }) => {
          const { documents: docsCreate, vehicles: vehCreate, ...rest } = data;
          const id = nextId();
          const a = {
            id,
            employmentType: AgentEmploymentType.THIRD_PARTY,
            partnerCompanyName: null,
            ...rest,
          };
          agents.push(a);
          for (const d of docsCreate?.create ?? []) {
            docs.push({ id: nextId(), agentId: id, ...d });
          }
          if (vehCreate?.create) {
            vehicles.push({ id: nextId(), agentId: id, ...vehCreate.create });
          }
          return {
            ...a,
            documents: docs.filter((d) => d.agentId === id),
            vehicles: vehicles.filter((v) => v.agentId === id),
          };
        },
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = agents.findIndex((a) => a.id === where.id);
          agents[idx] = { ...agents[idx]!, ...data };
          return agents[idx]!;
        },
      ),
    },
    agentDocument: {
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { agentId: string; status: DocumentStatus };
          data: Record<string, unknown>;
        }) => {
          for (let i = 0; i < docs.length; i += 1) {
            if (docs[i]?.agentId === where.agentId && docs[i]?.status === where.status) {
              docs[i] = { ...docs[i]!, ...data };
            }
          }
          return { count: 1 };
        },
      ),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const l = { id: nextId(), ...data };
        auditLogs.push(l);
        return l;
      }),
    },
    _state: { auditLogs, agents },
  };

  return mock;
}

describe('Phase 7A: Delivery Agent Onboarding, Signed Docs & Approval', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createAgentTestPrisma>;
  let sentEmails: SendEmailPayload[];
  let adminToken: string;
  let agentToken: string;

  beforeAll(async () => {
    prismaMock = createAgentTestPrisma();
    sentEmails = [];

    const secret = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
    adminToken = signJwt(
      { sub: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', role: 'ADMIN', purpose: 'ACCESS' },
      secret,
      3600,
    );
    agentToken = signJwt(
      { sub: 'dddddddd-0000-0000-0000-000000000001', role: 'DELIVERY_AGENT', purpose: 'ACCESS' },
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

  it('locks agent onboarding, blocks unapproved/suspended agents from going online, and issues private signed doc URLs', async () => {
    const payload = {
      govtIdName: 'Rohan Das',
      phone: '9876543220',
      email: 'rohan@rider.in',
      homeAddress: {
        label: 'Home',
        line1: 'Block C-02, Shukhobrishti',
        city: 'Kolkata',
        postalCode: '700135',
        latitude: 22.5744,
        longitude: 88.4904,
      },
      profilePhotoUrl: 'agent-docs/photo.jpg',
      govtIdUrl: 'agent-docs/aadhaar.pdf',
      drivingLicenceNumber: 'WB0120200012345',
      drivingLicenceUrl: 'agent-docs/dl.pdf',
      vehicleType: 'BIKE',
      registrationNumber: 'WB02AB1234',
      rcDocumentUrl: 'agent-docs/rc.pdf',
      insuranceDocumentUrl: 'agent-docs/ins.pdf',
      emergencyContactName: 'Sita Das',
      emergencyContactPhone: '9876543221',
      upiId: 'rohan@upi',
    };

    // 1. Submit onboarding -> locked & PENDING
    const onboardRes = await request(app.getHttpServer())
      .post('/delivery-agents/me/onboarding')
      .set('Authorization', `Bearer ${agentToken}`)
      .send(payload)
      .expect(201);

    const agentId = onboardRes.body.id as string;
    expect(onboardRes.body.isLocked).toBe(true);
    expect(onboardRes.body.approvalStatus).toBe('PENDING');

    // 2. Re-submission blocked
    await request(app.getHttpServer())
      .post('/delivery-agents/me/onboarding')
      .set('Authorization', `Bearer ${agentToken}`)
      .send(payload)
      .expect(403);

    // 3. Pending agent CANNOT go online
    await request(app.getHttpServer())
      .post('/delivery-agents/me/online')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ isOnline: true })
      .expect(403);

    // 4. Private signed document links work and reject tampering
    const docsRes = await request(app.getHttpServer())
      .get(`/admin/agents/${agentId}/documents`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(docsRes.body.length).toBe(4);
    const signedUrl = docsRes.body[0].signedUrl as string;

    await request(app.getHttpServer()).get(signedUrl).expect(200);
    await request(app.getHttpServer()).get(`${signedUrl}tampered`).expect(403);

    // 5. Admin approves agent -> can go online
    await request(app.getHttpServer())
      .post(`/admin/agents/${agentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE', employmentType: 'THIRD_PARTY', partnerCompanyName: 'Shadowfax' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/delivery-agents/me/online')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ isOnline: true })
      .expect(201);

    // 6. Admin suspends agent -> forced offline, audit logged, emailed, and blocked from going online
    const suspendRes = await request(app.getHttpServer())
      .post(`/admin/agents/${agentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'SUSPEND', reason: 'Insurance expired' })
      .expect(201);
    expect(suspendRes.body.isOnline).toBe(false);

    await request(app.getHttpServer())
      .post('/delivery-agents/me/online')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ isOnline: true })
      .expect(403);

    expect(prismaMock._state.auditLogs.length).toBeGreaterThanOrEqual(3);
    expect(sentEmails.length).toBeGreaterThanOrEqual(2);
  });
});
