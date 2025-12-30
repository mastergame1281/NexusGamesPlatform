import { IsString, IsOptional, IsEnum, IsDateString, IsNumber } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export enum MemberStatus {
  ALL = 'All',
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
  BLOCKED = 'Blocked',
}

export class MemberSearchDto {
  @ApiPropertyOptional({ description: 'Filter by registration date from' })
  @IsOptional()
  @IsString()
  registeredDateFrom?: string;

  @ApiPropertyOptional({ description: 'Filter by registration date to' })
  @IsOptional()
  @IsString()
  registeredDateTo?: string;

  @ApiPropertyOptional({ description: 'Filter by username' })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({ description: 'Filter by last login IP' })
  @IsOptional()
  @IsString()
  lastLoginIP?: string;

  @ApiPropertyOptional({ description: 'Filter by last bet time' })
  @IsOptional()
  @IsString()
  lastBetTimeSince?: string;

  @ApiPropertyOptional({ description: 'Filter by last deposit time' })
  @IsOptional()
  @IsString()
  lastDepositSince?: string;

  @ApiPropertyOptional({ description: 'Filter by currency type' })
  @IsOptional()
  @IsString()
  currencyType?: string;

  @ApiPropertyOptional({ enum: MemberStatus })
  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;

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
