export interface Campaign {
  id: string;
  name: string;
  type: 'bonus' | 'free_spins' | 'cashback' | 'tournament' | 'referral';
  status: 'draft' | 'scheduled' | 'active' | 'paused' | 'completed';
  startDate: Date;
  endDate: Date;
  targetAudience: string[];
  budget?: number;
  spent?: number;
  conversions?: number;
  revenue?: number;
}

export interface BonusConfig {
  bonusType: 'deposit' | 'no_deposit' | 'reload';
  amount: number;
  percentage?: number;
  maxBonus?: number;
  minDeposit?: number;
  wagerRequirement: number;
  validDays: number;
}

export interface PromotionStats {
  impressions: number;
  clicks: number;
  conversions: number;
  ctr: number;
  conversionRate: number;
  roi: number;
}
