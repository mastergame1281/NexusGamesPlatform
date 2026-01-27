import { ApiProperty } from '@nestjs/swagger';

export class CommissionByStatusDto {
  @ApiProperty({ description: 'Amount of pending commissions' })
  PENDING: number;

  @ApiProperty({ description: 'Amount of approved commissions' })
  APPROVED: number;

  @ApiProperty({ description: 'Amount of processing commissions' })
  PROCESSING: number;

  @ApiProperty({ description: 'Amount of paid commissions' })
  PAID: number;
}

export class CommissionByTypeDto {
  @ApiProperty({ description: 'Profit/Loss based commission amount' })
  PROFIT_LOSS: number;

  @ApiProperty({ description: 'Bonus commission amount' })
  BONUS: number;

  @ApiProperty({ description: 'VIP cash bonus commission amount' })
  VIP_CASH_BONUS: number;

  @ApiProperty({ description: 'Revenue adjustment commission amount' })
  REVENUE_ADJUSTMENT: number;

  @ApiProperty({ description: 'Referral commission amount' })
  REFERRAL_COMMISSION: number;

  @ApiProperty({ description: 'Payment fee commission amount' })
  PAYMENT_FEE: number;
}

export class CommissionSummaryResponseDto {
  @ApiProperty({ description: 'Total commission amount' })
  total: number;

  @ApiProperty({ description: 'Total number of commission records' })
  count: number;

  @ApiProperty({ description: 'Currency code (e.g., BDT, USD)' })
  currency: string;

  @ApiProperty({ type: CommissionByStatusDto, description: 'Commission breakdown by status' })
  byStatus: CommissionByStatusDto;

  @ApiProperty({ type: CommissionByTypeDto, description: 'Commission breakdown by type' })
  byType: CommissionByTypeDto;

  @ApiProperty({ description: 'Negative carryforward amount from previous periods' })
  negativeCarryForward: number;

  @ApiProperty({ description: 'Total earnings (same as total commission)' })
  earnings: number;

  @ApiProperty({ description: 'Total turnover (betting volume)' })
  turnover: number;

  @ApiProperty({ description: 'Total profit/loss from player activity' })
  totalProfitLoss: number;

  @ApiProperty({ description: 'Total net revenue' })
  revenue: number;
}

export interface CommissionSummaryResponse {
  total: number;
  count: number;
  currency: string;
  byStatus: {
    PENDING: number;
    APPROVED: number;
    PROCESSING: number;
    PAID: number;
  };
  byType: {
    PROFIT_LOSS: number;
    BONUS: number;
    VIP_CASH_BONUS: number;
    REVENUE_ADJUSTMENT: number;
    REFERRAL_COMMISSION: number;
    PAYMENT_FEE: number;
  };
  negativeCarryForward: number;
  earnings: number;
  turnover: number;
  totalProfitLoss: number;
  revenue: number;
}
