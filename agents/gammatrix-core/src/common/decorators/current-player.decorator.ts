import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * CurrentPlayer decorator extracts the authenticated player from the request.
 * Specifically designed for player-focused controllers.
 * Works with JWT auth - the user object is set by JwtStrategy.validate()
 *
 * @example
 * @Get('my-limits')
 * @UseGuards(JwtAuthGuard)
 * async getMyLimits(@CurrentPlayer('sub') playerId: string) {
 *   return this.limitsService.getPlayerLimits(playerId);
 * }
 */
export const CurrentPlayer = createParamDecorator(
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

/**
 * Player payload interface for type safety
 */
export interface PlayerPayload {
  sub: string; // Player ID
  email: string;
  tenantId: string;
  type?: string;
  roles?: string[];
}
