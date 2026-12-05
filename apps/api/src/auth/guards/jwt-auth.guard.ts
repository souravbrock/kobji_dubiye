import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthUserSummary } from '@kobji/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { verifyJwt } from '../crypto.util';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUserSummary;
    }>();

    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const secret = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';
    const payload = verifyJwt(token, secret);
    if (!payload || payload.purpose !== 'ACCESS') {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    request.user = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      statusReason: user.statusReason,
      isEmailVerified: user.isEmailVerified,
      timezone: user.timezone,
    };

    return true;
  }
}
