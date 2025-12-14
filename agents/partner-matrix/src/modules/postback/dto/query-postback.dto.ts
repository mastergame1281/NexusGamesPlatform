import { IsOptional, IsString, IsEnum, IsDateString, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { PostbackEvent } from '../entities/postback-config.entity';

export class QueryPostbackLogsDto {
  @IsOptional()
  @IsEnum(PostbackEvent)
  event?: PostbackEvent;

  @IsOptional()
  @IsEnum(['SUCCESS', 'FAILED', 'PENDING'])
  status?: 'SUCCESS' | 'FAILED' | 'PENDING';

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(1000)
  limit?: number = 100;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  offset?: number = 0;
}

export class PostbackStatsDto {
  total: number;
  success: number;
  failed: number;
  pending: number;
  successRate: number;
  averageResponseTime?: number;
  eventBreakdown: Record<PostbackEvent, number>;
  lastSuccessfulPostback?: Date;
  lastFailedPostback?: Date;
}
