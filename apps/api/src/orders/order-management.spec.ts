import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountStatus, OrderStatus, OrderType, UserRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createOrderMgmtPrisma() {
  let seq = 1;
  const nextId = () => `40000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const vendorUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const vendorId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const customerId = '11111111-2222-3333-4444-555555555551';
  const orderId = 'eeeeeeee-1111-2222-3333-444444444444';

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
  ];

  const vendors = [
    {
      id: vendorId,
      userId: vendorUserId,
      businessName: 'Maa Annapurna Kitchen',
    },
  ];

  const orders = [
    {
      id: orderId,
      orderNumber: 'KD-TEST1',
      orderType: OrderType.ADHOC,
      customerId,
      vendorId,
      status: OrderStatus.RECEIVED,
      vendorSubtotalPaise: 18000,
      customerSubtotalPaise: 19800,
      deliveryFeePaise: 2000,
      customerTotalPaise: 21800,
      scheduledFor: null,
      createdAt: new Date(),
    },
  ];

  const statusHistory: Array<Record<string, unknown>> = [];
  const notifications: Array<Record<string, unknown>> = [];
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
    order: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const o = orders.find((x) => x.id === where.id);
        if (!o) return null;
        return {
          ...o,
          customer: users.find((u) => u.id === o.customerId),
          vendor: vendors.find((v) => v.id === o.vendorId),
          items: [],
          statusHistory: statusHistory.filter((h) => h.orderId === o.id),
          payments: [],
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
        const entry = { id: nextId(), ...data, createdAt: new Date() };
        statusHistory.push(entry);
        return entry;
      }),
    },
    notification: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const n = { id: nextId(), ...data };
        notifications.push(n);
        return n;
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const l = { id: nextId(), ...data };
        auditLogs.push(l);
        return l;
      }),
    },
    _state: { statusHistory, notifications, auditLogs },
  };

  return mock;
}

describe('Phase 7: Order Management (Forward-only Vendor & Admin Reversals)', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createOrderMgmtPrisma>;
  let sentEmails: SendEmailPayload[];
  let adminToken: string;
  let vendorToken: string;
  let customerToken: string;

  const orderId = 'eeeeeeee-1111-2222-3333-444444444444';

  beforeAll(async () => {
    prismaMock = createOrderMgmtPrisma();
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
    customerToken = signJwt(
      { sub: '11111111-2222-3333-4444-555555555551', role: 'CUSTOMER', purpose: 'ACCESS' },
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

  it('rejects out-of-order and reversed vendor transitions, while allowing forward-only steps and audited admin reversals', async () => {
    // 1. Out-of-order jump RECEIVED -> PACKED rejected
    await request(app.getHttpServer())
      .post(`/vendor/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ toStatus: 'PACKED' })
      .expect(400);

    // 2. Forward-only steps succeed
    for (const nextStatus of ['PREPARING', 'PACKING', 'PACKED', 'READY_FOR_PICKUP']) {
      await request(app.getHttpServer())
        .post(`/vendor/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${vendorToken}`)
        .send({ toStatus: nextStatus })
        .expect(201);
    }

    // 3. Reversal by vendor READY_FOR_PICKUP -> PREPARING rejected
    await request(app.getHttpServer())
      .post(`/vendor/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({ toStatus: 'PREPARING' })
      .expect(400);

    // 4. Admin reversal without reason rejected
    await request(app.getHttpServer())
      .post(`/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ toStatus: 'PREPARING' })
      .expect(400);

    // 5. Admin reversal with reason succeeds and creates audit log + reversal history
    await request(app.getHttpServer())
      .post(`/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ toStatus: 'PREPARING', reason: 'Missing item in pack' })
      .expect(201);

    const lastHistory = prismaMock._state.statusHistory[prismaMock._state.statusHistory.length - 1];
    expect(lastHistory?.isReversal).toBe(true);
    expect(prismaMock._state.auditLogs).toHaveLength(1);
    expect(sentEmails.length).toBeGreaterThanOrEqual(5);

    // 6. Customer tracking returns timeline
    const trackRes = await request(app.getHttpServer())
      .get(`/orders/${orderId}/tracking`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(trackRes.body.status).toBe('PREPARING');
    expect(trackRes.body.statusHistory.length).toBe(5);
  });
});
