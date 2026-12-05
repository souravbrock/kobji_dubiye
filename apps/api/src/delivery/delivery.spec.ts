import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  AgentEmploymentType,
  OrderStatus,
  OrderType,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createDeliveryTestPrisma() {
  let seq = 1;
  const nextId = () => `60000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const vendorUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const vendorId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const customerId = '11111111-2222-3333-4444-555555555551';
  const agent1UserId = 'dddddddd-0000-0000-0000-000000000001';
  const agent2UserId = 'dddddddd-0000-0000-0000-000000000002';
  const agent1Id = 'eeeeeeee-0000-0000-0000-000000000001';
  const agent2Id = 'eeeeeeee-0000-0000-0000-000000000002';
  const order1Id = 'ffffffff-0000-0000-0000-000000000001';
  const order2Id = 'ffffffff-0000-0000-0000-000000000002';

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
      id: vendorUserId,
      fullName: 'Ananya',
      email: 'ananya@vendor.in',
      phone: '+919876543210',
      role: UserRole.VENDOR,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
    {
      id: customerId,
      fullName: 'Riya Sen',
      email: 'riya@example.com',
      phone: '+919876543211',
      role: UserRole.CUSTOMER,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
    {
      id: agent1UserId,
      fullName: 'Rohan Das',
      email: 'rohan@rider.in',
      phone: '+919876543220',
      role: UserRole.DELIVERY_AGENT,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
    {
      id: agent2UserId,
      fullName: 'Amit Roy',
      email: 'amit@rider.in',
      phone: '+919876543222',
      role: UserRole.DELIVERY_AGENT,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
  ];

  const vendors = [
    {
      id: vendorId,
      userId: vendorUserId,
      businessName: 'Maa Annapurna Kitchen',
      contactPhone: '+919876543210',
      pickupAddress: { line1: 'Tower M-12', latitude: 22.5744, longitude: 88.4904 },
    },
  ];

  const agents = [
    {
      id: agent1Id,
      userId: agent1UserId,
      govtIdName: 'Rohan Das',
      phone: '+919876543220',
      email: 'rohan@rider.in',
      employmentType: AgentEmploymentType.THIRD_PARTY,
      approvalStatus: AccountStatus.APPROVED,
      isOnline: true,
      locationConsentGranted: false,
    },
    {
      id: agent2Id,
      userId: agent2UserId,
      govtIdName: 'Amit Roy',
      phone: '+919876543222',
      email: 'amit@rider.in',
      employmentType: AgentEmploymentType.STAFF,
      approvalStatus: AccountStatus.APPROVED,
      isOnline: true,
      locationConsentGranted: true,
    },
  ];

  const orders = [
    {
      id: order1Id,
      orderNumber: 'KD-DEL1',
      orderType: OrderType.ADHOC,
      customerId,
      vendorId,
      status: OrderStatus.READY_FOR_PICKUP,
    },
    {
      id: order2Id,
      orderNumber: 'KD-DEL2',
      orderType: OrderType.ADHOC,
      customerId,
      vendorId,
      status: OrderStatus.READY_FOR_PICKUP,
    },
  ];

  const assignments: Array<Record<string, unknown>> = [];
  const codes: Array<Record<string, unknown>> = [];
  const earnings: Array<Record<string, unknown>> = [];
  const pings: Array<Record<string, unknown>> = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mock: any = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (arg: unknown): Promise<unknown> => {
      if (typeof arg === 'function') return (arg as (tx: unknown) => Promise<unknown>)(mock);
      return Promise.all(arg as Promise<unknown>[]);
    }),
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
    },
    vendor: {
      findUnique: jest.fn(
        async ({ where }: { where: { userId?: string } }) =>
          vendors.find((v) => v.userId === where.userId) ?? null,
      ),
    },
    deliveryAgent: {
      findUnique: jest.fn(async ({ where }: { where: { id?: string; userId?: string } }) => {
        const a = agents.find(
          (x) => (where.id && x.id === where.id) || (where.userId && x.userId === where.userId),
        );
        if (!a) return null;
        return { ...a, user: users.find((u) => u.id === a.userId) };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = agents.findIndex((a) => a.id === where.id);
          agents[idx] = { ...agents[idx]!, ...data };
          return agents[idx]!;
        },
      ),
    },
    order: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const o = orders.find((x) => x.id === where.id);
        if (!o) return null;
        return {
          ...o,
          customer: users.find((u) => u.id === o.customerId),
          vendor: vendors.find((v) => v.id === o.vendorId),
        };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = orders.findIndex((o) => o.id === where.id);
          orders[idx] = { ...orders[idx]!, ...data };
          return orders[idx]!;
        },
      ),
    },
    orderStatusHistory: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: nextId(),
        ...data,
      })),
    },
    notification: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: nextId(),
        ...data,
      })),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: nextId(),
        ...data,
      })),
    },
    deliveryAssignment: {
      findFirst: jest.fn(
        async ({ where }: { where: { agentId: string; status: { in: string[] } } }) =>
          assignments.find(
            (a) => a.agentId === where.agentId && where.status.in.includes(a.status as string),
          ) ?? null,
      ),
      findUnique: jest.fn(async ({ where }: { where: { id?: string; orderId?: string } }) => {
        const a = assignments.find(
          (x) => (where.id && x.id === where.id) || (where.orderId && x.orderId === where.orderId),
        );
        if (!a) return null;
        const o = orders.find((ord) => ord.id === a.orderId)!;
        return {
          ...a,
          agent: agents.find((ag) => ag.id === a.agentId),
          order: {
            ...o,
            customer: users.find((u) => u.id === o.customerId),
            vendor: vendors.find((v) => v.id === o.vendorId),
          },
        };
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const a = { id: nextId(), ...data, createdAt: new Date(), updatedAt: new Date() };
        assignments.push(a);
        return a;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = assignments.findIndex((a) => a.id === where.id);
          assignments[idx] = { ...assignments[idx]!, ...data, updatedAt: new Date() };
          return assignments[idx]!;
        },
      ),
    },
    deliveryVerificationCode: {
      createMany: jest.fn(async ({ data }: { data: Array<Record<string, unknown>> }) => {
        for (const d of data) codes.push({ id: nextId(), usedAt: null, ...d });
        return { count: data.length };
      }),
      findUnique: jest.fn(
        async ({
          where,
        }: {
          where: { assignmentId_codeType: { assignmentId: string; codeType: string } };
        }) =>
          codes.find(
            (c) =>
              c.assignmentId === where.assignmentId_codeType.assignmentId &&
              c.codeType === where.assignmentId_codeType.codeType,
          ) ?? null,
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = codes.findIndex((c) => c.id === where.id);
          codes[idx] = { ...codes[idx]!, ...data };
          return codes[idx]!;
        },
      ),
    },
    agentEarning: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const e = { id: nextId(), ...data, createdAt: new Date() };
        earnings.push(e);
        return e;
      }),
    },
    agentLocationPing: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nextId(), ...data };
        pings.push(p);
        return p;
      }),
    },
    _state: { earnings, pings },
  };

  return mock;
}

describe('Phase 7B: Delivery Assignment, Verification Codes, Tracking & Earnings', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createDeliveryTestPrisma>;
  let adminToken: string;
  let vendorToken: string;
  let customerToken: string;
  let agent1Token: string;
  let agent2Token: string;

  const agent1Id = 'eeeeeeee-0000-0000-0000-000000000001';
  const order1Id = 'ffffffff-0000-0000-0000-000000000001';
  const order2Id = 'ffffffff-0000-0000-0000-000000000002';

  beforeAll(async () => {
    prismaMock = createDeliveryTestPrisma();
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
    customerToken = signJwt(
      { sub: '11111111-2222-3333-4444-555555555551', role: 'CUSTOMER', purpose: 'ACCESS' },
      secret,
      3600,
    );
    agent1Token = signJwt(
      {
        sub: 'eeeeeeee-0000-0000-0000-000000000001'.replace('eeeeeeee', 'dddddddd'),
        role: 'DELIVERY_AGENT',
        purpose: 'ACCESS',
      },
      secret,
      3600,
    );
    agent2Token = signJwt(
      { sub: 'dddddddd-0000-0000-0000-000000000002', role: 'DELIVERY_AGENT', purpose: 'ACCESS' },
      secret,
      3600,
    );

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(EmailService)
      .useValue({ sendEmail: jest.fn(async (_p: SendEmailPayload) => undefined) })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('completes Ready for pickup -> Delivered with single-use codes, prevents double assignment, out-of-order steps, and cross-agent access', async () => {
    // 1. Admin assigns Agent 1 to Order 1
    const assignRes = await request(app.getHttpServer())
      .post(`/admin/orders/${order1Id}/assign-agent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ agentId: agent1Id, distanceKm: 3 })
      .expect(201);
    const assignmentId = assignRes.body.id as string;

    // 2. Double assignment to busy Agent 1 rejected (409)
    await request(app.getHttpServer())
      .post(`/admin/orders/${order2Id}/assign-agent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ agentId: agent1Id, distanceKm: 2 })
      .expect(409);

    // 3. Agent 2 CANNOT view or respond to Agent 1's assignment (403)
    await request(app.getHttpServer())
      .get(`/delivery/assignments/${assignmentId}`)
      .set('Authorization', `Bearer ${agent2Token}`)
      .expect(403);

    // 4. Agent 1 accepts assignment
    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/respond`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ decision: 'ACCEPT' })
      .expect(201);

    // 5. Out-of-order jump ACCEPTED -> OUT_FOR_DELIVERY rejected (400)
    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'OUT_FOR_DELIVERY' })
      .expect(400);

    // 6. Reached pickup
    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'REACHED_PICKUP' })
      .expect(201);

    // 7. Wrong pickup code rejected (400), then real vendor pickup code succeeds
    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'PICKED_UP', verificationCode: '9999' })
      .expect(400);

    const pickupCodeRes = await request(app.getHttpServer())
      .get(`/vendor/orders/${order1Id}/pickup-code`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'PICKED_UP', verificationCode: pickupCodeRes.body.pickupCode })
      .expect(201);

    // 8. Location ping without consent rejected (403), then with consent sets 30-day retainUntil
    await request(app.getHttpServer())
      .post('/delivery/location-ping')
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ assignmentId, latitude: 22.5744, longitude: 88.4904 })
      .expect(403);

    await request(app.getHttpServer())
      .post('/delivery/location-consent')
      .set('Authorization', `Bearer ${agent1Token}`)
      .expect(201);

    await request(app.getHttpServer())
      .post('/delivery/location-ping')
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ assignmentId, latitude: 22.5744, longitude: 88.4904 })
      .expect(201);

    expect(prismaMock._state.pings).toHaveLength(1);

    // 9. Out for delivery -> Reached destination -> Customer delivery code -> Delivered + Earning
    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'OUT_FOR_DELIVERY' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'REACHED_DESTINATION' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'DELIVERED', verificationCode: '0000' })
      .expect(400);

    const deliveryCodeRes = await request(app.getHttpServer())
      .get(`/orders/${order1Id}/delivery-code`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agent1Token}`)
      .send({ toStatus: 'DELIVERED', verificationCode: deliveryCodeRes.body.deliveryCode })
      .expect(201);

    expect(prismaMock._state.earnings).toHaveLength(1);
    expect(prismaMock._state.earnings[0]?.totalPaise).toBe(6000); // 3000 base + 3km * 1000
  });
});
