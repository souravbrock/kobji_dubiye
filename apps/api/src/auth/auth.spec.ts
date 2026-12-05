import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountStatus, OtpPurpose, ServiceZoneType, UserRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { signJwt } from './crypto.util';

interface MemUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string | null;
  role: UserRole;
  status: AccountStatus;
  statusReason: string | null;
  isEmailVerified: boolean;
  timezone: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemOtp {
  id: string;
  userId: string | null;
  email: string;
  purpose: OtpPurpose;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  lastSentAt: Date;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
}

interface MemRefresh {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

function createInMemoryPrisma() {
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
  const users: MemUser[] = [];
  const otps: MemOtp[] = [];
  const refreshTokens: MemRefresh[] = [];
  let seq = 1;
  const nextId = () => `00000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const mock = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    serviceZone: {
      findMany: jest.fn(async ({ where }: { where?: { isActive?: boolean } } = {}) =>
        where?.isActive !== undefined ? zones.filter((z) => z.isActive === where.isActive) : zones,
      ),
    },
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string; email?: string; phone?: string } }) =>
          users.find(
            (u) =>
              (where.id && u.id === where.id) ||
              (where.email && u.email === where.email) ||
              (where.phone && u.phone === where.phone),
          ) ?? null,
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const user: MemUser = {
          id: nextId(),
          fullName: data.fullName as string,
          email: data.email as string,
          phone: data.phone as string,
          passwordHash: (data.passwordHash as string | undefined) ?? null,
          role: data.role as UserRole,
          status: (data.status as AccountStatus) ?? AccountStatus.PENDING,
          statusReason: null,
          isEmailVerified: Boolean(data.isEmailVerified),
          timezone: 'Asia/Kolkata',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        users.push(user);
        return user;
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MemUser> }) => {
          const idx = users.findIndex((u) => u.id === where.id);
          if (idx === -1) throw new Error('User not found');
          users[idx] = { ...users[idx]!, ...data, updatedAt: new Date() };
          return users[idx]!;
        },
      ),
    },
    otpToken: {
      findFirst: jest.fn(
        async ({ where }: { where: { email: string; purpose: OtpPurpose; consumedAt: null } }) => {
          const matches = otps.filter(
            (o) => o.email === where.email && o.purpose === where.purpose && o.consumedAt === null,
          );
          return matches.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
        },
      ),
      create: jest.fn(
        async ({
          data,
        }: {
          data: Omit<MemOtp, 'id' | 'createdAt' | 'consumedAt'> & { consumedAt?: Date | null };
        }) => {
          const record: MemOtp = {
            id: nextId(),
            ...data,
            consumedAt: data.consumedAt ?? null,
            createdAt: new Date(),
          };
          otps.push(record);
          return record;
        },
      ),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<MemOtp> }) => {
        const idx = otps.findIndex((o) => o.id === where.id);
        if (idx === -1) throw new Error('OTP not found');
        otps[idx] = { ...otps[idx]!, ...data };
        return otps[idx]!;
      }),
    },
    refreshToken: {
      create: jest.fn(
        async ({ data }: { data: { userId: string; tokenHash: string; expiresAt: Date } }) => {
          const record: MemRefresh = {
            id: nextId(),
            userId: data.userId,
            tokenHash: data.tokenHash,
            expiresAt: data.expiresAt,
            revokedAt: null,
            createdAt: new Date(),
          };
          refreshTokens.push(record);
          return record;
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { tokenHash: string } }) => {
        const record = refreshTokens.find((r) => r.tokenHash === where.tokenHash);
        if (!record) return null;
        const user = users.find((u) => u.id === record.userId) ?? null;
        return { ...record, user };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MemRefresh> }) => {
          const idx = refreshTokens.findIndex((r) => r.id === where.id);
          if (idx === -1) throw new Error('Refresh token not found');
          refreshTokens[idx] = { ...refreshTokens[idx]!, ...data };
          return refreshTokens[idx]!;
        },
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { userId?: string; tokenHash?: string; revokedAt?: null };
          data: Partial<MemRefresh>;
        }) => {
          let count = 0;
          for (let i = 0; i < refreshTokens.length; i += 1) {
            const r = refreshTokens[i]!;
            if (
              (!where.userId || r.userId === where.userId) &&
              (!where.tokenHash || r.tokenHash === where.tokenHash) &&
              (where.revokedAt === undefined || r.revokedAt === where.revokedAt)
            ) {
              refreshTokens[i] = { ...r, ...data };
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
    _state: { users, otps, refreshTokens },
  };

  return mock;
}

describe('AuthModule (OTP, Passwords, Tokens, and Role Guards)', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createInMemoryPrisma>;
  let sentEmails: SendEmailPayload[];

  const validAddress = {
    label: 'Home',
    line1: 'Tower M-12, Shukhobrishti',
    city: 'Kolkata',
    postalCode: '700135',
    latitude: 22.5744,
    longitude: 88.4904,
  };

  const extractLastOtp = (email: string): string => {
    const last = [...sentEmails].reverse().find((e) => e.to === email);
    const match = last?.text.match(/(\d{6})/);
    if (!match?.[1]) throw new Error('OTP not found in email');
    return match[1];
  };

  beforeAll(async () => {
    prismaMock = createInMemoryPrisma();
    sentEmails = [];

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

  it('rejects ADMIN self-registration and out-of-zone addresses', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Bad Admin',
        email: 'badadmin@example.com',
        phone: '9876543210',
        role: 'ADMIN',
        address: validAddress,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Far User',
        email: 'far@example.com',
        phone: '9876543210',
        role: 'CUSTOMER',
        address: { ...validAddress, latitude: 28.6139, longitude: 77.209 },
      })
      .expect(400);
  });

  it('enforces resend cooldown (60s), wrong OTP attempts (max 5), and OTP expiry (10 min)', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Riya Sen',
        email: 'riya@example.com',
        phone: '9876543211',
        role: 'CUSTOMER',
        address: validAddress,
      })
      .expect(200);

    // Immediate resend must fail with 429
    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Riya Sen',
        email: 'riya@example.com',
        phone: '9876543211',
        role: 'CUSTOMER',
        address: validAddress,
      })
      .expect(429);

    // 5 wrong OTP attempts lock the OTP
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post('/auth/signup/verify-otp')
        .send({ email: 'riya@example.com', otp: '000000' })
        .expect(400);
    }

    const realOtp = extractLastOtp('riya@example.com');
    await request(app.getHttpServer())
      .post('/auth/signup/verify-otp')
      .send({ email: 'riya@example.com', otp: realOtp })
      .expect(429);

    // Simulate expired OTP after cooldown
    const lastOtpRecord = prismaMock._state.otps[prismaMock._state.otps.length - 1]!;
    lastOtpRecord.lastSentAt = new Date(Date.now() - 65_000);
    lastOtpRecord.consumedAt = new Date();

    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Riya Sen',
        email: 'riya@example.com',
        phone: '9876543211',
        role: 'CUSTOMER',
        address: validAddress,
      })
      .expect(200);

    const freshOtpRecord = prismaMock._state.otps[prismaMock._state.otps.length - 1]!;
    freshOtpRecord.expiresAt = new Date(Date.now() - 1000);
    const expiredCode = extractLastOtp('riya@example.com');

    await request(app.getHttpServer())
      .post('/auth/signup/verify-otp')
      .send({ email: 'riya@example.com', otp: expiredCode })
      .expect(400);
  });

  it('completes full signup -> OTP -> set password -> login -> refresh -> logout and blocks duplicate email', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Arjun Das',
        email: 'arjun@example.com',
        phone: '9876543212',
        role: 'CUSTOMER',
        address: validAddress,
      })
      .expect(200);

    const otp = extractLastOtp('arjun@example.com');
    const verifyRes = await request(app.getHttpServer())
      .post('/auth/signup/verify-otp')
      .send({ email: 'arjun@example.com', otp })
      .expect(200);

    const setRes = await request(app.getHttpServer())
      .post('/auth/set-password')
      .send({ setupToken: verifyRes.body.setupToken, password: 'KobjiUser1!' })
      .expect(200);

    expect(setRes.body.user.role).toBe('CUSTOMER');
    expect(setRes.body.user.status).toBe('APPROVED');

    // Duplicate email rejected with 409
    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Arjun Clone',
        email: 'arjun@example.com',
        phone: '9876543299',
        role: 'CUSTOMER',
        address: validAddress,
      })
      .expect(409);

    // Login
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'arjun@example.com', password: 'KobjiUser1!' })
      .expect(200);

    // Customer can access customer endpoint, but NOT admin endpoint
    await request(app.getHttpServer())
      .get('/auth/role-check/customer')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/auth/role-check/admin')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(403);

    // Refresh & Logout
    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: loginRes.body.refreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .send({ refreshToken: refreshRes.body.refreshToken })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: refreshRes.body.refreshToken })
      .expect(401);
  });

  it('keeps self-registered Vendor in PENDING state and blocks active vendor endpoints', async () => {
    await request(app.getHttpServer())
      .post('/auth/signup/send-otp')
      .send({
        fullName: 'Bina Kitchen',
        email: 'bina@example.com',
        phone: '9876543213',
        role: 'VENDOR',
        address: validAddress,
      })
      .expect(200);

    const otp = extractLastOtp('bina@example.com');
    const verifyRes = await request(app.getHttpServer())
      .post('/auth/signup/verify-otp')
      .send({ email: 'bina@example.com', otp })
      .expect(200);

    const setRes = await request(app.getHttpServer())
      .post('/auth/set-password')
      .send({ setupToken: verifyRes.body.setupToken, password: 'VendorPass1!' })
      .expect(200);

    expect(setRes.body.user.role).toBe('VENDOR');
    expect(setRes.body.user.status).toBe('PENDING');

    // /auth/me works for status screen, but approved vendor route is 403 Forbidden
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${setRes.body.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/auth/role-check/vendor')
      .set('Authorization', `Bearer ${setRes.body.accessToken}`)
      .expect(403);

    // Unauthenticated request is 401
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('rejects expired JWT access tokens', async () => {
    const expiredJwt = signJwt(
      { sub: 'missing', role: 'CUSTOMER', purpose: 'ACCESS' },
      process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod',
      -10,
    );
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${expiredJwt}`)
      .expect(401);
  });
});
