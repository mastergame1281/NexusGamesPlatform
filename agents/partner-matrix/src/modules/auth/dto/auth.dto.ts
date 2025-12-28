import {
  IsString,
  IsEmail,
  MinLength,
  MaxLength,
  IsNotEmpty,
  IsOptional,
  IsUrl,
  Matches,
  IsIn,
  IsDateString,
  ValidateIf,
  IsUUID,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Match } from '../../../common/decorators/match.decorator';

// ============================================
// LOGIN API - BREAKING CHANGE: email → username
// ============================================
export class LoginDto {
  @ApiProperty({
    example: 'johndoe123',
    description: 'Username (5-20 alphanumeric characters)',
    minLength: 5,
    maxLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(5, { message: 'Username must be at least 5 characters' })
  @MaxLength(20, { message: 'Username must be at most 20 characters' })
  @Matches(/^[a-zA-Z0-9]+$/, { message: 'Username must contain only alphanumeric characters' })
  username: string;

  @ApiProperty({
    example: 'password123',
    description: 'Password (6-20 characters)',
    minLength: 6,
    maxLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(20, { message: 'Password must be at most 20 characters' })
  password: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

export class SetPasswordDto {
  @ApiProperty({ minLength: 6, maxLength: 20 })
  @IsString()
  @MinLength(6)
  @MaxLength(20)
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty({ minLength: 6, maxLength: 20 })
  @IsString()
  @MinLength(6)
  @MaxLength(20)
  newPassword: string;
}

// ============================================
// REGISTER API - 3-Step Form Fields
// ============================================
export class RegisterDto {
  // Step 1: Account Information
  @ApiProperty({
    example: 'johndoe123',
    description: 'Username (5-20 alphanumeric characters)',
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(5, { message: 'Username must be at least 5 characters' })
  @MaxLength(20, { message: 'Username must be at most 20 characters' })
  @Matches(/^[a-zA-Z0-9]+$/, { message: 'Username must contain only alphanumeric characters' })
  username: string;

  @ApiProperty({
    example: 'SecurePass123',
    description: 'Password (6-20 characters)',
  })
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(20, { message: 'Password must be at most 20 characters' })
  password: string;

  @ApiProperty({
    example: 'USD',
    description: 'Preferred currency',
    enum: ['BDT', 'USD', 'EUR', 'INR'],
  })
  @IsString()
  @IsIn(['BDT', 'USD', 'EUR', 'INR'], { message: 'Currency must be one of: BDT, USD, EUR, INR' })
  currency: string;

  // Step 2: Personal Information
  @ApiProperty({ example: 'John', description: 'First name' })
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: 'Doe', description: 'Last name' })
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({
    example: '1990-05-15',
    description: 'Date of birth (must be 18+ years old)',
  })
  @IsDateString()
  dateOfBirth: string;

  @ApiProperty({ example: '+880', description: 'Phone country code' })
  @IsString()
  @IsNotEmpty()
  phoneCode: string;

  @ApiProperty({ example: '1712345678', description: 'Phone number' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: 'john.doe@example.com', description: 'Email address' })
  @IsEmail()
  email: string;

  // Step 3: Additional Contact (Optional)
  @ApiPropertyOptional({
    example: 'whatsapp',
    description: 'Other contact type',
    enum: ['whatsapp', 'telegram', 'line', 'wechat'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['whatsapp', 'telegram', 'line', 'wechat'], {
    message: 'Other contact type must be one of: whatsapp, telegram, line, wechat',
  })
  otherContactType?: string;

  @ApiPropertyOptional({ example: '+880', description: 'Other contact country code' })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.otherContactType)
  otherContactCode?: string;

  @ApiPropertyOptional({ example: '1712345678', description: 'Other contact number/ID' })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.otherContactType)
  otherContact?: string;

  @ApiPropertyOptional({
    example: 'AFFEQVYPWGC',
    description: 'Referral code to link as downline',
  })
  @IsOptional()
  @IsString()
  @ValidateIf((o) => o.referralCode && o.referralCode.length > 0)
  @Matches(/^AFF[A-Z0-9]{6,10}$/i, { message: 'Invalid referral code format' })
  referralCode?: string;

  @ApiPropertyOptional({
    example: '39ff4432-4000-4ea5-9d5e-8bc6076b40ff',
    description: 'Tenant ID (optional, will be extracted from X-Tenant-ID header)',
  })
  @IsOptional()
  @IsUUID()
  tenantId?: string;

  // Legacy fields (optional for backward compatibility)
  @ApiPropertyOptional({ example: 'My Company LLC', description: 'Company name (optional)' })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional({ example: 'https://mycompany.com', description: 'Website URL' })
  @IsOptional()
  @IsUrl()
  website?: string;
}

// ============================================
// FORGOT PASSWORD API - NEW ENDPOINT
// ============================================
export class ForgotPasswordDto {
  @ApiProperty({
    example: 'johndoe123',
    description: 'Username',
  })
  @IsString()
  @IsNotEmpty()
  username: string;

  @ApiProperty({
    example: 'john.doe@example.com',
    description: 'Email address for verification',
  })
  @IsEmail()
  email: string;
}

// ============================================
// RESET PASSWORD API - NEW ENDPOINT
// ============================================
export class ResetPasswordDto {
  @ApiProperty({
    example: 'abc123-reset-token',
    description: 'Password reset token received via email',
  })
  @IsString()
  @IsNotEmpty()
  token: string;

  @ApiProperty({
    example: 'NewSecurePass123',
    description: 'New password (6-20 characters)',
  })
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(20, { message: 'Password must be at most 20 characters' })
  newPassword: string;

  @ApiProperty({
    example: 'NewSecurePass123',
    description: 'Confirm new password (must match newPassword)',
  })
  @IsString()
  @Match('newPassword', { message: 'Passwords do not match' })
  confirmPassword: string;
}
