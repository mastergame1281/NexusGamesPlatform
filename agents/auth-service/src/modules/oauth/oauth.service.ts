import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { TokenService } from '../token/token.service';

export interface SocialUser {
  googleId?: string;
  facebookId?: string;
  email: string;
  name: string;
  picture?: string;
  provider: 'google' | 'facebook' | 'saml';
}

@Injectable()
export class OauthService {
  private readonly logger = new Logger(OauthService.name);

  constructor(private readonly tokenService: TokenService) {}

  /**
   * Handle social login callback
   * This is called after successful OAuth verification
   * Returns JWT tokens for the user
   */
  async handleSocialLogin(
    socialUser: SocialUser,
    tenantId: string = 'default',
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    // In a real implementation, you would:
    // 1. Check if user exists in database by social ID or email
    // 2. If not exists, create new user account
    // 3. Link social account to existing user if needed
    // 4. Generate JWT tokens

    // For now, we'll create a basic payload
    // NOTE: This should be replaced with actual user lookup/creation logic
    const userId = socialUser.googleId || socialUser.facebookId || socialUser.email;

    const tokens = await this.tokenService.issueTokens({
      sub: userId,
      email: socialUser.email,
      type: 'player',
      tenantId,
      roles: ['player'],
    });

    this.logger.log(
      `Social login successful for ${socialUser.email} via ${socialUser.provider}`,
    );

    return tokens;
  }

  /**
   * Link social account to existing user
   */
  async linkSocialAccount(userId: string, socialUser: SocialUser): Promise<void> {
    // TODO: Implement database logic to link social account
    // This would store the social provider ID against the existing user record

    this.logger.log(
      `Social account ${socialUser.provider} linked to user ${userId}`,
    );
  }

  /**
   * Unlink social account
   */
  async unlinkSocialAccount(userId: string, provider: string): Promise<void> {
    // TODO: Implement database logic to unlink social account

    this.logger.log(`Social account ${provider} unlinked from user ${userId}`);
  }
}
