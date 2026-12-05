import {
  ChangeRequestDecisionInput,
  ServiceZoneInput,
  UpdateSystemConfigInput,
  VendorChangeRequestInput,
  VendorDecisionInput,
  VendorOnboardingInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function apiRequest<T>(
  path: string,
  accessToken: string,
  options: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers ?? {}),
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

export function uploadDocument(
  accessToken: string,
  fileName: string,
  mimeType = 'application/pdf',
) {
  return apiRequest<{ fileUrl: string; key: string }>('/storage/upload-document', accessToken, {
    method: 'POST',
    body: JSON.stringify({ fileName, mimeType, folder: 'vendor-docs' }),
  });
}

export function getMyVendorProfile(accessToken: string) {
  return apiRequest<{ vendor: Record<string, unknown> | null }>('/vendors/me', accessToken);
}

export function submitVendorOnboarding(accessToken: string, input: VendorOnboardingInput) {
  return apiRequest<Record<string, unknown>>('/vendors/me/onboarding', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMyVendorChangeRequests(accessToken: string) {
  return apiRequest<Array<Record<string, unknown>>>('/vendors/me/change-requests', accessToken);
}

export function submitVendorChangeRequest(accessToken: string, input: VendorChangeRequestInput) {
  return apiRequest<Record<string, unknown>>('/vendors/me/change-requests', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListVendors(accessToken: string, status: string) {
  return apiRequest<{ items: Array<Record<string, unknown>> }>(
    `/admin/vendors?status=${encodeURIComponent(status)}&limit=50`,
    accessToken,
  );
}

export function adminDecideVendor(
  accessToken: string,
  vendorId: string,
  input: VendorDecisionInput,
) {
  return apiRequest<Record<string, unknown>>(`/admin/vendors/${vendorId}/decision`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListChangeRequests(accessToken: string) {
  return apiRequest<Array<Record<string, unknown>>>('/admin/change-requests', accessToken);
}

export function adminDecideChangeRequest(
  accessToken: string,
  changeRequestId: string,
  input: ChangeRequestDecisionInput,
) {
  return apiRequest<Record<string, unknown>>(
    `/admin/change-requests/${changeRequestId}/decision`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function adminGetSettings(accessToken: string) {
  return apiRequest<{
    config: Record<string, unknown> | null;
    serviceZones: Array<Record<string, unknown>>;
    deliveryFeeRules: Array<Record<string, unknown>>;
  }>('/admin/settings', accessToken);
}

export function adminUpdateConfig(accessToken: string, input: UpdateSystemConfigInput) {
  return apiRequest<Record<string, unknown>>('/admin/settings/config', accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function adminCreateServiceZone(accessToken: string, input: ServiceZoneInput) {
  return apiRequest<Record<string, unknown>>('/admin/settings/service-zones', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
