import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { OnboardingService, OnboardingDto, BrandingDto, PaymentSetupDto } from './onboarding.service';

@Controller('onboarding')
@ApiTags('onboarding')
export class OnboardingController {
  constructor(private readonly onboardingService: OnboardingService) {}

  @Post('start')
  @ApiOperation({ summary: 'Start onboarding flow' })
  @ApiResponse({ status: 201, description: 'Onboarding started' })
  async startOnboarding(@Body() dto: OnboardingDto) {
    return this.onboardingService.startOnboarding(dto);
  }

  @Post(':tenantId/verify-email')
  @ApiOperation({ summary: 'Verify email address' })
  @ApiResponse({ status: 200, description: 'Email verified' })
  async verifyEmail(
    @Param('tenantId') tenantId: string,
    @Query('token') token: string,
  ) {
    return this.onboardingService.verifyEmail(tenantId, token);
  }

  @Post(':tenantId/branding')
  @ApiOperation({ summary: 'Configure branding' })
  @ApiResponse({ status: 200, description: 'Branding configured' })
  async configureBranding(
    @Param('tenantId') tenantId: string,
    @Body() dto: BrandingDto,
  ) {
    return this.onboardingService.configureBranding(tenantId, dto);
  }

  @Post(':tenantId/payment')
  @ApiOperation({ summary: 'Setup payment method' })
  @ApiResponse({ status: 200, description: 'Payment configured' })
  async setupPayment(
    @Param('tenantId') tenantId: string,
    @Body() dto: PaymentSetupDto,
  ) {
    return this.onboardingService.setupPayment(tenantId, dto);
  }

  @Post(':tenantId/skip-payment')
  @ApiOperation({ summary: 'Skip payment setup (for free tier/trial)' })
  @ApiResponse({ status: 200, description: 'Payment skipped' })
  async skipPayment(@Param('tenantId') tenantId: string) {
    return this.onboardingService.skipPayment(tenantId);
  }

  @Post(':tenantId/complete')
  @ApiOperation({ summary: 'Complete onboarding and start provisioning' })
  @ApiResponse({ status: 200, description: 'Onboarding completed' })
  async completeOnboarding(@Param('tenantId') tenantId: string) {
    return this.onboardingService.completeOnboarding(tenantId);
  }

  @Get(':tenantId/status')
  @ApiOperation({ summary: 'Get onboarding status' })
  @ApiResponse({ status: 200, description: 'Onboarding status' })
  async getOnboardingStatus(@Param('tenantId') tenantId: string) {
    return this.onboardingService.getOnboardingStatus(tenantId);
  }
}
