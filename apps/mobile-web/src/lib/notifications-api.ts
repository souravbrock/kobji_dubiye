import { PaginatedResult } from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function notifRequest<T>(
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

export function listMyNotifications(accessToken: string, page = 1, limit = 10) {
  return notifRequest<PaginatedResult<Record<string, unknown>>>(
    `/notifications/my?page=${page}&limit=${limit}`,
    accessToken,
  );
}

export function getUnreadNotificationCount(accessToken: string) {
  return notifRequest<{ unreadCount: number }>('/notifications/unread-count', accessToken);
}

export function markNotificationRead(accessToken: string, id: string) {
  return notifRequest<Record<string, unknown>>(`/notifications/${id}/read`, accessToken, {
    method: 'POST',
  });
}

export function markAllNotificationsRead(accessToken: string) {
  return notifRequest<{ markedCount: number }>('/notifications/read-all', accessToken, {
    method: 'POST',
  });
}

export function registerPushToken(accessToken: string, token: string) {
  return notifRequest<{ registered: boolean }>('/notifications/push-token', accessToken, {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}
