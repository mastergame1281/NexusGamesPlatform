import { IsString, IsEnum, IsOptional, Length, Matches } from 'class-validator';
import {
  VerificationType,
  VerificationPurpose,
} from '../entities/verification-attempt.entity';

export class SendOtpDto {
  @IsString()
  contact: string;

  @IsEnum(VerificationType)
  type: VerificationType;

  @IsEnum(VerificationPurpose)
  purpose: VerificationPurpose;
}

export class VerifyOtpDto {
  @IsString()
  contact: string;

  @IsString()
  @Length(4, 8)
  @Matches(/^\d+$/, { message: 'Code must contain only digits' })
  code: string;

  @IsEnum(VerificationPurpose)
  purpose: VerificationPurpose;
}

export class ResendOtpDto {
  @IsString()
  contact: string;

  @IsEnum(VerificationPurpose)
  purpose: VerificationPurpose;
}

export class SetPrimaryContactDto {
  @IsEnum(VerificationType)
  type: VerificationType;
}
