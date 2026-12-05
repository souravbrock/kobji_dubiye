import {
  AdvanceDeliveryInput,
  AssignAgentInput,
  LocationPingInput,
  RespondAssignmentInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function deliveryRequest<T>(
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

export function toggleAgentOnline(accessToken: string, isOnline: boolean) {
  return deliveryRequest<Record<string, unknown>>('/delivery-agents/me/online', accessToken, {
    method: 'POST',
    body: JSON.stringify({ isOnline }),
  });
}

export function grantLocationConsent(accessToken: string) {
  return deliveryRequest<Record<string, unknown>>('/delivery/location-consent', accessToken, {
    method: 'POST',
  });
}

export function sendLocationPing(accessToken: string, input: LocationPingInput) {
  return deliveryRequest<Record<string, unknown>>('/delivery/location-ping', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMyAssignments(accessToken: string) {
  return deliveryRequest<Array<Record<string, unknown>>>('/delivery/my-assignments', accessToken);
}

export function respondToAssignment(
  accessToken: string,
  assignmentId: string,
  input: RespondAssignmentInput,
) {
  return deliveryRequest<Record<string, unknown>>(
    `/delivery/assignments/${assignmentId}/respond`,
    accessToken,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function advanceDelivery(
  accessToken: string,
  assignmentId: string,
  input: AdvanceDeliveryInput,
) {
  return deliveryRequest<Record<string, unknown>>(
    `/delivery/assignments/${assignmentId}/advance`,
    accessToken,
    { method: 'POST', body: JSON.stringify(input) },
  );
}

export function initiateMaskedCall(
  accessToken: string,
  assignmentId: string,
  target: 'VENDOR' | 'CUSTOMER',
) {
  return deliveryRequest<{ maskedDisplayNumber: string }>(
    `/delivery/assignments/${assignmentId}/call/${target}`,
    accessToken,
    { method: 'POST' },
  );
}

export function getDeliveryHistory(accessToken: string) {
  return deliveryRequest<Array<Record<string, unknown>>>('/delivery/history', accessToken);
}

export function getDeliveryEarnings(accessToken: string) {
  return deliveryRequest<{
    employmentType: string;
    note: string;
    dailyTotalPaise: number;
    weeklyTotalPaise: number;
    earnings: Array<Record<string, unknown>>;
  }>('/delivery/earnings', accessToken);
}

export function adminAssignAgent(accessToken: string, orderId: string, input: AssignAgentInput) {
  return deliveryRequest<Record<string, unknown>>(
    `/admin/orders/${orderId}/assign-agent`,
    accessToken,
    { method: 'POST', body: JSON.stringify(input) },
  );
}
