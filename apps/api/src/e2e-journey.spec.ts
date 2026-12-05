import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  AgentEmploymentType,
  ApprovalStatus,
  ServiceZoneType,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from './app.module';
import { signJwt } from './auth/crypto.util';
import { EmailService, SendEmailPayload } from './notifications/email.service';
import { PrismaService } from './prisma/prisma.service';

function createE2ePrisma() {
  let seq = 1;
  const nextId = () => `e2e00000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zoneId = '11111111-1111-1111-1111-111111111111';
  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const vendorUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const vendorId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const customerId = '11111111-2222-3333-4444-555555555551';
  const agentUserId = 'dddddddd-0000-0000-0000-000000000001';
  const agentId = 'eeeeeeee-0000-0000-0000-000000000001';
  const thaliId = 'dddddddd-1111-2222-3333-444444444444';
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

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
      id: agentUserId,
      fullName: 'Rohan Das',
      email: 'rohan@rider.in',
      phone: '+919876543220',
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
      serviceZoneId: zoneId,
      businessName: 'Maa Annapurna Kitchen',
      contactPhone: '+919876543210',
      contactEmail: 'ananya@vendor.in',
      approvalStatus: AccountStatus.APPROVED,
      serviceRadiusMeters: 3000,
      pickupAddress: { line1: 'Tower M-12', latitude: 22.5744, longitude: 88.4904 },
    },
  ];
  const agents = [
    {
      id: agentId,
      userId: agentUserId,
      govtIdName: 'Rohan Das',
      phone: '+919876543220',
      email: 'rohan@rider.in',
      employmentType: AgentEmploymentType.THIRD_PARTY,
      approvalStatus: AccountStatus.APPROVED,
      isOnline: true,
      locationConsentGranted: true,
    },
  ];
  const thalis = [
    {
      id: thaliId,
      vendorId,
      name: 'Rohu Fish Thali',
      itemsSummary: ['Rice', 'Dal', 'Rui Kalia'],
      vendorPricePaise: 18000,
      approvalStatus: ApprovalStatus.APPROVED,
      isActive: true,
      vendor: vendors[0],
    },
  ];
  const availabilities = [{ id: nextId(), vendorId, thaliId, date: today, availableQty: 5 }];
  const addresses: Array<Record<string, unknown>> = [];
  const carts: Array<{ id: string; customerId: string }> = [];
  const cartItems: Array<{ id: string; cartId: string; thaliId: string; quantity: number }> = [];
  const orders: Array<Record<string, unknown>> = [];
  const orderItems: Array<Record<string, unknown>> = [];
  const statusHistory: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
  const assignments: Array<Record<string, unknown>> = [];
  const codes: Array<Record<string, unknown>> = [];
  const earnings: Array<Record<string, unknown>> = [];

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
        adhocDeliveryFeePaise: 2000,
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
        async ({ where }: { where: { userId?: string } }) =>
          vendors.find((v) => v.userId === where.userId) ?? null,
      ),
    },
    deliveryAgent: {
      findUnique: jest.fn(async ({ where }: { where: { id?: string; userId?: string } }) => {
        const a = agents.find(
          (x) => (where.id && x.id === where.id) || (where.userId && x.userId === where.userId),
        );
        return a ? { ...a, user: users.find((u) => u.id === a.userId) } : null;
      }),
    },
    thali: {
      findUnique: jest.fn(
        async ({ where }: { where: { id: string } }) =>
          thalis.find((t) => t.id === where.id) ?? null,
      ),
    },
    address: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const addr = { id: nextId(), ...data };
        addresses.push(addr);
        return addr;
      }),
    },
    cart: {
      upsert: jest.fn(
        async ({
          where,
          create,
        }: {
          where: { customerId: string };
          create: { customerId: string };
        }) => {
          let c = carts.find((x) => x.customerId === where.customerId);
          if (!c) {
            c = { id: nextId(), customerId: create.customerId };
            carts.push(c);
          }
          return {
            ...c,
            items: cartItems
              .filter((ci) => ci.cartId === c!.id)
              .map((ci) => ({ ...ci, thali: thalis[0] })),
          };
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { customerId: string } }) => {
        const c = carts.find((x) => x.customerId === where.customerId);
        return c
          ? {
              ...c,
              items: cartItems
                .filter((ci) => ci.cartId === c.id)
                .map((ci) => ({ ...ci, thali: thalis[0] })),
            }
          : null;
      }),
    },
    cartItem: {
      upsert: jest.fn(
        async ({ create }: { create: { cartId: string; thaliId: string; quantity: number } }) => {
          const ci = { id: nextId(), ...create };
          cartItems.push(ci);
          return ci;
        },
      ),
      deleteMany: jest.fn(async () => {
        cartItems.length = 0;
        return { count: 1 };
      }),
    },
    dailyAvailability: {
      updateMany: jest.fn(async ({ data }: { data: { availableQty: { decrement?: number } } }) => {
        availabilities[0]!.availableQty -= data.availableQty.decrement ?? 0;
        return { count: 1 };
      }),
    },
    order: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & {
            items?: { create: Array<Record<string, unknown>> };
            statusHistory?: { create: Record<string, unknown> };
          };
        }) => {
          const { items: itemsCreate, statusHistory: shCreate, ...rest } = data;
          const id = nextId();
          const o = { id, ...rest, createdAt: new Date() };
          orders.push(o);
          for (const it of itemsCreate?.create ?? [])
            orderItems.push({ id: nextId(), orderId: id, ...it });
          if (shCreate?.create)
            statusHistory.push({
              id: nextId(),
              orderId: id,
              ...shCreate.create,
              createdAt: new Date(),
            });
          return { ...o, items: orderItems.filter((oi) => oi.orderId === id) };
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const o = orders.find((x) => x.id === where.id);
        if (!o) return null;
        return {
          ...o,
          customer: users.find((u) => u.id === o.customerId),
          vendor: vendors.find((v) => v.id === o.vendorId),
          deliveryAddress: addresses.find((a) => a.id === o.deliveryAddressId),
          items: orderItems.filter((oi) => oi.orderId === o.id),
          statusHistory: statusHistory.filter((h) => h.orderId === o.id),
          payments: payments.filter((p) => p.orderId === o.id),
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
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const h = { id: nextId(), ...data, createdAt: new Date() };
        statusHistory.push(h);
        return h;
      }),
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
        const o = orders.find((ord) => ord.id === p.orderId)!;
        return {
          ...p,
          order: { ...o, items: orderItems, vendor: vendors[0] },
          customer: users.find((u) => u.id === p.customerId),
        };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = payments.findIndex((p) => p.id === where.id);
          payments[idx] = { ...payments[idx]!, ...data };
          return payments[idx]!;
        },
      ),
    },
    deliveryAssignment: {
      findFirst: jest.fn(async () => null),
      findUnique: jest.fn(async ({ where }: { where: { id?: string; orderId?: string } }) => {
        const a = assignments.find(
          (x) => (where.id && x.id === where.id) || (where.orderId && x.orderId === where.orderId),
        );
        if (!a) return null;
        const o = orders.find((ord) => ord.id === a.orderId)!;
        return {
          ...a,
          agent: agents[0],
          order: { ...o, customer: users.find((u) => u.id === o.customerId), vendor: vendors[0] },
        };
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const a = { id: nextId(), ...data, createdAt: new Date() };
        assignments.push(a);
        return a;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = assignments.findIndex((a) => a.id === where.id);
          assignments[idx] = { ...assignments[idx]!, ...data };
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
        const e = { id: nextId(), ...data };
        earnings.push(e);
        return e;
      }),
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
    _state: { earnings },
  };

  return mock;
}

describe('Phase 12: End-to-End Order-to-Delivery Journey & Security Hardening', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createE2ePrisma>;
  let adminToken: string;
  let vendorToken: string;
  let customerToken: string;
  let agentToken: string;

  const thaliId = 'dddddddd-1111-2222-3333-444444444444';
  const agentId = 'eeeeeeee-0000-0000-0000-000000000001';

  beforeAll(async () => {
    prismaMock = createE2ePrisma();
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
    agentToken = signJwt(
      { sub: 'dddddddd-0000-0000-0000-000000000001', role: 'DELIVERY_AGENT', purpose: 'ACCESS' },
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

  it('enforces security headers, rate limiting, and upload MIME/path checks', async () => {
    const healthRes = await request(app.getHttpServer()).get('/health').expect(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');

    // Rate limiting triggered when limit=2
    await request(app.getHttpServer())
      .get('/health')
      .set('x-enforce-rate-limit', '1')
      .set('x-rate-limit-max', '2')
      .expect(200);
    await request(app.getHttpServer())
      .get('/health')
      .set('x-enforce-rate-limit', '1')
      .set('x-rate-limit-max', '2')
      .expect(200);
    await request(app.getHttpServer())
      .get('/health')
      .set('x-enforce-rate-limit', '1')
      .set('x-rate-limit-max', '2')
      .expect(429);

    // Unsafe file upload & path traversal rejected
    await request(app.getHttpServer())
      .post('/storage/upload-document')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fileName: 'malware.exe', mimeType: 'application/x-msdownload', folder: 'tickets' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/storage/upload-document')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ fileName: '../etc/passwd', mimeType: 'application/pdf', folder: 'tickets' })
      .expect(400);
  });

  it('completes full order-to-delivery E2E journey across Customer, Admin, Vendor, and Delivery Agent', async () => {
    // 1. Customer adds thali & checks out
    await request(app.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ thaliId, quantity: 1 })
      .expect(201);

    const checkoutRes = await request(app.getHttpServer())
      .post('/orders/adhoc/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        address: {
          label: 'Home',
          line1: 'Tower M-12, Shukhobrishti',
          city: 'Kolkata',
          postalCode: '700135',
          latitude: 22.5744,
          longitude: 88.4904,
        },
      })
      .expect(201);

    const orderId = checkoutRes.body.order.id as string;
    const paymentId = checkoutRes.body.payment.id as string;

    // 2. Customer marks paid -> Admin verifies
    await request(app.getHttpServer())
      .post(`/payments/${paymentId}/mark-paid`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ upiReferenceNumber: 'UTR9988776655' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/admin/payments/${paymentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'VERIFY' })
      .expect(201);

    // 3. Vendor prepares -> packs -> ready for pickup
    for (const s of ['PREPARING', 'PACKING', 'PACKED', 'READY_FOR_PICKUP']) {
      await request(app.getHttpServer())
        .post(`/vendor/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${vendorToken}`)
        .send({ toStatus: s })
        .expect(201);
    }

    // 4. Admin assigns agent -> Agent completes pickup & delivery with codes
    const assignRes = await request(app.getHttpServer())
      .post(`/admin/orders/${orderId}/assign-agent`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ agentId, distanceKm: 2 })
      .expect(201);
    const assignmentId = assignRes.body.id as string;

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/respond`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ decision: 'ACCEPT' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ toStatus: 'REACHED_PICKUP' })
      .expect(201);

    const pickupCodeRes = await request(app.getHttpServer())
      .get(`/vendor/orders/${orderId}/pickup-code`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ toStatus: 'PICKED_UP', verificationCode: pickupCodeRes.body.pickupCode })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ toStatus: 'OUT_FOR_DELIVERY' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ toStatus: 'REACHED_DESTINATION' })
      .expect(201);

    const deliveryCodeRes = await request(app.getHttpServer())
      .get(`/orders/${orderId}/delivery-code`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/delivery/assignments/${assignmentId}/advance`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ toStatus: 'DELIVERED', verificationCode: deliveryCodeRes.body.deliveryCode })
      .expect(201);

    // 5. Customer tracking confirms DELIVERED and agent earned fee
    const trackRes = await request(app.getHttpServer())
      .get(`/orders/${orderId}/tracking`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(trackRes.body.status).toBe('DELIVERED');
    expect(prismaMock._state.earnings).toHaveLength(1);
  });
});
