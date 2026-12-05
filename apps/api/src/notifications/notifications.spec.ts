import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountStatus, NotificationChannel, UserRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { PrismaService } from '../prisma/prisma.service';
import { EmailTemplates } from './email-templates';
import { EmailService, SendEmailPayload } from './email.service';
import { NotificationsService } from './notifications.service';

function createNotificationsTestPrisma() {
  let seq = 1;
  const nextId = () => `a0000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;
  const customerId = '11111111-2222-3333-4444-555555555551';
  const users = [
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
  const notifications: Array<Record<string, unknown>> = [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mock: any = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    user: {
      findUnique: jest.fn(
        async ({ where }: { where: { id?: string } }) =>
          users.find((u) => u.id === where.id) ?? null,
      ),
    },
    notification: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const n = { id: nextId(), readAt: null, ...data, createdAt: new Date() };
        notifications.push(n);
        return n;
      }),
      findMany: jest.fn(
        async ({
          where,
          skip = 0,
          take = 20,
        }: {
          where: { userId: string };
          skip?: number;
          take?: number;
        }) => notifications.filter((n) => n.userId === where.userId).slice(skip, skip + take),
      ),
      count: jest.fn(
        async ({ where }: { where: { userId: string; readAt?: null } }) =>
          notifications.filter(
            (n) =>
              n.userId === where.userId &&
              (where.readAt === undefined || n.readAt === where.readAt),
          ).length,
      ),
      findUnique: jest.fn(
        async ({ where }: { where: { id: string } }) =>
          notifications.find((n) => n.id === where.id) ?? null,
      ),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = notifications.findIndex((n) => n.id === where.id);
          notifications[idx] = { ...notifications[idx]!, ...data };
          return notifications[idx]!;
        },
      ),
      updateMany: jest.fn(
        async ({
          where,
          data,
        }: {
          where: { userId: string; readAt: null };
          data: Record<string, unknown>;
        }) => {
          let count = 0;
          for (let i = 0; i < notifications.length; i += 1) {
            if (notifications[i]!.userId === where.userId && notifications[i]!.readAt === null) {
              notifications[i] = { ...notifications[i]!, ...data };
              count += 1;
            }
          }
          return { count };
        },
      ),
    },
  };

  return mock;
}

describe('Phase 11: Email Templates, Push & In-App Notification Centre', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createNotificationsTestPrisma>;
  let notificationsService: NotificationsService;
  let sentEmails: SendEmailPayload[];
  let customerToken: string;

  const customerId = '11111111-2222-3333-4444-555555555551';

  beforeAll(async () => {
    prismaMock = createNotificationsTestPrisma();
    sentEmails = [];
    const secret = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
    customerToken = signJwt({ sub: customerId, role: 'CUSTOMER', purpose: 'ACCESS' }, secret, 3600);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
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
    notificationsService = moduleRef.get(NotificationsService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('renders HTML + text email templates for key events', () => {
    const otp = EmailTemplates.otpVerification('123456', 'SIGNUP');
    expect(otp.html).toContain('123456');
    expect(otp.html).toContain('Kobji Dubiye');

    const assign = EmailTemplates.deliveryAssignmentOffer('KD-101', 'Annapurna', '45.00');
    expect(assign.text).toContain('2 minutes');

    const upi = EmailTemplates.orderPaymentUpi(
      'KD-101',
      '218.00',
      'kobjidubiye@upi',
      'upi://pay?pa=kobjidubiye@upi',
    );
    expect(upi.html).toContain('Pay via UPI App');
  });

  it('registers push token, delivers paginated notifications, tracks unread count, and marks read', async () => {
    await request(app.getHttpServer())
      .post('/notifications/push-token')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ token: 'ExponentPushToken[test-device-1]' })
      .expect(201);

    const created = await notificationsService.notifyUser({
      userId: customerId,
      email: 'riya@example.com',
      title: 'Order Delivered',
      body: 'Your order KD-101 has been delivered.',
      html: EmailTemplates.orderStatusUpdate('KD-101', 'DELIVERED').html,
    });
    expect(created.channel).toBe(NotificationChannel.IN_APP);
    expect(sentEmails).toHaveLength(1);

    const unreadRes = await request(app.getHttpServer())
      .get('/notifications/unread-count')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(unreadRes.body.unreadCount).toBe(1);

    const listRes = await request(app.getHttpServer())
      .get('/notifications/my?page=1&limit=10')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    await request(app.getHttpServer())
      .post('/notifications/read-all')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    const afterRead = await request(app.getHttpServer())
      .get('/notifications/unread-count')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(afterRead.body.unreadCount).toBe(0);
  });
});
