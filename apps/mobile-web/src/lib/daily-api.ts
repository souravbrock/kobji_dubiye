import {
  AdminDailyStatusInput,
  CreateDailySubscriptionInput,
  UpdateDailyCellsInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function dailyRequest<T>(
  path: string,
  accessToken?: string,
  options: { method?: string; body?: string } = {},
): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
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

export interface DailyVendorOption {
  vendorId: string;
  vendorName: string;
  menus: Array<{
    menuId: string;
    mealType: 'BREAKFAST' | 'LUNCH' | 'DINNER';
    label: string | null;
    customerPricePaise: number;
  }>;
}

export function listDailyVendorOptions(lat: number, lng: number) {
  return dailyRequest<DailyVendorOption[]>(`/daily/vendor-options?lat=${lat}&lng=${lng}`);
}

export function listMyDailySubscriptions(accessToken: string) {
  return dailyRequest<Array<Record<string, unknown>>>('/daily/subscriptions/my', accessToken);
}

export function createDailySubscription(accessToken: string, input: CreateDailySubscriptionInput) {
  return dailyRequest<{
    subscription: Record<string, unknown>;
    payment: Record<string, unknown>;
  }>('/daily/subscriptions', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateDailyCells(
  accessToken: string,
  subscriptionId: string,
  input: UpdateDailyCellsInput,
) {
  return dailyRequest<Record<string, unknown>>(
    `/daily/subscriptions/${subscriptionId}/cells`,
    accessToken,
    { method: 'PATCH', body: JSON.stringify(input) },
  );
}

export function skipDailyPlan(accessToken: string, planId: string) {
  return dailyRequest<Record<string, unknown>>(`/daily/plans/${planId}/skip`, accessToken, {
    method: 'POST',
  });
}

export function adminListDailySubscriptions(accessToken: string) {
  return dailyRequest<Array<Record<string, unknown>>>('/admin/daily/subscriptions', accessToken);
}

export function adminUpdateDailyStatus(
  accessToken: string,
  subscriptionId: string,
  input: AdminDailyStatusInput,
) {
  return dailyRequest<Record<string, unknown>>(
    `/admin/daily/subscriptions/${subscriptionId}/status`,
    accessToken,
    { method: 'POST', body: JSON.stringify(input) },
  );
}
