import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatus, UserRole } from '@prisma/client';
import { AuthUserSummary } from '@kobji/shared';
import { REQUIRE_APPROVED_KEY, ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requireApproved = this.reflector.getAllAndOverride<boolean>(REQUIRE_APPROVED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<{ user?: AuthUserSummary }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('Access denied');
    }

    if (
      requiredRoles &&
      requiredRoles.length > 0 &&
      !requiredRoles.includes(user.role as UserRole)
    ) {
      throw new ForbiddenException('You do not have permission for this resource');
    }

    if (requireApproved && user.status !== AccountStatus.APPROVED) {
      throw new ForbiddenException(
        `Account status is ${user.status}. Approval is required to access this resource.`,
      );
    }

    return true;
  }
}
