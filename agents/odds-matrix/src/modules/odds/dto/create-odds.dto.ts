import {
  IsString,
  IsOptional,
  IsUUID,
  IsNumber,
  IsEnum,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OddsStatus } from '../entities/odds.entity';

export class CreateOddsDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID()
  market_id: string;

  @ApiProperty({ example: 'Home', maxLength: 200 })
  @IsString()
  @MaxLength(200)
  selection: string;

  @ApiProperty({ example: 2.5, minimum: 1.01 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(1.01)
  odds_value: number;

  @ApiPropertyOptional({ example: 0.4, description: 'Implied probability' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  probability?: number;

  @ApiPropertyOptional({ enum: OddsStatus, default: OddsStatus.ACTIVE })
  @IsOptional()
  @IsEnum(OddsStatus)
  status?: OddsStatus;
}
