import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUserSummary } from '@kobji/shared';

export const CurrentUser = createParamDecorator(
  (data: keyof AuthUserSummary | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user: AuthUserSummary }>();
    return data ? request.user[data] : request.user;
  },
);
