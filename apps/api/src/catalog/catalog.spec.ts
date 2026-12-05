import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AccountStatus,
  ApprovalStatus,
  DietaryType,
  MealType,
  MenuSectionType,
  ServiceZoneType,
  UserRole,
} from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createCatalogTestPrisma() {
  let seq = 1;
  const nextId = () => `20000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const zoneId = '11111111-1111-1111-1111-111111111111';
  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const vendorUserId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
  const vendorId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
  const dish1Id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  const dish2Id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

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

  const dishes = [
    { id: dish1Id, name: 'Steamed Rice', dietaryType: DietaryType.VEG, imageUrl: null },
    { id: dish2Id, name: 'Rui Macher Kalia', dietaryType: DietaryType.FISH, imageUrl: null },
  ];

  const menus: Array<Record<string, unknown>> = [];
  const menuItems: Array<Record<string, unknown>> = [];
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
      findUnique: jest.fn(async () => ({ id: 'default', platformMarginPercent: 10 })),
    },
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
    },
    vendor: {
      findUnique: jest.fn(
        async ({ where }: { where: { userId?: string; id?: string } }) =>
          vendors.find(
            (v) => (where.userId && v.userId === where.userId) || (where.id && v.id === where.id),
          ) ?? null,
      ),
    },
    menu: {
      findMany: jest.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return menus
          .filter((m) => {
            if (where?.vendorId && m.vendorId !== where.vendorId) return false;
            if (where?.approvalStatus && m.approvalStatus !== where.approvalStatus) return false;
            return true;
          })
          .map((m) => ({
            ...m,
            vendor: vendors.find((v) => v.id === m.vendorId),
            dailyAvailability: [],
            items: menuItems
              .filter((it) => it.menuId === m.id)
              .map((it) => ({
                ...it,
                catalogDish: dishes.find((d) => d.id === it.catalogDishId),
              })),
          }));
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const m = menus.find((x) => x.id === where.id);
        if (!m) return null;
        return { ...m, vendor: vendors.find((v) => v.id === m.vendorId) };
      }),
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & { items?: { create: Array<Record<string, unknown>> } };
        }) => {
          const { items: itemsCreate, ...rest } = data;
          const id = nextId();
          const menu = { id, ...rest, createdAt: new Date(), updatedAt: new Date() };
          menus.push(menu);
          for (const it of itemsCreate?.create ?? []) {
            menuItems.push({ id: nextId(), menuId: id, ...it });
          }
          return {
            ...menu,
            items: menuItems
              .filter((it) => it.menuId === id)
              .map((it) => ({ ...it, catalogDish: dishes.find((d) => d.id === it.catalogDishId) })),
          };
        },
      ),
      update: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown> & { items?: { create: Array<Record<string, unknown>> } };
        }) => {
          const idx = menus.findIndex((m) => m.id === where.id);
          const { items: itemsCreate, ...rest } = data;
          menus[idx] = { ...menus[idx]!, ...rest, updatedAt: new Date() };
          if (itemsCreate?.create) {
            for (const it of itemsCreate.create) {
              menuItems.push({ id: nextId(), menuId: where.id, ...it });
            }
          }
          return {
            ...menus[idx]!,
            items: menuItems
              .filter((it) => it.menuId === where.id)
              .map((it) => ({ ...it, catalogDish: dishes.find((d) => d.id === it.catalogDishId) })),
          };
        },
      ),
    },
    menuItem: {
      deleteMany: jest.fn(async ({ where }: { where: { menuId: string } }) => {
        for (let i = menuItems.length - 1; i >= 0; i -= 1) {
          if (menuItems[i]?.menuId === where.menuId) menuItems.splice(i, 1);
        }
        return { count: 1 };
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const log = { id: nextId(), ...data };
        auditLogs.push(log);
        return log;
      }),
    },
    _state: { menus, auditLogs, ApprovalStatus, MealType, MenuSectionType },
  };

  return mock;
}

describe('Phase 5: Catalog, Menu Builder, Collisions & Margin Visibility', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createCatalogTestPrisma>;
  let sentEmails: SendEmailPayload[];
  let adminToken: string;
  let vendorToken: string;

  const dish1Id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
  const dish2Id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

  beforeAll(async () => {
    prismaMock = createCatalogTestPrisma();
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

  it('rejects duplicate dishes in a menu, handles price-name collisions, and enforces approval + silent margin for customers', async () => {
    // 1. Duplicate dish in same section rejected
    await request(app.getHttpServer())
      .post('/vendor/menus')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        mealType: 'LUNCH',
        vendorPricePaise: 18000,
        isAvailableForDaily: true,
        items: [
          { catalogDishId: dish1Id, sectionType: 'MAIN_COURSE' },
          { catalogDishId: dish1Id, sectionType: 'MAIN_COURSE' },
        ],
      })
      .expect(400);

    // 2. Create two menus at the same price (₹180) to verify collision disambiguation
    const m1 = await request(app.getHttpServer())
      .post('/vendor/menus')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        mealType: 'LUNCH',
        vendorPricePaise: 18000,
        isAvailableForDaily: true,
        items: [{ catalogDishId: dish1Id, sectionType: 'MAIN_COURSE' }],
      })
      .expect(201);

    const m2 = await request(app.getHttpServer())
      .post('/vendor/menus')
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        mealType: 'LUNCH',
        vendorPricePaise: 18000,
        isAvailableForDaily: true,
        items: [{ catalogDishId: dish2Id, sectionType: 'MAIN_COURSE' }],
      })
      .expect(201);

    expect(m2.body.displayName).toBe('₹180 (#2)');

    // 3. Pending menus are NOT visible to customers
    const custBefore = await request(app.getHttpServer())
      .get('/catalog/vendor-menus?lat=22.5744&lng=88.4904')
      .expect(200);
    expect(custBefore.body).toEqual([]);

    // 4. Admin approves menu 1 -> visible to customer with 10% margin baked in (18000 -> 19800)
    await request(app.getHttpServer())
      .post(`/admin/food/menus/${m1.body.id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'APPROVE' })
      .expect(201);

    const custAfter = await request(app.getHttpServer())
      .get('/catalog/vendor-menus?lat=22.5744&lng=88.4904')
      .expect(200);
    expect(custAfter.body).toHaveLength(1);
    expect(custAfter.body[0].customerPricePaise).toBe(19800);
    expect(custAfter.body[0].vendorPricePaise).toBeUndefined();

    // 5. Editing an approved menu resets it to PENDING
    const edited = await request(app.getHttpServer())
      .patch(`/vendor/menus/${m1.body.id}`)
      .set('Authorization', `Bearer ${vendorToken}`)
      .send({
        mealType: 'LUNCH',
        label: 'Updated Combo',
        vendorPricePaise: 20000,
        isAvailableForDaily: true,
        items: [{ catalogDishId: dish2Id, sectionType: 'MAIN_COURSE' }],
      })
      .expect(200);

    expect(edited.body.approvalStatus).toBe('PENDING');
    expect(prismaMock._state.auditLogs.length).toBeGreaterThanOrEqual(1);
    expect(sentEmails.length).toBeGreaterThanOrEqual(1);
  });
});
