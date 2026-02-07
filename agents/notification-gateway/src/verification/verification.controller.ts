import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Request } from 'express';

import { VerificationService, SendOtpRequest, VerifyOtpRequest } from './verification.service';
import {
  VerificationType,
  VerificationPurpose,
} from './entities/verification-attempt.entity';
import { SendOtpDto, VerifyOtpDto, ResendOtpDto, SetPrimaryContactDto } from './dto';

// Note: In production, add proper authentication guards
// @UseGuards(JwtAuthGuard)
@Controller('verification')
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  /**
   * Send OTP verification code
   * POST /verification/send
   */
  @Post('send')
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() dto: SendOtpDto, @Req() req: Request) {
    const userId = (req as any).user?.id; // From auth guard
    const tenantId = req.headers['x-tenant-id'] as string;

    return this.verification.sendOtp({
      userId,
      contact: dto.contact,
      type: dto.type,
      purpose: dto.purpose,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      tenantId,
    });
  }

  /**
   * Verify OTP code
   * POST /verification/verify
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    const userId = (req as any).user?.id;

    return this.verification.verifyOtp({
      userId,
      contact: dto.contact,
      code: dto.code,
      purpose: dto.purpose,
    });
  }

  /**
   * Resend OTP code
   * POST /verification/resend
   */
  @Post('resend')
  @HttpCode(HttpStatus.OK)
  async resendOtp(@Body() dto: ResendOtpDto, @Req() req: Request) {
    const tenantId = req.headers['x-tenant-id'] as string;
    return this.verification.resendOtp(dto.contact, dto.purpose, req.ip, tenantId);
  }

  /**
   * Cancel pending verification
   * DELETE /verification/:contact/:purpose
   */
  @Delete(':contact/:purpose')
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancelVerification(
    @Param('contact') contact: string,
    @Param('purpose') purpose: VerificationPurpose,
  ) {
    await this.verification.cancelVerification(contact, purpose);
  }

  /**
   * Get verified contacts for current user
   * GET /verification/contacts
   */
  @Get('contacts')
  async getVerifiedContacts(@Req() req: Request) {
    const userId = (req as any).user?.id;
    if (!userId) {
      return { contacts: [] };
    }

    const contacts = await this.verification.getVerifiedContacts(userId);
    return {
      contacts: contacts.map((c) => ({
        id: c.id,
        contact: c.contact,
        type: c.type,
        isPrimary: c.isPrimary,
        verifiedAt: c.verifiedAt,
      })),
    };
  }

  /**
   * Check if a contact is verified
   * GET /verification/check/:contact
   */
  @Get('check/:contact')
  async checkVerified(@Param('contact') contact: string, @Req() req: Request) {
    const userId = (req as any).user?.id;
    if (!userId) {
      return { verified: false };
    }

    const verified = await this.verification.isContactVerified(userId, contact);
    return { verified };
  }

  /**
   * Remove a verified contact
   * DELETE /verification/contacts/:contact
   */
  @Delete('contacts/:contact')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeVerifiedContact(
    @Param('contact') contact: string,
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id;
    if (!userId) {
      return;
    }

    await this.verification.removeVerifiedContact(userId, contact);
  }

  /**
   * Set primary contact
   * POST /verification/contacts/:contact/primary
   */
  @Post('contacts/:contact/primary')
  @HttpCode(HttpStatus.OK)
  async setPrimaryContact(
    @Param('contact') contact: string,
    @Body() body: SetPrimaryContactDto,
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id;
    if (!userId) {
      return { success: false };
    }

    await this.verification.setPrimaryContact(userId, contact, body.type);
    return { success: true };
  }
}
