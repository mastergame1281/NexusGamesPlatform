import { IsString, IsOptional, IsArray, IsEnum, Length, Matches, IsNumber } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum LandingPageType {
  MAIN = 'Main',
  SIGN_UP = 'Sign Up',
  PROMOTION = 'Promotion',
  SPORTS = 'Sports',
  CASINO = 'CASINO',
  CARD = 'Card',
  FISHING = 'Fishing',
  SLOT = 'Slot',
}

export enum LinkStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
}

export class CreateAffiliateLinkDto {
  @ApiProperty()
  @IsString()
  domain: string;

  @ApiProperty({ minLength: 3, maxLength: 50 })
  @IsString()
  @Length(3, 50)
  @Matches(/^[a-zA-Z0-9]+$/, { message: 'Keywords must be alphanumeric' })
  keywords: string;

  @ApiProperty({ enum: LandingPageType })
  @IsEnum(LandingPageType)
  landingPage: LandingPageType;

  @ApiPropertyOptional({ description: 'Hex color code' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'Invalid hex color code' })
  color?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  currencies?: string[];
}

export class UpdateAffiliateLinkDto {
  @ApiPropertyOptional({ minLength: 3, maxLength: 50 })
  @IsOptional()
  @IsString()
  @Length(3, 50)
  @Matches(/^[a-zA-Z0-9]+$/, { message: 'Keywords must be alphanumeric' })
  keywords?: string;

  @ApiPropertyOptional({ enum: LandingPageType })
  @IsOptional()
  @IsEnum(LandingPageType)
  landingPage?: LandingPageType;

  @ApiPropertyOptional({ enum: LinkStatus })
  @IsOptional()
  @IsEnum(LinkStatus)
  status?: LinkStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, { message: 'Invalid hex color code' })
  color?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  currencies?: string[];
}

export class AffiliateLinkQueryDto {
  @ApiPropertyOptional({ enum: LinkStatus })
  @IsOptional()
  @IsEnum(LinkStatus)
  status?: LinkStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  domain?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  page?: number = 1;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  limit?: number = 10;
}

export class LinkStatsQueryDto {
  @ApiPropertyOptional({ enum: ['daily', 'weekly', 'monthly', 'yearly'] })
  @IsOptional()
  @IsString()
  period?: string = 'monthly';
}
