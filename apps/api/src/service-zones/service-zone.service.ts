import { BadRequestException, Injectable } from '@nestjs/common';
import { ServiceZone, ServiceZoneType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const earthRadiusMeters = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusMeters * c;
}

@Injectable()
export class ServiceZoneService {
  constructor(private readonly prisma: PrismaService) {}

  isPointInsideZone(zone: ServiceZone, latitude: number, longitude: number): boolean {
    if (!zone.isActive) return false;
    if (zone.type === ServiceZoneType.RADIUS && zone.radiusMeters !== null) {
      const distance = haversineDistanceMeters(zone.centerLat, zone.centerLng, latitude, longitude);
      return distance <= zone.radiusMeters;
    }
    return false;
  }

  async findActiveZoneOrThrow(latitude: number, longitude: number): Promise<ServiceZone> {
    const activeZones = await this.prisma.serviceZone.findMany({
      where: { isActive: true },
    });

    const match = activeZones.find((zone) => this.isPointInsideZone(zone, latitude, longitude));
    if (!match) {
      throw new BadRequestException(
        'Selected address is outside our active service zones. Currently serving Shukhobrishti, New Town, Kolkata.',
      );
    }
    return match;
  }
}
