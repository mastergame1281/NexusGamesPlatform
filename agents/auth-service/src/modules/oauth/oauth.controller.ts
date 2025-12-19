import {
  Controller,
  Get,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { OauthService, SocialUser } from './oauth.service';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('OAuth')
@Controller('auth/oauth')
export class OauthController {
  constructor(private readonly oauthService: OauthService) {}

  // ==================== GOOGLE OAUTH ====================

  @Get('google')
  @Public()
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Initiate Google OAuth flow' })
  async googleAuth(): Promise<void> {
    // Passport handles redirect to Google
  }

  @Get('google/callback')
  @Public()
  @UseGuards(AuthGuard('google'))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Google OAuth callback' })
  async googleAuthCallback(
    @Req() req: Request & { user: SocialUser },
    @Res() res: Response,
  ): Promise<void> {
    const tokens = await this.oauthService.handleSocialLogin(req.user);

    // Redirect to frontend with tokens (or set cookies)
    const redirectUrl = `${process.env.FRONTEND_URL}/auth/callback?accessToken=${tokens.accessToken}&refreshToken=${tokens.refreshToken}`;
    res.redirect(redirectUrl);
  }

  // ==================== FACEBOOK OAUTH ====================

  @Get('facebook')
  @Public()
  @UseGuards(AuthGuard('facebook'))
  @ApiOperation({ summary: 'Initiate Facebook OAuth flow' })
  async facebookAuth(): Promise<void> {
    // Passport handles redirect to Facebook
  }

  @Get('facebook/callback')
  @Public()
  @UseGuards(AuthGuard('facebook'))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Facebook OAuth callback' })
  async facebookAuthCallback(
    @Req() req: Request & { user: SocialUser },
    @Res() res: Response,
  ): Promise<void> {
    const tokens = await this.oauthService.handleSocialLogin(req.user);

    const redirectUrl = `${process.env.FRONTEND_URL}/auth/callback?accessToken=${tokens.accessToken}&refreshToken=${tokens.refreshToken}`;
    res.redirect(redirectUrl);
  }

  // ==================== SAML SSO ====================

  @Get('saml')
  @Public()
  @UseGuards(AuthGuard('saml'))
  @ApiOperation({ summary: 'Initiate SAML SSO flow' })
  async samlAuth(): Promise<void> {
    // Passport handles redirect to SAML IdP
  }

  @Get('saml/callback')
  @Public()
  @UseGuards(AuthGuard('saml'))
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'SAML SSO callback' })
  async samlAuthCallback(
    @Req() req: Request & { user: SocialUser },
    @Res() res: Response,
  ): Promise<void> {
    const tokens = await this.oauthService.handleSocialLogin(req.user);

    const redirectUrl = `${process.env.ADMIN_FRONTEND_URL}/auth/callback?accessToken=${tokens.accessToken}&refreshToken=${tokens.refreshToken}`;
    res.redirect(redirectUrl);
  }
}
