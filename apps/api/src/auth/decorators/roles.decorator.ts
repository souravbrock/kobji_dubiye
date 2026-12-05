import { SetMetadata } from '@nestjs/common';
import { UserRole } from '@prisma/client';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const REQUIRE_APPROVED_KEY = 'requireApproved';
export const RequireApproved = () => SetMetadata(REQUIRE_APPROVED_KEY, true);
