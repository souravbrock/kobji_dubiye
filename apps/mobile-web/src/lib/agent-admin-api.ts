import { AgentChangeRequestInput, AgentDecisionInput, AgentOnboardingInput } from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function agentRequest<T>(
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

export function getMyAgentProfile(accessToken: string) {
  return agentRequest<{ agent: Record<string, unknown> | null }>(
    '/delivery-agents/me',
    accessToken,
  );
}

export function submitAgentOnboarding(accessToken: string, input: AgentOnboardingInput) {
  return agentRequest<Record<string, unknown>>('/delivery-agents/me/onboarding', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function submitAgentChangeRequest(accessToken: string, input: AgentChangeRequestInput) {
  return agentRequest<Record<string, unknown>>('/delivery-agents/me/change-requests', accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminListAgents(accessToken: string, status: string) {
  return agentRequest<Array<Record<string, unknown>>>(
    `/admin/agents?status=${encodeURIComponent(status)}`,
    accessToken,
  );
}

export function adminGetAgentSignedDocuments(accessToken: string, agentId: string) {
  return agentRequest<Array<Record<string, unknown>>>(
    `/admin/agents/${agentId}/documents`,
    accessToken,
  );
}

export function adminDecideAgent(accessToken: string, agentId: string, input: AgentDecisionInput) {
  return agentRequest<Record<string, unknown>>(`/admin/agents/${agentId}/decision`, accessToken, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminSendAgentExpiryReminder(accessToken: string, agentId: string) {
  return agentRequest<{ sent: boolean }>(
    `/admin/agents/${agentId}/send-expiry-reminder`,
    accessToken,
    { method: 'POST' },
  );
}
