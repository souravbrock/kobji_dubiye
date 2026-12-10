import {
  AuthTokenResponse,
  AuthUserSummary,
  ForgotPasswordInput,
  LoginInput,
  ResetPasswordInput,
  SendSignupOtpInput,
  SetPasswordInput,
  VerifySignupOtpInput,
} from '@kobji/shared';
import { getApiBaseUrl } from './api';

async function postJson<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body),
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

export function sendSignupOtp(input: SendSignupOtpInput) {
  return postJson<{ message: string; email: string }>('/auth/signup/send-otp', input);
}

export function verifySignupOtp(input: VerifySignupOtpInput) {
  return postJson<{ setupToken: string }>('/auth/signup/verify-otp', input);
}

export function setPassword(input: SetPasswordInput) {
  return postJson<AuthTokenResponse>('/auth/set-password', input);
}

export function loginWithPassword(input: LoginInput) {
  return postJson<AuthTokenResponse>('/auth/login', input);
}

export function forgotPassword(input: ForgotPasswordInput) {
  return postJson<{ message: string }>('/auth/forgot-password', input);
}

export function resetPassword(input: ResetPasswordInput) {
  return postJson<{ message: string }>('/auth/reset-password', input);
}

export function logoutSession(refreshToken: string) {
  return postJson<{ message: string }>('/auth/logout', { refreshToken });
}

export function refreshSession(refreshToken: string) {
  return postJson<AuthTokenResponse>('/auth/refresh', { refreshToken });
}

export async function fetchMe(accessToken: string): Promise<AuthUserSummary> {
  const response = await fetch(`${getApiBaseUrl()}/auth/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error('Session expired');
  }
  return (await response.json()) as AuthUserSummary;
}
