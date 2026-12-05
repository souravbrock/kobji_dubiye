import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  ApprovalStatus,
  MealType,
  ServiceZoneType,
  SubscriptionStatus,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createDailyTestPrisma() {
  let seq = 1;
  const nextId = () => `70000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zoneId = '11111111-1111-1111-1111-111111111111';
  const otherZoneId = '22222222-2222-2222-2222-222222222222';
  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const customerId = '11111111-2222-3333-4444-555555555551';
  const approvedVendorId = 'cccccccc-0000-0000-0000-000000000001';
  const pausedVendorId = 'cccccccc-0000-0000-0000-000000000002';
  const outOfZoneVendorId = 'cccccccc-0000-0000-0000-000000000003';
  const approvedMenuId = 'dddddddd-0000-0000-0000-000000000001';
  const pausedVendorMenuId = 'dddddddd-0000-0000-0000-000000000002';
  const outOfZoneMenuId = 'dddddddd-0000-0000-0000-000000000003';

  const zones = [
    {
      id: zoneId,
      name: 'Shukhobrishti',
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
  ];

  const vendors = [
    {
      id: approvedVendorId,
      serviceZoneId: zoneId,
      businessName: 'Approved Kitchen',
      approvalStatus: AccountStatus.APPROVED,
      user: { status: AccountStatus.APPROVED },
      pickupAddress: { latitude: 22.5744, longitude: 88.4904 },
      serviceRadiusMeters: 3000,
    },
    {
      id: pausedVendorId,
      serviceZoneId: zoneId,
      businessName: 'Paused Kitchen',
      approvalStatus: AccountStatus.PAUSED,
      user: { status: AccountStatus.PAUSED },
      pickupAddress: { latitude: 22.5744, longitude: 88.4904 },
      serviceRadiusMeters: 3000,
    },
    {
      id: outOfZoneVendorId,
      serviceZoneId: otherZoneId,
      businessName: 'Far Kitchen',
      approvalStatus: AccountStatus.APPROVED,
      user: { status: AccountStatus.APPROVED },
      pickupAddress: { latitude: 22.9, longitude: 88.9 },
      serviceRadiusMeters: 3000,
    },
  ];

  const menus = [
    {
      id: approvedMenuId,
      vendorId: approvedVendorId,
      mealType: MealType.LUNCH,
      label: 'Lunch',
      vendorPricePaise: 15000,
      isAvailableForDaily: true,
      approvalStatus: ApprovalStatus.APPROVED,
    },
    {
      id: pausedVendorMenuId,
      vendorId: pausedVendorId,
      mealType: MealType.LUNCH,
      label: 'Lunch',
      vendorPricePaise: 15000,
      isAvailableForDaily: true,
      approvalStatus: ApprovalStatus.APPROVED,
    },
    {
      id: outOfZoneMenuId,
      vendorId: outOfZoneVendorId,
      mealType: MealType.LUNCH,
      label: 'Lunch',
      vendorPricePaise: 15000,
      isAvailableForDaily: true,
      approvalStatus: ApprovalStatus.APPROVED,
    },
  ];

  const subs: Array<Record<string, unknown>> = [];
  const plans: Array<Record<string, unknown>> = [];
  const selections: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
  const orders: Array<Record<string, unknown>> = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mock: any = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (arg: unknown): Promise<unknown> => {
      if (typeof arg === 'function') return (arg as (tx: unknown) => Promise<unknown>)(mock);
      return Promise.all(arg as Promise<unknown>[]);
    }),
    serviceZone: { findMany: jest.fn(async () => zones) },
    systemConfig: {
      findUnique: jest.fn(async () => ({
        id: 'default',
        businessUpiId: 'kobjidubiye@upi',
        platformMarginPercent: 10,
        dailyDeliveryFeePaise: 1500,
        dailyCutoffHours: 24,
      })),
    },
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
    },
    vendor: {
      findUnique: jest.fn(
        async ({ where }: { where: { id: string } }) =>
          vendors.find((v) => v.id === where.id) ?? null,
      ),
    },
    menu: {
      findUnique: jest.fn(
        async ({ where }: { where: { id: string } }) =>
          menus.find((m) => m.id === where.id) ?? null,
      ),
    },
    address: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: nextId(),
        ...data,
      })),
    },
    dailySubscription: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & { plans: { create: Array<Record<string, unknown>> } };
        }) => {
          const { plans: plansCreate, ...rest } = data;
          const subId = nextId();
          const sub = { id: subId, ...rest, createdAt: new Date() };
          subs.push(sub);
          for (const p of plansCreate.create) {
            const { selections: selCreate, ...pRest } = p as Record<string, unknown> & {
              selections?: { create: Array<Record<string, unknown>> };
            };
            const pId = nextId();
            plans.push({
              id: pId,
              subscriptionId: subId,
              isSkipped: false,
              generatedOrderId: null,
              ...pRest,
            });
            for (const s of selCreate?.create ?? []) {
              selections.push({ id: nextId(), dailyPlanId: pId, ...s });
            }
          }
          return {
            ...sub,
            plans: plans
              .filter((p) => p.subscriptionId === subId)
              .map((p) => ({
                ...p,
                selections: selections.filter((s) => s.dailyPlanId === p.id),
              })),
          };
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const s = subs.find((x) => x.id === where.id);
        if (!s) return null;
        return {
          ...s,
          plans: plans
            .filter((p) => p.subscriptionId === s.id)
            .map((p) => ({
              ...p,
              selections: selections.filter((sel) => sel.dailyPlanId === p.id),
            })),
        };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = subs.findIndex((s) => s.id === where.id);
          subs[idx] = { ...subs[idx]!, ...data };
          return subs[idx]!;
        },
      ),
    },
    dailyPlan: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const p = plans.find((x) => x.id === where.id);
        if (!p) return null;
        return { ...p, subscription: subs.find((s) => s.id === p.subscriptionId) };
      }),
      findMany: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        const now = new Date();
        return plans
          .filter((p) => {
            const sub = subs.find((s) => s.id === p.subscriptionId);
            if (!sub || sub.status !== SubscriptionStatus.ACTIVE) return false;
            if (p.isSkipped || p.isNotRequired || p.generatedOrderId !== null) return false;
            if (
              (p.cutoffAt as Date).getTime() >
              ((where.cutoffAt as { lte: Date })?.lte ?? now).getTime()
            )
              return false;
            return Boolean(p.vendorId);
          })
          .map((p) => ({
            ...p,
            subscription: subs.find((s) => s.id === p.subscriptionId),
            selections: selections.filter((s) => s.dailyPlanId === p.id),
            menu: menus.find((m) => m.id === p.menuId),
          }));
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = plans.findIndex((p) => p.id === where.id);
          plans[idx] = { ...plans[idx]!, ...data };
          return plans[idx]!;
        },
      ),
    },
    dailySelection: {
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
    payment: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nextId(), ...data };
        payments.push(p);
        return p;
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const p = payments.find((x) => x.id === where.id);
        if (!p) return null;
        return { ...p, order: null, customer: users.find((u) => u.id === p.customerId) };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = payments.findIndex((p) => p.id === where.id);
          payments[idx] = { ...payments[idx]!, ...data };
          return payments[idx]!;
        },
      ),
    },
    order: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const o = { id: nextId(), ...data };
        orders.push(o);
        return o;
      }),
    },
    auditLog: { create: jest.fn(async () => ({ id: nextId() })) },
    _state: { plans, orders },
  };

  return mock;
}

describe('Phase 8: Daily Monthly Subscription, Cut-off Lock & Vendor Validation', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createDailyTestPrisma>;
  let adminToken: string;
  let customerToken: string;

  const approvedVendorId = 'cccccccc-0000-0000-0000-000000000001';
  const pausedVendorId = 'cccccccc-0000-0000-0000-000000000002';
  const outOfZoneVendorId = 'cccccccc-0000-0000-0000-000000000003';
  const approvedMenuId = 'dddddddd-0000-0000-0000-000000000001';
  const pausedVendorMenuId = 'dddddddd-0000-0000-0000-000000000002';
  const outOfZoneMenuId = 'dddddddd-0000-0000-0000-000000000003';

  const validAddress = {
    label: 'Home',
    line1: 'Tower M-12, Shukhobrishti',
    city: 'Kolkata',
    postalCode: '700135',
    latitude: 22.5744,
    longitude: 88.4904,
  };

  beforeAll(async () => {
    prismaMock = createDailyTestPrisma();
    const secret = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
    adminToken = signJwt(
      { sub: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', role: 'ADMIN', purpose: 'ACCESS' },
      secret,
      3600,
    );
    customerToken = signJwt(
      { sub: '11111111-2222-3333-4444-555555555551', role: 'CUSTOMER', purpose: 'ACCESS' },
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

  it('rejects paused or out-of-zone vendors, blocks editing/skipping locked meals, and generates orders at cut-off', async () => {
    // 1. Paused vendor rejected (403)
    await request(app.getHttpServer())
      .post('/daily/subscriptions')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        month: 12,
        year: 2026,
        address: validAddress,
        cells: [
          {
            date: '2026-12-20',
            mealType: 'LUNCH',
            vendorId: pausedVendorId,
            menuId: pausedVendorMenuId,
            isNotRequired: false,
            dietaryTypes: ['FISH'],
          },
        ],
      })
      .expect(403);

    // 2. Out-of-zone vendor rejected (400)
    await request(app.getHttpServer())
      .post('/daily/subscriptions')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        month: 12,
        year: 2026,
        address: validAddress,
        cells: [
          {
            date: '2026-12-20',
            mealType: 'LUNCH',
            vendorId: outOfZoneVendorId,
            menuId: outOfZoneMenuId,
            isNotRequired: false,
            dietaryTypes: ['VEG'],
          },
        ],
      })
      .expect(400);

    // 3. Valid subscription with approved in-zone vendor succeeds
    // 15000 + 10% margin = 16500, + Rs 15 delivery = 18000
    const subRes = await request(app.getHttpServer())
      .post('/daily/subscriptions')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        month: 12,
        year: 2026,
        address: validAddress,
        cells: [
          {
            date: '2026-12-20',
            mealType: 'LUNCH',
            vendorId: approvedVendorId,
            menuId: approvedMenuId,
            isNotRequired: false,
            dietaryTypes: ['FISH'],
          },
        ],
      })
      .expect(201);

    expect(subRes.body.subscription.totalPayablePaise).toBe(18000);
    const subId = subRes.body.subscription.id as string;
    const planId = subRes.body.subscription.plans[0].id as string;
    const paymentId = subRes.body.payment.id as string;

    // 4. Admin verifies payment -> subscription becomes ACTIVE
    await request(app.getHttpServer())
      .post(`/admin/payments/${paymentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'VERIFY' })
      .expect(201);

    // 5. Simulate meal past cut-off -> direct API edit and skip MUST fail (400)
    prismaMock._state.plans[0]!.cutoffAt = new Date(Date.now() - 60_000);

    await request(app.getHttpServer())
      .patch(`/daily/subscriptions/${subId}/cells`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cells: [
          {
            date: '2026-12-20',
            mealType: 'LUNCH',
            isNotRequired: true,
            dietaryTypes: [],
          },
        ],
      })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/daily/plans/${planId}/skip`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(400);

    // 6. Generating due orders creates 1 vendor order for that meal
    const genRes = await request(app.getHttpServer())
      .post('/admin/daily/generate-due-orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    expect(genRes.body.generatedCount).toBe(1);
    expect(prismaMock._state.orders).toHaveLength(1);
  });
});
