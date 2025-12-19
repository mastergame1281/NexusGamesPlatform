export interface CommissionCalculatedEvent {
  eventType: 'partner.commission.calculated';
  commissionId: string;
  affiliateId: string;
  affiliateCode: string;
  periodStart: Date;
  periodEnd: Date;
  dealType: 'REVENUE_SHARE' | 'CPA' | 'HYBRID';
  grossAmount: number;
  netAmount: number;
  currency: string;
  breakdown: {
    ggr: number;
    playerCount: number;
    ftdCount: number;
    cpaAmount?: number;
    revShareAmount?: number;
    deductions?: number;
  };
  timestamp: Date;
}

export interface CommissionApprovedEvent {
  eventType: 'partner.commission.approved';
  commissionId: string;
  affiliateId: string;
  amount: number;
  currency: string;
  approvedBy: string;
  timestamp: Date;
}

export interface PaymentInitiatedEvent {
  eventType: 'partner.payment.initiated';
  paymentId: string;
  affiliateId: string;
  commissionIds: string[];
  amount: number;
  currency: string;
  paymentMethod: string;
  timestamp: Date;
}

export interface PaymentCompletedEvent {
  eventType: 'partner.payment.completed';
  paymentId: string;
  affiliateId: string;
  amount: number;
  currency: string;
  transactionRef: string;
  timestamp: Date;
}

export interface FraudDetectedEvent {
  eventType: 'partner.fraud.detected';
  affiliateId: string;
  playerId?: string;
  alertType: 'SELF_REFERRAL' | 'BONUS_ABUSE' | 'MULTI_ACCOUNT' | 'UNUSUAL_PATTERN';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  evidence: Record<string, unknown>;
  timestamp: Date;
}
