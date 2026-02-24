import { IsString, IsNotEmpty, IsOptional, IsObject } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TrackClickDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  affiliateId: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  referrer?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  landingPage?: string;

  @ApiPropertyOptional()
  @IsObject()
  @IsOptional()
  utmParams?: Record<string, string>;
}

export class TrackImpressionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  affiliateId: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  materialId?: string;
}

export class TrackRegistrationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  affiliateId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  playerId: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  clickId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  ip?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  userAgent?: string;
}

export class TrackDepositDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  affiliateId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  playerId: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  ip?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  userAgent?: string;

  @ApiPropertyOptional()
  @IsObject()
  @IsOptional()
  depositData?: Record<string, any>;
}
