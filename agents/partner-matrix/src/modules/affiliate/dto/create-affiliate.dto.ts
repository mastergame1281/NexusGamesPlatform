import { IsString, IsEmail, IsEnum, IsOptional, IsUrl, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum AffiliateTypeEnum {
  AFFILIATE = 'AFFILIATE',
  AGENT = 'AGENT',
  MASTER_AGENT = 'MASTER_AGENT',
}

export class CreateAffiliateDto {
  @ApiProperty()
  @IsString()
  companyName: string;

  @ApiProperty()
  @IsEmail()
  contactEmail: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsUrl()
  @IsOptional()
  website?: string;

  @ApiProperty({ enum: AffiliateTypeEnum })
  @IsEnum(AffiliateTypeEnum)
  type: AffiliateTypeEnum;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  parentId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  defaultCurrency?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  timezone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  language?: string;

  @ApiProperty()
  @IsString()
  password: string;
}
