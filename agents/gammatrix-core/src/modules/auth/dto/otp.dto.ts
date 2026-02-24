import { IsEmail, IsString, IsNotEmpty, IsOptional, Length, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendEmailOtpDto {
  @ApiProperty({ example: 'user@example.com', description: 'Email address to send OTP' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({ example: 'jb007', description: 'Tenant ID for email channel routing' })
  @IsString()
  @IsOptional()
  tenantId?: string;
}

export class VerifyEmailOtpDto {
  @ApiProperty({ example: 'user@example.com', description: 'Email address to verify' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: '123456', description: 'OTP code received via email' })
  @IsString()
  @IsNotEmpty()
  @Length(4, 8)
  @Matches(/^\d+$/, { message: 'OTP must contain only digits' })
  code: string;
}

export class SendPhoneOtpDto {
  @ApiProperty({ example: '+1234567890', description: 'Phone number to send OTP' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+?[1-9]\d{6,14}$/, { message: 'Invalid phone number format' })
  phone: string;
}

export class VerifyPhoneOtpDto {
  @ApiProperty({ example: '+1234567890', description: 'Phone number to verify' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^\+?[1-9]\d{6,14}$/, { message: 'Invalid phone number format' })
  phone: string;

  @ApiProperty({ example: '123456', description: 'OTP code received via SMS' })
  @IsString()
  @IsNotEmpty()
  @Length(4, 8)
  @Matches(/^\d+$/, { message: 'OTP must contain only digits' })
  code: string;
}
