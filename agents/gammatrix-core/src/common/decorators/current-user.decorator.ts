import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * CurrentUser decorator extracts the authenticated user from the request.
 * Works with JWT auth - the user object is set by JwtStrategy.validate()
 *
 * @example
 * @Get('me')
 * @UseGuards(JwtAuthGuard)
 * async getMyProfile(@CurrentUser() user: any) {
 *   return user;
 * }
 */
export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;

    // If data is specified, return that specific property
    if (data) {
      return user?.[data];
    }

    return user;
  },
);
