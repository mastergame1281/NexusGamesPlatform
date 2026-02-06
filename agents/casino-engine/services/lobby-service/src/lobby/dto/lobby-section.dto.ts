import { IsOptional, IsString, IsBoolean, IsNumber, IsArray, IsEnum, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export enum SectionType {
  FEATURED = 'featured',
  POPULAR = 'popular',
  NEW = 'new',
  CATEGORY = 'category',
  PROVIDER = 'provider',
  JACKPOT = 'jackpot',
  CUSTOM = 'custom',
}

export class CreateLobbySectionDto {
  @IsString()
  name: string;

  @IsString()
  slug: string;

  @IsOptional()
  @IsEnum(SectionType)
  sectionType?: SectionType = SectionType.CUSTOM;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gameIds?: string[] = [];

  @IsOptional()
  @IsNumber()
  sortOrder?: number = 0;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}

export class UpdateLobbySectionDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  slug?: string;

  @IsOptional()
  @IsEnum(SectionType)
  sectionType?: SectionType;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gameIds?: string[];

  @IsOptional()
  @IsNumber()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class LobbySectionQueryDto {
  @IsOptional()
  @IsEnum(SectionType)
  sectionType?: SectionType;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isActive?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}
