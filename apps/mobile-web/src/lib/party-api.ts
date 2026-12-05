import {
  AdminPartyBoundsInput,
  CreatePartyEventInput,
  EditPartyEventInput,
  PlacePartyBidInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function partyRequest<T>(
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

export function listMyPartyEvents(accessToken: string) {
  return partyRequest<Array<Record<string, unknown>>>('/party/events/my', accessToken);
}

export function createPartyEvent(accessToken: string, input: CreatePartyEventInput) {
  return partyRequest<Record<string, unknown>>('/party/events', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function editPartyEvent(accessToken: string, eventId: string, input: EditPartyEventInput) {
  return partyRequest<Record<string, unknown>>(`/party/events/${eventId}`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listOpenPartyForVendor(accessToken: string) {
  return partyRequest<Array<Record<string, unknown>>>('/vendor/party/open', accessToken);
}

export function placeVendorPartyBid(
  accessToken: string,
  eventId: string,
  input: PlacePartyBidInput,
) {
  return partyRequest<Record<string, unknown>>(`/vendor/party/${eventId}/bid`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListPartyEvents(accessToken: string) {
  return partyRequest<Array<Record<string, unknown>>>('/admin/party/events', accessToken);
}

export function adminClosePartyAuction(accessToken: string, eventId: string) {
  return partyRequest<Record<string, unknown>>(`/admin/party/${eventId}/close`, accessToken, {
    method: 'POST',
  });
}

export function adminAwardNextParty(accessToken: string, eventId: string) {
  return partyRequest<Record<string, unknown>>(`/admin/party/${eventId}/award-next`, accessToken, {
    method: 'POST',
  });
}

export function adminUpdatePartyBounds(
  accessToken: string,
  eventId: string,
  input: AdminPartyBoundsInput,
) {
  return partyRequest<Record<string, unknown>>(`/admin/party/${eventId}/bounds`, accessToken, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function adminCancelParty(accessToken: string, eventId: string) {
  return partyRequest<Record<string, unknown>>(`/admin/party/${eventId}/cancel`, accessToken, {
    method: 'POST',
  });
}
