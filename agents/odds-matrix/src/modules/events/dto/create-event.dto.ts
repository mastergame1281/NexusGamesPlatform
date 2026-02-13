import {
  IsString,
  IsOptional,
  IsUUID,
  IsDateString,
  IsEnum,
  MaxLength,
  IsObject,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EventStatus } from '../entities/event.entity';

export class CreateEventDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  league_id: string;

  @ApiProperty({ example: 'Manchester United', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  home_team: string;

  @ApiProperty({ example: 'Liverpool', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  away_team: string;

  @ApiProperty({ example: '2026-03-15T15:00:00Z' })
  @IsDateString()
  start_time: string;

  @ApiPropertyOptional({ enum: EventStatus, default: EventStatus.SCHEDULED })
  @IsOptional()
  @IsEnum(EventStatus)
  status?: EventStatus;

  @ApiPropertyOptional({ example: 'ext-12345' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  external_id?: string;

  @ApiPropertyOptional({ example: 'Premier League matchday 28' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  result?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  score?: Record<string, unknown>;
}
