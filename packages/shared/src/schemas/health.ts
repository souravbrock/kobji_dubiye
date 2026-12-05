import { z } from 'zod';

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  timestamp: z.string().datetime(),
  timezone: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
