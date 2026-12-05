import { HealthResponse, healthResponseSchema } from '@kobji/shared';

export function getApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001';
}

export async function fetchApiHealth(
  fetchImpl: typeof fetch = fetch,
  baseUrl: string = getApiBaseUrl(),
): Promise<HealthResponse> {
  const response = await fetchImpl(`${baseUrl}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  const json: unknown = await response.json();
  return healthResponseSchema.parse(json);
}
