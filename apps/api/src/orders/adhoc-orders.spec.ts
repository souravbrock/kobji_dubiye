import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  ApprovalStatus,
  OrderStatus,
  ServiceZoneType,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createAdhocTestPrisma() {
  let seq = 1;
  const nextId = () => `30000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zoneId = '11111111-1111-1111-1111-111111111111';
  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const vendorUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const vendorId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const cust1Id = '11111111-2222-3333-4444-555555555551';
  const cust2Id = '11111111-2222-3333-4444-555555555552';
  const thaliId = 'dddddddd-1111-2222-3333-444444444444';
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);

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
      id: cust1Id,
      fullName: 'Customer One',
      email: 'cust1@example.com',
      phone: '+919876543211',
      role: UserRole.CUSTOMER,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
    {
      id: cust2Id,
      fullName: 'Customer Two',
      email: 'cust2@example.com',
      phone: '+919876543212',
      role: UserRole.CUSTOMER,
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
      contactEmail: 'ananya@vendor.in',
      approvalStatus: AccountStatus.APPROVED,
      serviceRadiusMeters: 3000,
      pickupAddress: { latitude: 22.5744, longitude: 88.4904 },
    },
  ];

  const thalis = [
    {
      id: thaliId,
      vendorId,
      name: 'Homestyle Rohu Fish Thali',
      description: null,
      photoUrl: null,
      itemsSummary: ['Rice', 'Dal', 'Rui Kalia'],
      vendorPricePaise: 18000,
      approvalStatus: ApprovalStatus.APPROVED,
      isActive: true,
      vendor: vendors[0],
    },
  ];

  // Exactly 1 thali left in stock today!
  const availabilities = [
    {
      id: nextId(),
      vendorId,
      thaliId,
      date: today,
      availableQty: 1,
    },
  ];

  const addresses: Array<Record<string, unknown>> = [];
  const carts: Array<{ id: string; customerId: string }> = [];
  const cartItems: Array<{ id: string; cartId: string; thaliId: string; quantity: number }> = [];
  const orders: Array<Record<string, unknown>> = [];
  const orderItems: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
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
      findMany: jest.fn(async () =>
        vendors.map((v) => ({
          ...v,
          thalis: thalis.map((t) => ({
            ...t,
            dailyAvailability: availabilities.filter((a) => a.thaliId === t.id),
          })),
        })),
      ),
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
          let cart = carts.find((c) => c.customerId === where.customerId);
          if (!cart) {
            cart = { id: nextId(), customerId: create.customerId };
            carts.push(cart);
          }
          return {
            ...cart,
            items: cartItems
              .filter((ci) => ci.cartId === cart!.id)
              .map((ci) => ({ ...ci, thali: thalis.find((t) => t.id === ci.thaliId) })),
          };
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { customerId: string } }) => {
        const cart = carts.find((c) => c.customerId === where.customerId);
        if (!cart) return null;
        return {
          ...cart,
          items: cartItems
            .filter((ci) => ci.cartId === cart.id)
            .map((ci) => ({ ...ci, thali: thalis.find((t) => t.id === ci.thaliId) })),
        };
      }),
    },
    cartItem: {
      upsert: jest.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { cartId_thaliId: { cartId: string; thaliId: string } };
          create: { cartId: string; thaliId: string; quantity: number };
          update: { quantity: { increment: number } };
        }) => {
          const idx = cartItems.findIndex(
            (ci) =>
              ci.cartId === where.cartId_thaliId.cartId &&
              ci.thaliId === where.cartId_thaliId.thaliId,
          );
          if (idx === -1) {
            const item = { id: nextId(), ...create };
            cartItems.push(item);
            return item;
          }
          cartItems[idx]!.quantity += update.quantity.increment;
          return cartItems[idx]!;
        },
      ),
      deleteMany: jest.fn(async ({ where }: { where: { cartId: string; thaliId?: string } }) => {
        for (let i = cartItems.length - 1; i >= 0; i -= 1) {
          const ci = cartItems[i]!;
          if (ci.cartId === where.cartId && (!where.thaliId || ci.thaliId === where.thaliId)) {
            cartItems.splice(i, 1);
          }
        }
        return { count: 1 };
      }),
    },
    dailyAvailability: {
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { vendorId: string; thaliId: string; availableQty?: { gte: number } };
          data: { availableQty: { decrement?: number; increment?: number } };
        }) => {
          const avail = availabilities.find(
            (a) =>
              a.vendorId === where.vendorId &&
              a.thaliId === where.thaliId &&
              (where.availableQty?.gte === undefined || a.availableQty >= where.availableQty.gte),
          );
          if (!avail) return { count: 0 };
          if (data.availableQty.decrement) avail.availableQty -= data.availableQty.decrement;
          if (data.availableQty.increment) avail.availableQty += data.availableQty.increment;
          return { count: 1 };
        },
      ),
    },
    order: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & {
            items?: { create: Array<Record<string, unknown>> };
          };
        }) => {
          const { items: itemsCreate, statusHistory: _sh, ...rest } = data;
          const id = nextId();
          const order = { id, ...rest, createdAt: new Date(), updatedAt: new Date() };
          orders.push(order);
          for (const it of itemsCreate?.create ?? []) {
            orderItems.push({ id: nextId(), orderId: id, ...it });
          }
          return {
            ...order,
            items: orderItems.filter((oi) => oi.orderId === id),
          };
        },
      ),
      findMany: jest.fn(
        async ({ where }: { where: { vendorId?: string; status?: { not?: OrderStatus } } }) => {
          return orders
            .filter((o) => {
              if (where.vendorId && o.vendorId !== where.vendorId) return false;
              if (where.status?.not && o.status === where.status.not) return false;
              return true;
            })
            .map((o) => ({
              ...o,
              customer: users.find((u) => u.id === o.customerId),
              items: orderItems.filter((oi) => oi.orderId === o.id),
            }));
        },
      ),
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
    payment: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nextId(), ...data, createdAt: new Date() };
        payments.push(p);
        return p;
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const p = payments.find((x) => x.id === where.id);
        if (!p) return null;
        const order = orders.find((o) => o.id === p.orderId);
        return {
          ...p,
          order: order
            ? {
                ...order,
                items: orderItems.filter((oi) => oi.orderId === order.id),
                vendor: vendors.find((v) => v.id === order.vendorId),
              }
            : null,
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
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const log = { id: nextId(), ...data };
        auditLogs.push(log);
        return log;
      }),
    },
  };

  return mock;
}

describe('Phase 6: Ad-hoc Ordering, Stock Oversell Guard & UPI Payment Verification', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createAdhocTestPrisma>;
  let sentEmails: SendEmailPayload[];
  let adminToken: string;
  let vendorToken: string;
  let cust1Token: string;
  let cust2Token: string;

  const thaliId = 'dddddddd-1111-2222-3333-444444444444';

  beforeAll(async () => {
    prismaMock = createAdhocTestPrisma();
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
    cust1Token = signJwt(
      { sub: '11111111-2222-3333-4444-555555555551', role: 'CUSTOMER', purpose: 'ACCESS' },
      secret,
      3600,
    );
    cust2Token = signJwt(
      { sub: '11111111-2222-3333-4444-555555555552', role: 'CUSTOMER', purpose: 'ACCESS' },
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

  it('rejects out-of-zone delivery addresses, prevents overselling the last thali, and hides unverified orders from vendors', async () => {
    // 1. Both customers add the last remaining thali to their carts
    await request(app.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ thaliId, quantity: 1 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/cart/items')
      .set('Authorization', `Bearer ${cust2Token}`)
      .send({ thaliId, quantity: 1 })
      .expect(201);

    // 2. Out-of-zone address is rejected
    await request(app.getHttpServer())
      .post('/orders/adhoc/checkout')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        address: {
          label: 'Outside',
          line1: 'Connaught Place, Delhi',
          city: 'New Delhi',
          postalCode: '110001',
          latitude: 28.6139,
          longitude: 77.209,
        },
      })
      .expect(400);

    // 3. Concurrent checkout for the last thali: only ONE can succeed (201), the other gets 409
    const validAddr = {
      label: 'Home',
      line1: 'Tower M-12, Shukhobrishti',
      city: 'Kolkata',
      postalCode: '700135',
      latitude: 22.5744,
      longitude: 88.4904,
    };

    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post('/orders/adhoc/checkout')
        .set('Authorization', `Bearer ${cust1Token}`)
        .send({ address: validAddr }),
      request(app.getHttpServer())
        .post('/orders/adhoc/checkout')
        .set('Authorization', `Bearer ${cust2Token}`)
        .send({ address: validAddr }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winnerRes = res1.status === 201 ? res1 : res2;
    const winnerToken = res1.status === 201 ? cust1Token : cust2Token;
    const paymentId = winnerRes.body.payment.id as string;

    // Price includes 10% silent margin (18000 -> 19800) + Rs 20 delivery (2000) = 21800
    expect(winnerRes.body.order.customerSubtotalPaise).toBe(19800);
    expect(winnerRes.body.order.deliveryFeePaise).toBe(2000);
    expect(winnerRes.body.order.customerTotalPaise).toBe(21800);
    expect(winnerRes.body.payment.upiQrPayload).toContain('upi://pay?');

    // 4. Vendor CANNOT see the order before admin verifies payment
    const vendorBefore = await request(app.getHttpServer())
      .get('/vendor/orders')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    expect(vendorBefore.body).toEqual([]);

    // Customer marks paid with UTR
    await request(app.getHttpServer())
      .post(`/payments/${paymentId}/mark-paid`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ upiReferenceNumber: 'UTR432198765432' })
      .expect(201);

    // Still hidden from vendor until admin verifies
    const vendorAfterMarkPaid = await request(app.getHttpServer())
      .get('/vendor/orders')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    expect(vendorAfterMarkPaid.body).toEqual([]);

    // 5. Admin verifies payment -> order now appears in vendor Orders with vendorSubtotalPaise only
    await request(app.getHttpServer())
      .post(`/admin/payments/${paymentId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'VERIFY' })
      .expect(201);

    const vendorAfterVerify = await request(app.getHttpServer())
      .get('/vendor/orders')
      .set('Authorization', `Bearer ${vendorToken}`)
      .expect(200);
    expect(vendorAfterVerify.body).toHaveLength(1);
    expect(vendorAfterVerify.body[0].vendorSubtotalPaise).toBe(18000);
    expect(vendorAfterVerify.body[0].customerTotalPaise).toBeUndefined();
    expect(sentEmails.length).toBeGreaterThanOrEqual(2);
  });
});
