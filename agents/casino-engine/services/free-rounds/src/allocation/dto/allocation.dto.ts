import {
  IsString,
  IsNumber,
  IsOptional,
  IsArray,
  IsUUID,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateAllocationDto {
  @IsUUID()
  campaignId: string;

  @IsString()
  playerId: string;
}

export class BulkAllocateDto {
  @IsUUID()
  campaignId: string;

  @IsArray()
  @IsString({ each: true })
  playerIds: string[];
}

export class UseRoundDto {
  @IsString()
  gameId: string;

  @IsNumber()
  @Min(0)
  betAmount: number;

  @IsNumber()
  @Min(0)
  winAmount: number;

  @IsOptional()
  @IsString()
  roundId?: string;
}

export class CancelAllocationDto {
  @IsString()
  reason: string;
}

export class AllocationQueryDto {
  @IsOptional()
  @IsString()
  playerId?: string;

  @IsOptional()
  @IsString()
  campaignId?: string;

  @IsOptional()
  @IsString()
  status?: string;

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
  limit?: number = 50;
}
