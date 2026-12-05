import {
  AddToCartInput,
  AdminPaymentDecisionInput,
  CheckoutAdhocInput,
  MarkPaymentPaidInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function requestJson<T>(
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

export interface ThaliGroup {
  vendorId: string;
  vendorName: string;
  availableThaliCount: number;
  thalis: Array<{
    id: string;
    name: string;
    description: string | null;
    photoUrl: string | null;
    itemsSummary: string[];
    customerPricePaise: number;
    availableQty: number;
  }>;
}

export function listGroupedThalis(lat: number, lng: number) {
  return requestJson<ThaliGroup[]>(`/adhoc/thalis?lat=${lat}&lng=${lng}`);
}

export function getCart(accessToken: string) {
  return requestJson<{
    items: Array<{
      id: string;
      thaliId: string;
      thaliName: string;
      vendorName: string;
      quantity: number;
      unitPricePaise: number;
      lineTotalPaise: number;
    }>;
    subtotalPaise: number;
    deliveryFeePaise: number;
    totalPaise: number;
  }>('/cart', accessToken);
}

export function addToCart(accessToken: string, input: AddToCartInput) {
  return requestJson('/cart/items', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function checkoutAdhoc(accessToken: string, input: CheckoutAdhocInput) {
  return requestJson<{
    order: Record<string, unknown>;
    payment: Record<string, unknown>;
  }>('/orders/adhoc/checkout', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function markPaymentPaid(
  accessToken: string,
  paymentId: string,
  input: MarkPaymentPaidInput,
) {
  return requestJson<Record<string, unknown>>(`/payments/${paymentId}/mark-paid`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListPayments(accessToken: string, status = 'ALL') {
  return requestJson<Array<Record<string, unknown>>>(
    `/admin/payments?status=${encodeURIComponent(status)}`,
    accessToken,
  );
}

export function adminDecidePayment(
  accessToken: string,
  paymentId: string,
  input: AdminPaymentDecisionInput,
) {
  return requestJson<Record<string, unknown>>(
    `/admin/payments/${paymentId}/decision`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}
