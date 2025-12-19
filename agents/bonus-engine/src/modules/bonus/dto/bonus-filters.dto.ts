import { IsEnum, IsOptional } from 'class-validator';
import { BonusType, BonusStatus } from '../entities/bonus.entity';

export class BonusFiltersDto {
  @IsEnum(BonusStatus)
  @IsOptional()
  status?: BonusStatus;

  @IsEnum(BonusType)
  @IsOptional()
  type?: BonusType;
}
