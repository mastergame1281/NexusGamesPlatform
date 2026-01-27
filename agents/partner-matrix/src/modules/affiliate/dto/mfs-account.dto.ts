import { IsEnum, IsString, Matches, MinLength, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Supported MFS (Mobile Financial Services) providers in Bangladesh
 */
export enum MFSProvider {
  BKASH = 'BKASH',
  NAGAD = 'NAGAD',
  ROCKET = 'ROCKET',
  UPAY = 'UPAY',
}

/**
 * MFS account types supported by different providers
 * - PERSONAL: Individual accounts
 * - AGENT: Agent accounts (bKash, Rocket)
 * - MERCHANT: Business/merchant accounts (bKash, Nagad)
 */
export enum MFSAccountType {
  PERSONAL = 'PERSONAL',
  AGENT = 'AGENT',
  MERCHANT = 'MERCHANT',
}

export class CreateMFSAccountDto {
  @ApiProperty({
    enum: MFSProvider,
    description: 'MFS provider (bKash, Nagad, Rocket, Upay)',
    example: MFSProvider.BKASH,
  })
  @IsEnum(MFSProvider)
  provider: MFSProvider;

  @ApiProperty({
    description: 'Bangladesh mobile number (11 digits starting with 01)',
    example: '01712345678',
  })
  @IsString()
  @Matches(/^01[3-9]\d{8}$/, {
    message: 'Invalid Bangladesh mobile number (must be 11 digits starting with 01[3-9])'
  })
  accountNumber: string;

  @ApiProperty({
    description: 'Account holder name as registered with the MFS provider',
    example: 'Mohammad Rahman',
  })
  @IsString()
  @MinLength(2, { message: 'Account name must be at least 2 characters' })
  accountName: string;

  @ApiProperty({
    enum: MFSAccountType,
    description: 'Type of MFS account (availability varies by provider)',
    example: MFSAccountType.PERSONAL,
  })
  @IsEnum(MFSAccountType)
  accountType: MFSAccountType;
}

export class UpdateMFSAccountDto {
  @ApiPropertyOptional({
    description: 'Account holder name',
    example: 'Mohammad Rahman',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  accountName?: string;

  @ApiPropertyOptional({
    enum: MFSAccountType,
    description: 'Type of MFS account',
  })
  @IsOptional()
  @IsEnum(MFSAccountType)
  accountType?: MFSAccountType;
}

export class SetPrimaryMFSAccountDto {
  @ApiProperty({ description: 'Set this account as primary for payouts' })
  @IsBoolean()
  isPrimary: boolean;
}

export class MFSAccountResponseDto {
  @ApiProperty({ description: 'Unique account identifier' })
  id: string;

  @ApiProperty({ enum: MFSProvider })
  provider: MFSProvider;

  @ApiProperty({ description: 'Bangladesh mobile number' })
  accountNumber: string;

  @ApiProperty({ description: 'Account holder name' })
  accountName: string;

  @ApiProperty({ enum: MFSAccountType })
  accountType: MFSAccountType;

  @ApiProperty({ description: 'Whether this is the primary payout account' })
  isPrimary: boolean;

  @ApiProperty({ description: 'Account creation timestamp' })
  createdAt: string;
}

export class MFSAccountListResponseDto {
  @ApiProperty({ type: [MFSAccountResponseDto] })
  data: MFSAccountResponseDto[];

  @ApiProperty({ description: 'Total number of MFS accounts' })
  total: number;
}
