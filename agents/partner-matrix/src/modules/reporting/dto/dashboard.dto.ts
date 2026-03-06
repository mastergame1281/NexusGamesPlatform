import { IsOptional, IsString } from 'class-validator';

export class PeriodMetricsQueryDto {
  @IsOptional()
  @IsString()
  currency?: string;
}

export interface PeriodData {
  period: string;
  count: number;
  amount: number;
}

export interface SummaryTotals {
  totalProfitLoss: number;
  totalJackpot: number;
  totalBonusRecycle: number;
  totalDeduction: number;
  totalRevenueTurnover: number;
  totalBonus: number;
  totalVipCashBonus: number;
  totalRevenueAdjustment: number;
  totalReferralCommission: number;
  totalPaymentFee: number;
  // Computed fields for dashboard display
  negativeCarryForward: number;
  totalNetProfit: number;
  commissionPercentage: number;
  earnings: number;
}

export interface CommissionBreakdown {
  pending: number;
  available: number;
  processingWithdrawal: number;
}

export interface PeriodMetricsResponse {
  // Period arrays (6 periods: Today, Yesterday, This Week, Last Week, This Month, Last Month)
  registeredUsers: PeriodData[];
  firstDeposit: PeriodData[];
  deposits: PeriodData[];
  withdrawals: PeriodData[];
  netGaming: PeriodData[];
  commission: PeriodData[];
  bonus: PeriodData[];
  vipCashBonus: PeriodData[];
  turnover: PeriodData[];

  // Comparison values
  lastPeriodCommission: number;
  lastPeriodPlayers: number;

  // Summary totals (all-time)
  summary: SummaryTotals;

  // Commission breakdown by status
  commissionBreakdown: CommissionBreakdown;
}
