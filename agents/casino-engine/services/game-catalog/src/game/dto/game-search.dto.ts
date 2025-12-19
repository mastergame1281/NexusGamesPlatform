import { IsOptional, IsString, IsNumber, IsBoolean, IsEnum, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

// Game types aligned with GSC+ API v2.0.4
export enum GameType {
  SLOT = 'slot',
  LIVE_CASINO = 'live',
  SPORT_BOOK = 'sport',
  VIRTUAL_SPORT = 'virtual',
  LOTTERY = 'lottery',
  QIPAI = 'qipai',
  P2P = 'p2p',
  FISHING = 'fishing',
  COCK_FIGHTING = 'cockfighting',
  BONUS = 'bonus',
  ESPORT = 'esport',
  POKER = 'poker',
  OTHERS = 'others',
  OTHER = 'other',  // backwards compatibility
  CRASH = 'crash',  // virtual type - maps to AVIATRIX provider
  LIVE_CASINO_PREMIUM = 'live_premium'
}

export class GameSearchDto {
  @IsOptional()
  @IsString()
  query?: string;

  @IsOptional()
  @IsEnum(GameType)
  type?: GameType;

  @IsOptional()
  @IsString()
  providerId?: string;

  @IsOptional()
  @IsString()
  providerCode?: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsOptional()
  @IsString()
  volatility?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  minRtp?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  maxRtp?: number;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isMobile?: boolean;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isNew?: boolean;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  isFeatured?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  sort?: string = 'popularity_score';

  @IsOptional()
  @IsEnum(['asc', 'desc'])
  order?: 'asc' | 'desc' = 'desc';
}
