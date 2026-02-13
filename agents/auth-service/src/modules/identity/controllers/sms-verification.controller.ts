import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';
import { Request } from 'express';

import { SmsVerificationService } from '../services/sms-verification.service';
import { UserRepository } from '../repositories/user.repository';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { Public } from '../../../common/decorators/public.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

class SendSmsVerificationDto {
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/, {
    message: 'Phone number must be in E.164 format (e.g., +1234567890)',
  })
  phoneNumber: string;
}

class VerifySmsDto {
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/, {
    message: 'Phone number must be in E.164 format (e.g., +1234567890)',
  })
  phoneNumber: string;

  @IsString()
  @Length(6, 6)
  code: string;
}

@ApiTags('Auth')
@Controller('auth')
export class SmsVerificationController {
  constructor(
    private readonly smsVerificationService: SmsVerificationService,
    private readonly userRepository: UserRepository,
  ) {}

  /**
   * Send SMS verification OTP
   * POST /auth/sms/send-verification
   */
  @Post('sms/send-verification')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send SMS verification OTP' })
  async sendSmsVerification(
    @Body() dto: SendSmsVerificationDto,
    @Req() req: Request,
  ) {
    const tenantId = (req.headers['x-tenant-id'] as string) || 'default';

    // Find user by phone number
    const user = await this.userRepository.findByPhoneNumber(dto.phoneNumber, tenantId);
    if (!user) {
      // Don't reveal if phone exists - return generic success
      return {
        success: true,
        message: 'If the phone number is registered, a verification code has been sent',
      };
    }

    if ((user as any).phoneVerified) {
      throw new BadRequestException('Phone number is already verified');
    }

    return this.smsVerificationService.sendVerificationOtp(
      user.id,
      dto.phoneNumber,
      tenantId,
    );
  }

  /**
   * Verify SMS OTP code
   * POST /auth/sms/verify
   */
  @Post('sms/verify')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify phone number with OTP code' })
  async verifySms(
    @Body() dto: VerifySmsDto,
    @Req() req: Request,
  ) {
    const tenantId = (req.headers['x-tenant-id'] as string) || 'default';
    return this.smsVerificationService.verifyOtp(dto.phoneNumber, dto.code, tenantId);
  }

  /**
   * Resend SMS verification (authenticated)
   * POST /auth/sms/resend-verification
   */
  @Post('sms/resend-verification')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend verification SMS (authenticated)' })
  async resendSmsVerification(@CurrentUser() user: any) {
    if (!user.phoneNumber) {
      throw new BadRequestException('No phone number associated with this account');
    }

    if (user.phoneVerified) {
      throw new BadRequestException('Phone number is already verified');
    }

    return this.smsVerificationService.resendVerificationOtp(
      user.sub,
      user.phoneNumber,
      user.tenantId,
    );
  }
}
