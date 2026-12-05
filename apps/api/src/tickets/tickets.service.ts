import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { TicketStatus, UserRole } from '@prisma/client';
import { AdminTicketStatusInput, CreateTicketInput, ReplyTicketInput } from '@kobji/shared';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { PrismaService } from '../prisma/prisma.service';

const INTERNAL_NOTE_PREFIX = '[INTERNAL NOTE] ';

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
  ) {}

  private sanitizeForNonAdmin<
    T extends { messages: Array<{ message: string; [key: string]: unknown }> },
  >(ticket: T): T {
    return {
      ...ticket,
      messages: ticket.messages.filter((m) => !m.message.startsWith(INTERNAL_NOTE_PREFIX)),
    };
  }

  async createTicket(userId: string, input: CreateTicketInput) {
    const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}`;
    return this.prisma.ticket.create({
      data: {
        ticketNumber,
        createdById: userId,
        orderId: input.orderId ?? null,
        subject: input.subject,
        category: input.category,
        status: TicketStatus.YET_TO_RESOLVE,
        messages: {
          create: {
            senderId: userId,
            message: input.message,
            attachmentUrl: input.attachmentUrl ?? null,
          },
        },
      },
      include: { messages: true },
    });
  }

  async listMyTickets(userId: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: { createdById: userId },
      include: {
        messages: {
          include: { sender: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return tickets.map((t) => this.sanitizeForNonAdmin(t));
  }

  async getTicketById(ticketId: string, userId: string, role: UserRole) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true, role: true } },
        messages: {
          include: { sender: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    if (role !== UserRole.ADMIN && ticket.createdById !== userId) {
      throw new ForbiddenException('Access denied');
    }
    return role === UserRole.ADMIN ? ticket : this.sanitizeForNonAdmin(ticket);
  }

  async replyToTicket(ticketId: string, userId: string, role: UserRole, input: ReplyTicketInput) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { createdBy: true },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    if (role !== UserRole.ADMIN && ticket.createdById !== userId) {
      throw new ForbiddenException('Access denied');
    }
    if (input.isInternalNote && role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can post internal notes');
    }

    const body = input.isInternalNote ? `${INTERNAL_NOTE_PREFIX}${input.message}` : input.message;
    const msg = await this.prisma.ticketMessage.create({
      data: {
        ticketId,
        senderId: userId,
        message: body,
        attachmentUrl: input.attachmentUrl ?? null,
      },
    });

    if (role === UserRole.ADMIN && !input.isInternalNote) {
      await this.emailService.sendEmail({
        to: ticket.createdBy.email,
        subject: `Kobji Dubiye — Reply on Ticket ${ticket.ticketNumber}`,
        text: `Support replied on your ticket "${ticket.subject}": ${input.message}`,
      });
    }

    return msg;
  }

  adminListOngoing() {
    return this.prisma.ticket.findMany({
      where: { status: { not: TicketStatus.RESOLVED } },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true, role: true } },
        messages: {
          include: { sender: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  adminListHistory() {
    return this.prisma.ticket.findMany({
      where: { status: TicketStatus.RESOLVED },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true, role: true } },
        messages: {
          include: { sender: { select: { id: true, fullName: true, role: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { resolvedAt: 'desc' },
    });
  }

  async adminUpdateStatus(ticketId: string, adminId: string, input: AdminTicketStatusInput) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { createdBy: true },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');

    const beforeStatus = ticket.status;
    const nextStatus = input.status as TicketStatus;

    const updated = await this.prisma.ticket.update({
      where: { id: ticketId },
      data: {
        status: nextStatus,
        assignedToId: adminId,
        resolvedAt: nextStatus === TicketStatus.RESOLVED ? new Date() : null,
      },
    });

    if (input.note?.trim()) {
      await this.prisma.ticketMessage.create({
        data: {
          ticketId,
          senderId: adminId,
          message: input.note.trim(),
        },
      });
    }

    await this.auditService.log({
      actorId: adminId,
      action: 'TICKET_STATUS_UPDATED',
      entityType: 'Ticket',
      entityId: ticketId,
      beforeState: { status: beforeStatus },
      afterState: { status: nextStatus },
    });

    await this.emailService.sendEmail({
      to: ticket.createdBy.email,
      subject: `Kobji Dubiye — Ticket ${ticket.ticketNumber} is ${nextStatus.replace(/_/g, ' ')}`,
      text: `Your support ticket "${ticket.subject}" (${ticket.ticketNumber}) is now ${nextStatus.replace(/_/g, ' ')}.${
        input.note ? ` Note: ${input.note}` : ''
      }`,
    });

    return updated;
  }
}
