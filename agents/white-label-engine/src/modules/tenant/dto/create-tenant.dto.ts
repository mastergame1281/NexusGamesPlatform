import { IsString, IsEmail, IsOptional, IsEnum, IsObject, IsArray, ValidateNested, MinLength, MaxLength, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { TenantTier } from '../entities/tenant.entity';

export class CreateTenantDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[a-z0-9-]+$/, { message: 'Slug must contain only lowercase letters, numbers, and hyphens' })
  slug: string;

  @IsString()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[a-z0-9-]+$/, { message: 'Subdomain must contain only lowercase letters, numbers, and hyphens' })
  subdomain: string;

  @IsEmail()
  ownerEmail: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  ownerName: string;

  @IsString()
  @IsOptional()
  ownerPhone?: string;

  @IsString()
  @IsOptional()
  companyName?: string;

  @IsString()
  @IsOptional()
  companyRegistration?: string;

  @IsString()
  @IsOptional()
  taxId?: string;

  @IsString()
  @IsOptional()
  country?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsEnum(TenantTier)
  @IsOptional()
  tier?: TenantTier;

  @IsObject()
  @IsOptional()
  resourceLimits?: {
    maxPlayers?: number;
    maxApiCallsPerDay?: number;
    maxStorageMB?: number;
    maxCustomDomains?: number;
    maxAdminUsers?: number;
    features?: string[];
  };

  @IsObject()
  @IsOptional()
  metadata?: Record<string, any>;
}
