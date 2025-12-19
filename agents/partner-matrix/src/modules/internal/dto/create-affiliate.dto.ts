import { IsString, IsEmail, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAffiliateFromAuthDto {
  @ApiProperty({ description: 'User ID from auth-service (UUID)' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'Affiliate email' })
  @IsEmail()
  email: string;

  @ApiProperty({ description: 'Tenant ID' })
  @IsString()
  tenantId: string;

  @ApiProperty({ description: 'Company name' })
  @IsString()
  companyName: string;

  @ApiPropertyOptional({ description: 'Website URL' })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional({ description: 'Parent affiliate referral code' })
  @IsOptional()
  @IsString()
  referralCode?: string;
}
