import { z } from 'zod';

export const SERVICE_ZONE_TYPES = ['RADIUS', 'POLYGON'] as const;

export const serviceZoneSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(2).max(120),
  type: z.enum(SERVICE_ZONE_TYPES).default('RADIUS'),
  centerLat: z.number().min(-90).max(90),
  centerLng: z.number().min(-180).max(180),
  radiusMeters: z.number().positive().optional(),
  // Reserved for future GeoJSON polygon support
  polygonGeoJson: z.unknown().optional(),
  isActive: z.boolean().default(true),
});

export type ServiceZoneInput = z.infer<typeof serviceZoneSchema>;
