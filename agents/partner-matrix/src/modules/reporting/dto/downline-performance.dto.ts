import { IsOptional, IsDateString, IsNumber, Min, Max, IsString, IsUUID } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class DownlinePerformanceQueryDto {
  @ApiPropertyOptional({ description: 'Start date in ISO format (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'End date in ISO format (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @ApiPropertyOptional({ description: 'Filter to specific sub-affiliate ID' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsUUID()
  downlineId?: string;

  @ApiPropertyOptional({ description: 'Filter by currency (e.g., USD, EUR)', example: 'USD' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ description: 'Hierarchy depth level (1=direct, 2+=nested)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5)
  hierarchyLevel?: number = 1;

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Items per page', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 10;
}

export class SubAffiliatePerformanceDto {
  @ApiProperty({ description: 'Sub-affiliate ID' })
  affiliateId: string;

  @ApiProperty({ description: 'Sub-affiliate code' })
  affiliateCode: string;

  @ApiProperty({ description: 'Sub-affiliate name (company or full name)' })
  name: string;

  @ApiProperty({ description: 'Total players referred' })
  players: number;

  @ApiProperty({ description: 'Total deposits amount' })
  deposits: number;

  @ApiProperty({ description: 'Total revenue generated' })
  revenue: number;

  @ApiProperty({ description: 'Commission earned by sub-affiliate' })
  commission: number;

  @ApiProperty({ description: 'Sub-affiliate status' })
  status: string;

  @ApiProperty({ description: 'Registration date' })
  registeredAt: Date;
}

export class DownlinePerformanceResponseDto {
  @ApiProperty({ description: 'List of sub-affiliate performance data', type: [SubAffiliatePerformanceDto] })
  data: SubAffiliatePerformanceDto[];

  @ApiProperty({ description: 'Pagination metadata' })
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };

  @ApiProperty({ description: 'Summary totals for all sub-affiliates' })
  summary: {
    totalSubAffiliates: number;
    totalPlayers: number;
    totalDeposits: number;
    totalRevenue: number;
    totalCommission: number;
  };
}
