import {
  IsString,
  IsOptional,
  IsBoolean,
  IsInt,
  IsUrl,
  IsArray,
  IsObject,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateFeedProviderDto {
  @ApiProperty({ example: 'Betfair Exchange', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'https://api.betfair.com/v1' })
  @IsUrl()
  api_url: string;

  @ApiPropertyOptional({ example: 'api-key-here' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  api_key?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ default: 1, description: 'Lower = higher priority' })
  @IsOptional()
  @IsInt()
  @Min(1)
  priority?: number;

  @ApiPropertyOptional({ description: 'Provider-specific configuration' })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @ApiPropertyOptional({
    example: ['football', 'basketball', 'tennis'],
    description: 'Sport slugs this provider supports',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supported_sports?: string[];
}
