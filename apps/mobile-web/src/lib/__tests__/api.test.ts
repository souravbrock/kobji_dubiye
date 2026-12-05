import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TIMEZONE } from '@kobji/shared';
import { fetchApiHealth } from '../api';

describe('fetchApiHealth', () => {
  it('parses a valid /health payload', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 'ok',
        service: 'api',
        timestamp: '2026-12-05T08:00:00.000Z',
        timezone: DEFAULT_TIMEZONE,
      }),
    }) as unknown as typeof fetch;

    const result = await fetchApiHealth(mockFetch, 'http://localhost:3001');
    expect(result.status).toBe('ok');
    expect(result.timezone).toBe('Asia/Kolkata');
  });

  it('throws on non-ok HTTP status', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }) as unknown as typeof fetch;

    await expect(fetchApiHealth(mockFetch, 'http://localhost:3001')).rejects.toThrow(
      'Health check failed with status 503',
    );
  });
});
