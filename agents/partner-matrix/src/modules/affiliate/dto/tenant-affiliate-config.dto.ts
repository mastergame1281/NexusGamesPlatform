import {
  IsString,
  IsEnum,
  IsOptional,
  IsNumber,
  IsInt,
  IsBoolean,
  IsUrl,
  IsObject,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum CommissionType {
  REVENUE_SHARE = 'REVENUE_SHARE',
  CPA = 'CPA',
  HYBRID = 'HYBRID',
}

export enum PaymentFrequency {
  WEEKLY = 'WEEKLY',
  BIWEEKLY = 'BIWEEKLY',
  MONTHLY = 'MONTHLY',
}

export class PostbackUrlsDto {
  @ApiPropertyOptional({ description: 'URL to call on player registration' })
  @IsOptional()
  @IsUrl({}, { message: 'registration must be a valid URL' })
  registration?: string;

  @ApiPropertyOptional({ description: 'URL to call on first deposit' })
  @IsOptional()
  @IsUrl({}, { message: 'firstDeposit must be a valid URL' })
  firstDeposit?: string;

  @ApiPropertyOptional({ description: 'URL to call on any deposit' })
  @IsOptional()
  @IsUrl({}, { message: 'deposit must be a valid URL' })
  deposit?: string;

  @ApiPropertyOptional({
    description: 'Custom event postback URLs',
    type: 'array',
    items: {
      type: 'object',
      properties: {
        event: { type: 'string' },
        url: { type: 'string' },
      },
    },
  })
  @IsOptional()
  custom?: { event: string; url: string }[];
}

export class DefaultDealTemplateDto {
  @ApiPropertyOptional({ description: 'Default deal name template' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ description: 'Minimum payout threshold' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minPayout?: number;

  @ApiPropertyOptional({ enum: PaymentFrequency, description: 'Payment frequency' })
  @IsOptional()
  @IsEnum(PaymentFrequency)
  paymentFrequency?: PaymentFrequency;

  @ApiPropertyOptional({ description: 'Whether negative carryover is enabled' })
  @IsOptional()
  @IsBoolean()
  negativeCarryover?: boolean;
}

export class CreateTenantAffiliateConfigDto {
  @ApiPropertyOptional({ enum: CommissionType, default: CommissionType.REVENUE_SHARE })
  @IsOptional()
  @IsEnum(CommissionType)
  commissionType?: CommissionType;

  @ApiPropertyOptional({ description: 'Revenue share percentage (0-100)', default: 25.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  revenueSharePercent?: number;

  @ApiPropertyOptional({ description: 'CPA amount per conversion', default: 50.0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  cpaAmount?: number;

  @ApiPropertyOptional({ description: 'Custom tracking domain for affiliate links' })
  @IsOptional()
  @IsString()
  trackingDomain?: string;

  @ApiPropertyOptional({ description: 'Cookie duration in days', default: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  cookieDurationDays?: number;

  @ApiPropertyOptional({ type: PostbackUrlsDto, description: 'Postback URLs for events' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PostbackUrlsDto)
  postbackUrls?: PostbackUrlsDto;

  @ApiPropertyOptional({ type: DefaultDealTemplateDto, description: 'Default deal template settings' })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => DefaultDealTemplateDto)
  defaultDealTemplate?: DefaultDealTemplateDto;
}

export class UpdateTenantAffiliateConfigDto extends PartialType(CreateTenantAffiliateConfigDto) {}

export class TenantAffiliateConfigResponseDto {
  @ApiProperty({ description: 'Unique identifier' })
  id: string;

  @ApiProperty({ description: 'Tenant identifier' })
  tenantId: string;

  @ApiProperty({ enum: CommissionType, description: 'Default commission type' })
  commissionType: CommissionType;

  @ApiProperty({ description: 'Revenue share percentage' })
  revenueSharePercent: number;

  @ApiProperty({ description: 'CPA amount per conversion' })
  cpaAmount: number;

  @ApiPropertyOptional({ description: 'Custom tracking domain' })
  trackingDomain?: string;

  @ApiProperty({ description: 'Cookie duration in days' })
  cookieDurationDays: number;

  @ApiProperty({ type: PostbackUrlsDto, description: 'Postback URLs configuration' })
  postbackUrls: PostbackUrlsDto;

  @ApiProperty({ type: DefaultDealTemplateDto, description: 'Default deal template' })
  defaultDealTemplate: DefaultDealTemplateDto;

  @ApiProperty({ description: 'Creation timestamp' })
  createdAt: Date;

  @ApiProperty({ description: 'Last update timestamp' })
  updatedAt: Date;
}
