import { IsString, IsOptional, IsEnum, IsNumber, Min, Max, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class GetKPIsDto {
  @ApiProperty({ description: 'Affiliate ID' })
  @IsString()
  affiliateId: string;

  @ApiProperty({ description: 'Start date in ISO format' })
  @IsDateString()
  startDate: string;

  @ApiProperty({ description: 'End date in ISO format' })
  @IsDateString()
  endDate: string;
}

export class GetCohortAnalysisDto {
  @ApiProperty({ description: 'Affiliate ID' })
  @IsString()
  affiliateId: string;
}

export class GetTopPerformersDto {
  @ApiPropertyOptional({ description: 'Number of top performers to return', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 10;

  @ApiPropertyOptional({
    description: 'Metric to rank by',
    enum: ['revenue', 'conversions', 'players'],
    default: 'revenue',
  })
  @IsOptional()
  @IsEnum(['revenue', 'conversions', 'players'])
  metric?: 'revenue' | 'conversions' | 'players' = 'revenue';
}

export class GetCampaignROIDto {
  @ApiProperty({ description: 'Campaign ID' })
  @IsString()
  campaignId: string;
}

// Response DTOs

export class ConversionRatesDto {
  @ApiProperty({ description: 'Click to registration conversion rate (%)' })
  clickToReg: number;

  @ApiProperty({ description: 'Registration to FTD conversion rate (%)' })
  regToFTD: number;

  @ApiProperty({ description: 'Click to FTD conversion rate (%)' })
  clickToFTD: number;
}

export class AffiliateKPIsResponse {
  @ApiProperty({ description: 'Total clicks' })
  clicks: number;

  @ApiProperty({ description: 'Total registrations' })
  registrations: number;

  @ApiProperty({ description: 'Total first time deposits' })
  ftds: number;

  @ApiProperty({ description: 'Total deposits amount' })
  deposits: number;

  @ApiProperty({ description: 'Total revenue' })
  revenue: number;

  @ApiProperty({ description: 'Conversion rates', type: ConversionRatesDto })
  conversionRates: ConversionRatesDto;

  @ApiProperty({ description: 'Average player value' })
  averagePlayerValue: number;

  @ApiProperty({ description: 'Estimated lifetime value per player' })
  lifetimeValueEstimate: number;

  @ApiProperty({ description: 'Number of active players' })
  activePlayersCount: number;
}

export class CohortDataResponse {
  @ApiProperty({ description: 'Cohort month (YYYY-MM)' })
  cohortMonth: string;

  @ApiProperty({ description: 'Number of players in cohort' })
  playerCount: number;

  @ApiProperty({ description: 'Revenue by month index', type: 'object', additionalProperties: { type: 'number' } })
  monthlyRevenue: Record<number, number>;

  @ApiProperty({ description: 'Retention rate by month index (%)', type: 'object', additionalProperties: { type: 'number' } })
  retentionRate: Record<number, number>;

  @ApiProperty({ description: 'Total revenue from cohort' })
  totalRevenue: number;

  @ApiProperty({ description: 'Average revenue per player' })
  avgRevenuePerPlayer: number;
}

export class TopPerformerResponse {
  @ApiProperty({ description: 'Affiliate ID' })
  affiliateId: string;

  @ApiProperty({ description: 'Affiliate code' })
  affiliateCode: string;

  @ApiProperty({ description: 'Company name' })
  companyName: string;

  @ApiProperty({ description: 'Metric value' })
  metricValue: number;

  @ApiProperty({ description: 'Trend direction', enum: ['up', 'down', 'stable'] })
  trend: 'up' | 'down' | 'stable';

  @ApiProperty({ description: 'Trend percentage change' })
  trendPercentage: number;

  @ApiProperty({ description: 'Rank position' })
  rank: number;
}

export class CreativePerformanceDto {
  @ApiProperty({ description: 'Material/creative ID' })
  materialId: string;

  @ApiProperty({ description: 'Creative name' })
  name: string;

  @ApiProperty({ description: 'Total clicks' })
  clicks: number;

  @ApiProperty({ description: 'Total conversions' })
  conversions: number;

  @ApiProperty({ description: 'Conversion rate (%)' })
  conversionRate: number;
}

export class CampaignROIResponse {
  @ApiProperty({ description: 'Campaign ID' })
  campaignId: string;

  @ApiProperty({ description: 'Campaign name' })
  campaignName: string;

  @ApiProperty({ description: 'Campaign cost' })
  cost: number;

  @ApiProperty({ description: 'Campaign revenue' })
  revenue: number;

  @ApiProperty({ description: 'Return on investment (revenue - cost)' })
  roi: number;

  @ApiProperty({ description: 'ROI percentage' })
  roiPercentage: number;

  @ApiProperty({ description: 'Cost per acquisition' })
  cpa: number;

  @ApiProperty({ description: 'Target CPA' })
  targetCPA: number;

  @ApiProperty({ description: 'Total conversions' })
  conversions: number;

  @ApiProperty({ description: 'Total clicks' })
  clicks: number;

  @ApiProperty({ description: 'Total impressions' })
  impressions: number;

  @ApiProperty({ description: 'Conversion rate (%)' })
  conversionRate: number;

  @ApiProperty({ description: 'Top performing creatives', type: [CreativePerformanceDto] })
  topCreatives: CreativePerformanceDto[];
}
