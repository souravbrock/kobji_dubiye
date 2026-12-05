import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  ApprovalStatus,
  BidStatus,
  DeliveryPricingType,
  OrderType,
  PartyAuctionStatus,
  ServiceZoneType,
  TransportMode,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createPartyTestPrisma() {
  let seq = 1;
  const nextId = () => `80000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zoneId = '11111111-1111-1111-1111-111111111111';
  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const customerId = '11111111-2222-3333-4444-555555555551';
  const v1UserId = 'bbbbbbbb-0000-0000-0000-000000000001';
  const v2UserId = 'bbbbbbbb-0000-0000-0000-000000000002';
  const v1Id = 'cccccccc-0000-0000-0000-000000000001';
  const v2Id = 'cccccccc-0000-0000-0000-000000000002';
  const dish1Id = 'dddddddd-0000-0000-0000-000000000001';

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
    {
      id: v1UserId,
      fullName: 'Vendor 1',
      email: 'v1@vendor.in',
      phone: '+919876543212',
      role: UserRole.VENDOR,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
    {
      id: v2UserId,
      fullName: 'Vendor 2',
      email: 'v2@vendor.in',
      phone: '+919876543213',
      role: UserRole.VENDOR,
      status: AccountStatus.APPROVED,
      statusReason: null,
      isEmailVerified: true,
      timezone: 'Asia/Kolkata',
    },
  ];

  const vendors = [
    {
      id: v1Id,
      userId: v1UserId,
      serviceZoneId: zoneId,
      businessName: 'Kitchen 1',
      contactEmail: 'v1@vendor.in',
      approvalStatus: AccountStatus.APPROVED,
      pickupAddress: { latitude: 22.5744, longitude: 88.4904 },
    },
    {
      id: v2Id,
      userId: v2UserId,
      serviceZoneId: zoneId,
      businessName: 'Kitchen 2',
      contactEmail: 'v2@vendor.in',
      approvalStatus: AccountStatus.APPROVED,
      pickupAddress: { latitude: 22.575, longitude: 88.491 },
    },
  ];

  const menus = [
    {
      id: 'm1',
      vendorId: v1Id,
      approvalStatus: ApprovalStatus.APPROVED,
      items: [{ catalogDishId: dish1Id }],
    },
    {
      id: 'm2',
      vendorId: v2Id,
      approvalStatus: ApprovalStatus.APPROVED,
      items: [{ catalogDishId: dish1Id }],
    },
  ];

  const events: Array<Record<string, unknown>> = [];
  const partyItems: Array<Record<string, unknown>> = [];
  const bids: Array<Record<string, unknown>> = [];
  const orders: Array<Record<string, unknown>> = [];
  const payments: Array<Record<string, unknown>> = [];
  const notifications: Array<Record<string, unknown>> = [];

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
        partyLockDays: 7,
        partyBiddingWindowHours: 48,
        partyShortBiddingHours: 24,
        partyPaymentWindowHours: 24,
      })),
    },
    deliveryFeeRule: {
      findFirst: jest.fn(async () => ({
        orderType: OrderType.PARTY,
        pricingType: DeliveryPricingType.DISTANCE_MODE,
        transportMode: TransportMode.CAR,
        baseFeePaise: 30000,
        perKmFeePaise: 2500,
      })),
    },
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
      findMany: jest.fn(async ({ where }: { where?: { role?: UserRole } }) =>
        where?.role ? users.filter((u) => u.role === where.role) : users,
      ),
    },
    vendor: {
      findUnique: jest.fn(
        async ({ where }: { where: { userId?: string } }) =>
          vendors.find((v) => v.userId === where.userId) ?? null,
      ),
    },
    menu: {
      findMany: jest.fn(async ({ where }: { where: { vendorId: string } }) =>
        menus.filter((m) => m.vendorId === where.vendorId),
      ),
    },
    address: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({
        id: nextId(),
        ...data,
      })),
    },
    partyEvent: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & { items: { create: Array<Record<string, unknown>> } };
        }) => {
          const { items: itemsCreate, ...rest } = data;
          const id = nextId();
          const ev = {
            id,
            minPerGuestPaise: null,
            maxPerGuestPaise: null,
            ...rest,
            createdAt: new Date(),
          };
          events.push(ev);
          for (const it of itemsCreate.create)
            partyItems.push({ id: nextId(), partyEventId: id, ...it });
          return { ...ev, items: partyItems.filter((i) => i.partyEventId === id) };
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const ev = events.find((e) => e.id === where.id);
        if (!ev) return null;
        return {
          ...ev,
          customer: users.find((u) => u.id === ev.customerId),
          items: partyItems.filter((i) => i.partyEventId === ev.id),
          bids: bids
            .filter((b) => b.partyEventId === ev.id && b.status === BidStatus.ACTIVE)
            .sort(
              (a, b) =>
                (a.perGuestVendorPaise as number) - (b.perGuestVendorPaise as number) ||
                (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime(),
            )
            .map((b) => ({ ...b, vendor: vendors.find((v) => v.id === b.vendorId) })),
        };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = events.findIndex((e) => e.id === where.id);
          events[idx] = { ...events[idx]!, ...data };
          return events[idx]!;
        },
      ),
    },
    partyItem: {
      deleteMany: jest.fn(async ({ where }: { where: { partyEventId: string } }) => {
        for (let i = partyItems.length - 1; i >= 0; i -= 1) {
          if (partyItems[i]?.partyEventId === where.partyEventId) partyItems.splice(i, 1);
        }
        return { count: 1 };
      }),
    },
    partyBid: {
      findFirst: jest.fn(
        async ({
          where,
        }: {
          where: { partyEventId: string; vendorId: string; status: BidStatus };
        }) =>
          bids.find(
            (b) =>
              b.partyEventId === where.partyEventId &&
              b.vendorId === where.vendorId &&
              b.status === where.status,
          ) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const b = { id: nextId(), ...data, createdAt: new Date(Date.now() + seq * 100) };
        bids.push(b);
        return b;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = bids.findIndex((b) => b.id === where.id);
          bids[idx] = { ...bids[idx]!, ...data };
          return bids[idx]!;
        },
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { partyEventId: string; id?: { not: string }; status: BidStatus };
          data: Record<string, unknown>;
        }) => {
          for (let i = 0; i < bids.length; i += 1) {
            const b = bids[i]!;
            if (
              b.partyEventId === where.partyEventId &&
              b.status === where.status &&
              (!where.id?.not || b.id !== where.id.not)
            ) {
              bids[i] = { ...b, ...data };
            }
          }
          return { count: 1 };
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
    payment: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const p = { id: nextId(), ...data };
        payments.push(p);
        return p;
      }),
    },
    notification: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const n = { id: nextId(), ...data };
        notifications.push(n);
        return n;
      }),
    },
    auditLog: { create: jest.fn(async () => ({ id: nextId() })) },
    _state: { bids, notifications, orders, PartyAuctionStatus },
  };

  return mock;
}

describe('Phase 9: Party Catering & Reverse Auction Rules', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createPartyTestPrisma>;
  let adminToken: string;
  let customerToken: string;
  let v1Token: string;
  let v2Token: string;

  const dish1Id = 'dddddddd-0000-0000-0000-000000000001';
  const baseAddress = {
    label: 'Venue',
    line1: 'Clubhouse, Shukhobrishti',
    city: 'Kolkata',
    postalCode: '700135',
    latitude: 22.5744,
    longitude: 88.4904,
  };

  beforeAll(async () => {
    prismaMock = createPartyTestPrisma();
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
    v1Token = signJwt(
      { sub: 'bbbbbbbb-0000-0000-0000-000000000001', role: 'VENDOR', purpose: 'ACCESS' },
      secret,
      3600,
    );
    v2Token = signJwt(
      { sub: 'bbbbbbbb-0000-0000-0000-000000000002', role: 'VENDOR', purpose: 'ACCESS' },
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

  it('enforces 7-day lock, clears bids on edit, prevents raising bids, ties go to earliest bid, and alerts admin on no bids', async () => {
    // 1. Event 6 days away -> locked immediately, edit rejected (403)
    const sixDaysIso = new Date(Date.now() + 6 * 24 * 3600 * 1000).toISOString();
    const lockedRes = await request(app.getHttpServer())
      .post('/party/events')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventName: 'Urgent Party',
        eventAt: sixDaysIso,
        guestCount: 30,
        deliveryLat: 22.5744,
        deliveryLng: 88.4904,
        address: baseAddress,
        items: [{ sectionType: 'MAIN_COURSE', catalogDishId: dish1Id }],
      })
      .expect(201);
    expect(lockedRes.body.isLocked).toBe(true);

    await request(app.getHttpServer())
      .patch(`/party/events/${lockedRes.body.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventName: 'Try Edit',
        eventAt: sixDaysIso,
        guestCount: 30,
        deliveryLat: 22.5744,
        deliveryLng: 88.4904,
        address: baseAddress,
        items: [{ sectionType: 'MAIN_COURSE', catalogDishId: dish1Id }],
      })
      .expect(403);

    // Closing locked event with 0 bids -> NO_BIDS & alerts Admin
    const noBidClose = await request(app.getHttpServer())
      .post(`/admin/party/${lockedRes.body.id}/close`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(noBidClose.body.status).toBe('NO_BIDS');
    expect(prismaMock._state.notifications.length).toBeGreaterThanOrEqual(1);

    // 2. Event 10 days away -> editable, reverse auction
    const tenDaysIso = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();
    const openRes = await request(app.getHttpServer())
      .post('/party/events')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventName: 'Birthday Dinner',
        eventAt: tenDaysIso,
        guestCount: 40,
        deliveryLat: 22.5744,
        deliveryLng: 88.4904,
        address: baseAddress,
        items: [{ sectionType: 'MAIN_COURSE', catalogDishId: dish1Id }],
      })
      .expect(201);
    const eventId = openRes.body.id as string;

    // Vendor 1 bids 50000 paise (₹500)
    await request(app.getHttpServer())
      .post(`/vendor/party/${eventId}/bid`)
      .set('Authorization', `Bearer ${v1Token}`)
      .send({ perGuestVendorPaise: 50000 })
      .expect(201);

    // Vendor 1 CANNOT raise bid to 55000 (400)
    await request(app.getHttpServer())
      .post(`/vendor/party/${eventId}/bid`)
      .set('Authorization', `Bearer ${v1Token}`)
      .send({ perGuestVendorPaise: 55000 })
      .expect(400);

    // Customer edits event -> all bids CLEARED
    await request(app.getHttpServer())
      .patch(`/party/events/${eventId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        eventName: 'Birthday Dinner Updated',
        eventAt: tenDaysIso,
        guestCount: 50,
        deliveryLat: 22.5744,
        deliveryLng: 88.4904,
        address: baseAddress,
        items: [{ sectionType: 'MAIN_COURSE', catalogDishId: dish1Id }],
      })
      .expect(200);

    expect(prismaMock._state.bids[0]?.status).toBe('CLEARED');

    // Vendor 1 bids 40000 first, then Vendor 2 ties at 40000 -> Vendor 1 (earliest) MUST win!
    const b1 = await request(app.getHttpServer())
      .post(`/vendor/party/${eventId}/bid`)
      .set('Authorization', `Bearer ${v1Token}`)
      .send({ perGuestVendorPaise: 40000 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/vendor/party/${eventId}/bid`)
      .set('Authorization', `Bearer ${v2Token}`)
      .send({ perGuestVendorPaise: 40000 })
      .expect(201);

    const awardRes = await request(app.getHttpServer())
      .post(`/admin/party/${eventId}/close`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    expect(awardRes.body.status).toBe('AWARDED');
    expect(awardRes.body.order.vendorSubtotalPaise).toBe(40000 * 50);
    // 10% margin baked in: 44000 * 50 = 2,200,000 + CAR delivery (30000 + 1km*2500 = 32500) = 2,232,500
    expect(awardRes.body.order.customerTotalPaise).toBe(44000 * 50 + 32500);
    expect(
      prismaMock._state.bids.find((b: Record<string, unknown>) => b.id === b1.body.id)?.status,
    ).toBe('WON');
  });
});
