import {
  IsArray,
  IsNumber,
  IsString,
  IsUUID,
  IsOptional,
  ValidateNested,
  Min,
  MaxLength,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class BulkOddsItem {
  @ApiProperty({ description: 'Odds record ID' })
  @IsUUID()
  odds_id: string;

  @ApiProperty({ example: 2.75, minimum: 1.01 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(1.01)
  odds_value: number;

  @ApiPropertyOptional({ example: 0.36 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  probability?: number;
}

export class BulkUpdateOddsDto {
  @ApiProperty({ type: [BulkOddsItem], minItems: 1 })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BulkOddsItem)
  items: BulkOddsItem[];

  @ApiPropertyOptional({ example: 'Feed sync from provider X' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;

  @ApiPropertyOptional({ example: 'feed:betfair', description: 'Source of the update' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  source?: string;
}
