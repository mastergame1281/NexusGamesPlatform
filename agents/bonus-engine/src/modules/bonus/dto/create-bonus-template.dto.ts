import { IsString, IsEnum, IsObject, IsOptional, IsBoolean, ValidateNested, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TemplateCategory } from '../entities/bonus-template.entity';
import { BonusType } from '../entities/bonus.entity';

class TemplateConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1000)
  percentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  minDeposit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  maxBonus?: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  wageringMultiplier: number;

  @ApiProperty()
  @IsNumber()
  @Min(1)
  validityDays: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  freeSpinsCount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  gameContributions?: Record<string, number>;
}

export class CreateBonusTemplateDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiProperty()
  @IsString()
  description: string;

  @ApiProperty({ enum: TemplateCategory })
  @IsEnum(TemplateCategory)
  category: TemplateCategory;

  @ApiProperty({ enum: BonusType })
  @IsEnum(BonusType)
  bonusType: BonusType;

  @ApiProperty({ type: TemplateConfigDto })
  @ValidateNested()
  @Type(() => TemplateConfigDto)
  defaultConfig: TemplateConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  termsTemplate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateBonusTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: TemplateCategory })
  @IsOptional()
  @IsEnum(TemplateCategory)
  category?: TemplateCategory;

  @ApiPropertyOptional({ enum: BonusType })
  @IsOptional()
  @IsEnum(BonusType)
  bonusType?: BonusType;

  @ApiPropertyOptional({ type: TemplateConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => TemplateConfigDto)
  defaultConfig?: TemplateConfigDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  termsTemplate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  iconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
