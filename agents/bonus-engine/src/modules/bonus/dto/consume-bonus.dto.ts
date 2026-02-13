import { IsString, IsUUID, IsNumber, IsOptional, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ConsumeBonusDto {
  @ApiProperty({ description: 'Player UUID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Tenant ID' })
  @IsString()
  tenantId: string;

  @ApiProperty({ description: 'Total bet amount' })
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({ description: 'Game code for contribution rate lookup' })
  @IsString()
  gameCode: string;

  @ApiPropertyOptional({ description: 'Game type: SLOT, TABLE, LIVE' })
  @IsString()
  @IsOptional()
  gameType?: string;

  @ApiProperty({ description: 'Unique bet ID for idempotency' })
  @IsString()
  betId: string;

  @ApiProperty({ description: 'Currency code' })
  @IsString()
  currency: string;
}

export class ReverseConsumptionDto {
  @ApiProperty({ description: 'Player UUID' })
  @IsUUID()
  playerId: string;

  @ApiProperty({ description: 'Unique bet ID of the original consumption' })
  @IsString()
  betId: string;

  @ApiProperty({ description: 'Amount of bonus that was deducted' })
  @IsNumber()
  @Min(0)
  bonusDeducted: number;

  @ApiPropertyOptional({ description: 'Player bonus ID to credit back' })
  @IsString()
  @IsOptional()
  playerBonusId?: string;

  @ApiProperty({ description: 'Reason for reversal' })
  @IsString()
  reason: string;
}

export class ReverseConsumptionResponseDto {
  @ApiProperty({ description: 'Whether the reversal was applied' })
  reversed: boolean;

  @ApiProperty({ description: 'Amount credited back to bonus balance' })
  amountCredited: number;

  @ApiPropertyOptional({ description: 'Bonus balance after reversal' })
  bonusBalanceAfter?: number;
}

export class ConsumeBonusResponseDto {
  @ApiProperty({ description: 'Amount deducted from bonus balance' })
  bonusDeducted: number;

  @ApiProperty({ description: 'Amount still needed from real wallet' })
  realMoneyNeeded: number;

  @ApiProperty({ description: 'Remaining bonus balance after deduction' })
  bonusBalanceAfter: number;

  @ApiPropertyOptional({ description: 'ID of the bonus that was consumed' })
  playerBonusId?: string;

  @ApiProperty({ description: 'Amount contributing to wagering requirement' })
  wageringContribution: number;
}
