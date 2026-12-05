import { AdminTicketStatusInput, CreateTicketInput, ReplyTicketInput } from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function ticketRequest<T>(
  path: string,
  accessToken: string,
  options: { method?: string; body?: string } = {},
): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const data = (await response.json()) as Record<string, unknown>;
  if (!response.ok) {
    const msg = Array.isArray(data.message)
      ? data.message.join(', ')
      : typeof data.message === 'string'
        ? data.message
        : `Request failed (${response.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export function createSupportTicket(accessToken: string, input: CreateTicketInput) {
  return ticketRequest<Record<string, unknown>>('/tickets', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMySupportTickets(accessToken: string) {
  return ticketRequest<Array<Record<string, unknown>>>('/tickets/my', accessToken);
}

export function replyToSupportTicket(
  accessToken: string,
  ticketId: string,
  input: ReplyTicketInput,
) {
  return ticketRequest<Record<string, unknown>>(`/tickets/${ticketId}/reply`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListOngoingTickets(accessToken: string) {
  return ticketRequest<Array<Record<string, unknown>>>('/admin/tickets/ongoing', accessToken);
}

export function adminListTicketHistory(accessToken: string) {
  return ticketRequest<Array<Record<string, unknown>>>('/admin/tickets/history', accessToken);
}

export function adminUpdateTicketStatus(
  accessToken: string,
  ticketId: string,
  input: AdminTicketStatusInput,
) {
  return ticketRequest<Record<string, unknown>>(`/admin/tickets/${ticketId}/status`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
