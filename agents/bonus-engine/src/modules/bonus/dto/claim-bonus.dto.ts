import { IsUUID, IsOptional, IsNumber, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ClaimBonusDto {
  @ApiProperty({ description: 'ID of the bonus to claim' })
  @IsUUID()
  bonusId: string;

  @ApiPropertyOptional({ description: 'Player ID - optional if extracted from JWT token' })
  @IsUUID()
  @IsOptional()
  playerId?: string;

  @ApiPropertyOptional({ description: 'Bonus code if required by the bonus' })
  @IsString()
  @IsOptional()
  bonusCode?: string;

  @ApiPropertyOptional({ description: 'Deposit amount for deposit-based bonuses' })
  @IsNumber()
  @IsOptional()
  depositAmount?: number;
}
