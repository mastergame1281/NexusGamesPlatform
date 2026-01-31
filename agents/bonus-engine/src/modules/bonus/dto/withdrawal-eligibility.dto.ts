import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ActiveBonusDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  wageringRequired: number;

  @ApiProperty()
  wageringCompleted: number;

  @ApiProperty()
  wageringRemaining: number;
}

export class DepositWageringDto {
  @ApiProperty()
  required: number;

  @ApiProperty()
  completed: number;

  @ApiProperty()
  remaining: number;
}

export class WithdrawalEligibilityResponseDto {
  @ApiProperty()
  canWithdraw: boolean;

  @ApiPropertyOptional()
  reason?: string;

  @ApiPropertyOptional({ type: ActiveBonusDto })
  activeBonus?: ActiveBonusDto;

  @ApiPropertyOptional({ type: DepositWageringDto })
  depositWagering?: DepositWageringDto;
}
