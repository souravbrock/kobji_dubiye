import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AccountStatus, TicketStatus, UserRole } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../app.module';
import { signJwt } from '../auth/crypto.util';
import { EmailService, SendEmailPayload } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

function createTicketsTestPrisma() {
  let seq = 1;
  const nextId = () => `90000000-0000-0000-0000-${String(seq++).padStart(12, '0')}`;

  const adminId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  const customerId = '11111111-2222-3333-4444-555555555551';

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

  const tickets: Array<Record<string, unknown>> = [];
  const messages: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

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
    ticket: {
      create: jest.fn(
        async ({
          data,
        }: {
          data: Record<string, unknown> & { messages?: { create: Record<string, unknown> } };
        }) => {
          const { messages: msgCreate, ...rest } = data;
          const id = nextId();
          const t = { id, resolvedAt: null, ...rest, createdAt: new Date(), updatedAt: new Date() };
          tickets.push(t);
          if (msgCreate?.create) {
            messages.push({
              id: nextId(),
              ticketId: id,
              ...msgCreate.create,
              createdAt: new Date(),
            });
          }
          return { ...t, messages: messages.filter((m) => m.ticketId === id) };
        },
      ),
      findMany: jest.fn(
        async ({
          where,
        }: {
          where: { createdById?: string; status?: TicketStatus | { not: TicketStatus } };
        }) =>
          tickets
            .filter((t) => {
              if (where.createdById && t.createdById !== where.createdById) return false;
              if (typeof where.status === 'string' && t.status !== where.status) return false;
              if (
                typeof where.status === 'object' &&
                where.status?.not &&
                t.status === where.status.not
              )
                return false;
              return true;
            })
            .map((t) => ({
              ...t,
              createdBy: users.find((u) => u.id === t.createdById),
              messages: messages.filter((m) => m.ticketId === t.id),
            })),
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const t = tickets.find((x) => x.id === where.id);
        if (!t) return null;
        return {
          ...t,
          createdBy: users.find((u) => u.id === t.createdById),
          messages: messages.filter((m) => m.ticketId === t.id),
        };
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const idx = tickets.findIndex((t) => t.id === where.id);
          tickets[idx] = { ...tickets[idx]!, ...data, updatedAt: new Date() };
          return tickets[idx]!;
        },
      ),
    },
    ticketMessage: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const m = { id: nextId(), ...data, createdAt: new Date() };
        messages.push(m);
        return m;
      }),
    },
    auditLog: {
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const l = { id: nextId(), ...data };
        auditLogs.push(l);
        return l;
      }),
    },
    _state: { auditLogs },
  };

  return mock;
}

describe('Phase 10: Support Tickets, Internal Notes & Resolution History', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createTicketsTestPrisma>;
  let sentEmails: SendEmailPayload[];
  let adminToken: string;
  let customerToken: string;

  beforeAll(async () => {
    prismaMock = createTicketsTestPrisma();
    sentEmails = [];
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

  it('creates ticket, hides internal notes from customer, moves resolved ticket to history, and emails customer', async () => {
    // 1. Customer creates ticket
    const createRes = await request(app.getHttpServer())
      .post('/tickets')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        subject: 'Missing sweet in thali',
        category: 'ORDER_ISSUE',
        message: 'Rosogolla was missing from my lunch thali.',
      })
      .expect(201);
    const ticketId = createRes.body.id as string;

    // 2. Customer cannot post internal note (403)
    await request(app.getHttpServer())
      .post(`/tickets/${ticketId}/reply`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ message: 'Sneaky internal note', isInternalNote: true })
      .expect(403);

    // 3. Admin posts internal note + public reply
    await request(app.getHttpServer())
      .post(`/tickets/${ticketId}/reply`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Check with kitchen staff', isInternalNote: true })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/tickets/${ticketId}/reply`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'We are checking with the vendor.', isInternalNote: false })
      .expect(201);

    // Customer sees public reply, NOT internal note
    const custTickets = await request(app.getHttpServer())
      .get('/tickets/my')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(custTickets.body[0].messages).toHaveLength(2);

    // 4. Ongoing has ticket, History is empty
    const ongoingBefore = await request(app.getHttpServer())
      .get('/admin/tickets/ongoing')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(ongoingBefore.body).toHaveLength(1);

    // 5. Admin resolves ticket -> moves to History, audit logged, customer emailed
    await request(app.getHttpServer())
      .post(`/admin/tickets/${ticketId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'RESOLVED', note: 'Refund processed.' })
      .expect(201);

    const ongoingAfter = await request(app.getHttpServer())
      .get('/admin/tickets/ongoing')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(ongoingAfter.body).toHaveLength(0);

    const historyAfter = await request(app.getHttpServer())
      .get('/admin/tickets/history')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(historyAfter.body).toHaveLength(1);
    expect(historyAfter.body[0].messages.length).toBeGreaterThanOrEqual(3);
    expect(prismaMock._state.auditLogs).toHaveLength(1);
    expect(sentEmails.some((e) => e.subject.includes('RESOLVED'))).toBe(true);
  });
});
