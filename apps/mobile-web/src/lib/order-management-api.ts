import { AdminOrderStatusUpdateInput, VendorOrderStatusUpdateInput } from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function orderRequest<T>(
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

export function listVendorOrdersBucket(
  accessToken: string,
  bucket: 'ALL' | 'PAST' | 'PRESENT' | 'FUTURE',
) {
  return orderRequest<Array<Record<string, unknown>>>(
    `/vendor/orders/manage?bucket=${bucket}`,
    accessToken,
  );
}

export function updateVendorOrderStatus(
  accessToken: string,
  orderId: string,
  input: VendorOrderStatusUpdateInput,
) {
  return orderRequest<Record<string, unknown>>(`/vendor/orders/${orderId}/status`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListAllOrders(
  accessToken: string,
  params: { status?: string; search?: string; groupBy?: 'none' | 'vendor' | 'customer' },
) {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.search) qs.set('search', params.search);
  if (params.groupBy) qs.set('groupBy', params.groupBy);
  return orderRequest<{
    groupBy: string;
    items?: Array<Record<string, unknown>>;
    groups?: Array<{ key: string; label: string; orders: Array<Record<string, unknown>> }>;
  }>(`/admin/orders?${qs.toString()}`, accessToken);
}

export function adminListOrderMonitoring(accessToken: string) {
  return orderRequest<Array<Record<string, unknown>>>('/admin/order-monitoring', accessToken);
}

export function adminUpdateOrderStatus(
  accessToken: string,
  orderId: string,
  input: AdminOrderStatusUpdateInput,
) {
  return orderRequest<Record<string, unknown>>(`/admin/orders/${orderId}/status`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMyOrders(accessToken: string) {
  return orderRequest<Array<Record<string, unknown>>>('/orders/my', accessToken);
}

export function getMyOrderTracking(accessToken: string, orderId: string) {
  return orderRequest<Record<string, unknown>>(`/orders/${orderId}/tracking`, accessToken);
}

export function cancelMyOrder(accessToken: string, orderId: string) {
  return orderRequest<Record<string, unknown>>(`/orders/${orderId}/cancel`, accessToken, {
    method: 'POST',
  });
}
