import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUserSummary } from '@kobji/shared';

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUserSummary => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUserSummary }>();
    return request.user;
  },
);
