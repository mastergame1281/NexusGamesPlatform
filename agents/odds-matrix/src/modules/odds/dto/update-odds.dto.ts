import {
  IsOptional,
  IsNumber,
  IsEnum,
  IsString,
  Min,
  MaxLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { OddsStatus } from '../entities/odds.entity';

export class UpdateOddsDto {
  @ApiPropertyOptional({ example: 2.75, minimum: 1.01 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(1.01)
  odds_value?: number;

  @ApiPropertyOptional({ example: 0.36 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  probability?: number;

  @ApiPropertyOptional({ enum: OddsStatus })
  @IsOptional()
  @IsEnum(OddsStatus)
  status?: OddsStatus;

  @ApiPropertyOptional({ example: 'Price adjustment based on market movement' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
