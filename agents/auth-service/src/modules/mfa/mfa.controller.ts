import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, Length } from 'class-validator';
import { MfaService } from './mfa.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

class EnrollMfaDto {
  // User info comes from JWT - no body required
}

class VerifyMfaDto {
  @ApiProperty({ description: 'TOTP code from authenticator app', example: '123456' })
  @IsString()
  @IsNotEmpty()
  @Length(6, 6, { message: 'TOTP code must be exactly 6 digits' })
  code: string;
}

class DisableMfaDto {
  @ApiProperty({ description: 'TOTP code or recovery code', example: '123456' })
  @IsString()
  @IsNotEmpty()
  code: string;
}

@ApiTags('MFA')
@Controller('auth/mfa')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class MfaController {
  constructor(private readonly mfaService: MfaService) {}

  @Post('enroll')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Enroll in MFA' })
  async enroll(@CurrentUser('email') userEmail: string) {
    const enrollment = await this.mfaService.generateMfaSecret(userEmail);

    return {
      secret: enrollment.secret,
      qrCode: enrollment.qrCode,
      recoveryCodes: enrollment.recoveryCodes,
      message: 'Scan QR code with your authenticator app and save recovery codes',
    };
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify TOTP code to complete MFA enrollment' })
  async verify(@Body() dto: VerifyMfaDto, @CurrentUser('sub') userId: string) {
    // In real implementation:
    // 1. Retrieve user's MFA secret from database
    // 2. Verify the code
    // 3. Mark MFA as enabled for the user

    // Placeholder response
    return {
      success: true,
      message: 'MFA verification successful',
    };
  }

  @Post('disable')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Disable MFA' })
  async disable(@Body() dto: DisableMfaDto, @CurrentUser('sub') userId: string) {
    // In real implementation:
    // 1. Verify TOTP code or recovery code
    // 2. Disable MFA for user
    // 3. Clear MFA secret

    return {
      success: true,
      message: 'MFA disabled successfully',
    };
  }
}
