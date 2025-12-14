import { IsString, IsDateString, IsOptional, IsNumber, Min } from 'class-validator';

export class DateRange {
  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}

export class ReconcileRoundsDto {
  @IsString()
  providerId: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsOptional()
  @IsString()
  tenantId?: string;
}

export class ReconciliationResult {
  providerId: string;
  dateRange: DateRange;
  ourRounds: number;
  providerRounds: number;
  matched: number;
  discrepancies: RoundDiscrepancy[];
  totalBetOurs: number;
  totalBetProvider: number;
  totalWinOurs: number;
  totalWinProvider: number;
  reconciliationDate: Date;
}

export class RoundDiscrepancy {
  roundId: string;
  type: 'missing_ours' | 'missing_provider' | 'amount_mismatch';
  ourAmount?: number;
  providerAmount?: number;
  details: string;
}

export class ProviderRound {
  roundId: string;
  playerId: string;
  gameId: string;
  totalBet: number;
  totalWin: number;
  currency: string;
  status: string;
  timestamp: Date;
}

export class ReconciliationStats {
  totalRounds: number;
  reconciledRounds: number;
  unreconciledRounds: number;
  reconciliationRate: number;
  lastReconciliation?: Date;
}

export class ReconciliationAlert {
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  discrepancyCount: number;
  totalAmountDifference: number;
  providerId: string;
  dateRange: DateRange;
}
