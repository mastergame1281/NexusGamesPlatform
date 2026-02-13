import {
  IsString,
  IsOptional,
  IsUUID,
  IsEnum,
  IsInt,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MarketType, MarketStatus } from '../entities/market.entity';

export class CreateMarketDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  event_id: string;

  @ApiProperty({ enum: MarketType, example: MarketType.MATCH_WINNER })
  @IsEnum(MarketType)
  market_type: MarketType;

  @ApiProperty({ example: 'Match Winner', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({ example: '2.5', description: 'Specifier for markets like Over/Under' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  specifier?: string;

  @ApiPropertyOptional({ enum: MarketStatus, default: MarketStatus.OPEN })
  @IsOptional()
  @IsEnum(MarketStatus)
  status?: MarketStatus;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sort_order?: number;
}
