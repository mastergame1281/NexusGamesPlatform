import { Injectable, Logger } from '@nestjs/common';
import { KnockService, KnockTriggerResult } from './knock.service';

/**
 * Workflow keys for different notification types
 * These should match workflows configured in Knock dashboard
 */
export enum WorkflowKey {
  // Transactional
  DEPOSIT_CONFIRMED = 'deposit-confirmed',
  WITHDRAWAL_CONFIRMED = 'withdrawal-confirmed',
  WITHDRAWAL_PENDING = 'withdrawal-pending',
  BET_WON = 'bet-won',
  JACKPOT_WON = 'jackpot-won',

  // Responsible Gaming (mandatory - cannot be disabled)
  SESSION_REMINDER = 'rg-session-reminder',
  DEPOSIT_LIMIT_WARNING = 'rg-deposit-limit-warning',
  LOSS_LIMIT_WARNING = 'rg-loss-limit-warning',
  REALITY_CHECK = 'rg-reality-check',
  SELF_EXCLUSION_NOTICE = 'rg-self-exclusion',
  COOLING_OFF_REMINDER = 'rg-cooling-off',

  // Account
  ACCOUNT_VERIFIED = 'account-verified',
  PASSWORD_CHANGED = 'password-changed',
  LOGIN_NEW_DEVICE = 'login-new-device',
  KYC_APPROVED = 'kyc-approved',
  KYC_REJECTED = 'kyc-rejected',

  // Promotions (requires consent)
  BONUS_AVAILABLE = 'promo-bonus-available',
  FREE_SPINS = 'promo-free-spins',
  TOURNAMENT_INVITE = 'promo-tournament-invite',

  // System
  MAINTENANCE_NOTICE = 'system-maintenance',
  TERMS_UPDATE = 'system-terms-update',

  // Email Verification
  EMAIL_VERIFICATION = 'email-verification',

  // SMS Verification
  SMS_VERIFICATION = 'sms-verification',
  SMS_LOGIN_2FA = 'sms-login-2fa',
  SMS_WITHDRAWAL_CONFIRM = 'sms-withdrawal-confirm',
  SMS_PASSWORD_RESET = 'sms-password-reset',
}

export interface TransactionData {
  amount: number;
  currency: string;
  transactionId: string;
  method?: string;
}

export interface WinData {
  amount: number;
  currency: string;
  gameId: string;
  gameName: string;
  betId?: string;
}

export interface RGData {
  sessionDuration?: number;
  limitAmount?: number;
  limitPeriod?: string;
  currentSpend?: number;
  cooldownEndDate?: string;
}

@Injectable()
export class KnockWorkflowService {
  private readonly logger = new Logger(KnockWorkflowService.name);

  constructor(private readonly knock: KnockService) {}

  // ============ Transactional Notifications ============

  async notifyDepositConfirmed(
    userId: string,
    data: TransactionData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.DEPOSIT_CONFIRMED, [userId], {
      amount: data.amount,
      currency: data.currency,
      transaction_id: data.transactionId,
      method: data.method,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifyWithdrawalConfirmed(
    userId: string,
    data: TransactionData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.WITHDRAWAL_CONFIRMED, [userId], {
      amount: data.amount,
      currency: data.currency,
      transaction_id: data.transactionId,
      method: data.method,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifyWithdrawalPending(
    userId: string,
    data: TransactionData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.WITHDRAWAL_PENDING, [userId], {
      amount: data.amount,
      currency: data.currency,
      transaction_id: data.transactionId,
      estimated_time: '24-48 hours',
    }, { tenant: tenantId });
  }

  async notifyBetWon(
    userId: string,
    data: WinData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.BET_WON, [userId], {
      amount: data.amount,
      currency: data.currency,
      game_id: data.gameId,
      game_name: data.gameName,
      bet_id: data.betId,
    }, { tenant: tenantId });
  }

  async notifyJackpotWon(
    userId: string,
    data: WinData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.JACKPOT_WON, [userId], {
      amount: data.amount,
      currency: data.currency,
      game_id: data.gameId,
      game_name: data.gameName,
      jackpot_type: 'progressive',
    }, { tenant: tenantId });
  }

  // ============ Responsible Gaming Notifications ============
  // These are mandatory and bypass user preferences

  async notifySessionReminder(
    userId: string,
    data: RGData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(
      WorkflowKey.SESSION_REMINDER,
      [userId],
      {
        session_duration_minutes: data.sessionDuration,
        message: this.getSessionReminderMessage(data.sessionDuration || 0),
      },
      { tenant: tenantId, cancellationKey: `session-${userId}` },
    );
  }

  async notifyDepositLimitWarning(
    userId: string,
    data: RGData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.DEPOSIT_LIMIT_WARNING, [userId], {
      limit_amount: data.limitAmount,
      limit_period: data.limitPeriod,
      current_spend: data.currentSpend,
      percentage_used: data.limitAmount
        ? Math.round(((data.currentSpend || 0) / data.limitAmount) * 100)
        : 0,
    }, { tenant: tenantId });
  }

  async notifyLossLimitWarning(
    userId: string,
    data: RGData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.LOSS_LIMIT_WARNING, [userId], {
      limit_amount: data.limitAmount,
      limit_period: data.limitPeriod,
      current_losses: data.currentSpend,
      percentage_used: data.limitAmount
        ? Math.round(((data.currentSpend || 0) / data.limitAmount) * 100)
        : 0,
    }, { tenant: tenantId });
  }

  async notifyRealityCheck(
    userId: string,
    data: RGData & { netPosition: number; currency: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.REALITY_CHECK, [userId], {
      session_duration_minutes: data.sessionDuration,
      net_position: data.netPosition,
      currency: data.currency,
      formatted_duration: this.formatDuration(data.sessionDuration || 0),
    }, { tenant: tenantId });
  }

  async notifySelfExclusion(
    userId: string,
    data: { period: string; endDate: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.SELF_EXCLUSION_NOTICE, [userId], {
      period: data.period,
      end_date: data.endDate,
      support_url: '/support/responsible-gaming',
    }, { tenant: tenantId });
  }

  async notifyCoolingOffReminder(
    userId: string,
    data: RGData,
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.COOLING_OFF_REMINDER, [userId], {
      cooldown_end_date: data.cooldownEndDate,
    }, { tenant: tenantId });
  }

  // ============ Account Notifications ============

  async notifyAccountVerified(userId: string, tenantId?: string): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.ACCOUNT_VERIFIED, [userId], {
      verified_at: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifyPasswordChanged(userId: string, tenantId?: string): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.PASSWORD_CHANGED, [userId], {
      changed_at: new Date().toISOString(),
      support_url: '/support/security',
    }, { tenant: tenantId });
  }

  async notifyNewDeviceLogin(
    userId: string,
    data: { device: string; location: string; ip: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.LOGIN_NEW_DEVICE, [userId], {
      device: data.device,
      location: data.location,
      ip_address: data.ip,
      login_time: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifyKYCApproved(
    userId: string,
    data: { level: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.KYC_APPROVED, [userId], {
      verification_level: data.level,
      approved_at: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifyKYCRejected(
    userId: string,
    data: { reason: string; canRetry: boolean },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.KYC_REJECTED, [userId], {
      reason: data.reason,
      can_retry: data.canRetry,
      support_url: '/support/verification',
    }, { tenant: tenantId });
  }

  // ============ Promotional Notifications ============

  async notifyBonusAvailable(
    userId: string,
    data: { bonusId: string; bonusName: string; amount: number; currency: string; expiresAt: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.BONUS_AVAILABLE, [userId], {
      bonus_id: data.bonusId,
      bonus_name: data.bonusName,
      amount: data.amount,
      currency: data.currency,
      expires_at: data.expiresAt,
    }, { tenant: tenantId });
  }

  async notifyFreeSpins(
    userId: string,
    data: { count: number; gameId: string; gameName: string; expiresAt: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.FREE_SPINS, [userId], {
      spin_count: data.count,
      game_id: data.gameId,
      game_name: data.gameName,
      expires_at: data.expiresAt,
    }, { tenant: tenantId });
  }

  async notifyTournamentInvite(
    userId: string,
    data: { tournamentId: string; name: string; prizePool: number; currency: string; startsAt: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.TOURNAMENT_INVITE, [userId], {
      tournament_id: data.tournamentId,
      tournament_name: data.name,
      prize_pool: data.prizePool,
      currency: data.currency,
      starts_at: data.startsAt,
    }, { tenant: tenantId });
  }

  // ============ System Notifications ============

  async notifyMaintenance(
    userIds: string[],
    data: { startTime: string; endTime: string; description: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.MAINTENANCE_NOTICE, userIds, {
      start_time: data.startTime,
      end_time: data.endTime,
      description: data.description,
    }, { tenant: tenantId });
  }

  async notifyTermsUpdate(
    userIds: string[],
    data: { effectiveDate: string; summary: string },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.TERMS_UPDATE, userIds, {
      effective_date: data.effectiveDate,
      summary: data.summary,
      terms_url: '/legal/terms',
    }, { tenant: tenantId });
  }

  // ============ Email Verification ============

  async notifyEmailVerification(
    userId: string,
    data: { otp: string; email: string; expiresInMinutes: number },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.EMAIL_VERIFICATION, [userId], {
      otp: data.otp,
      email: data.email,
      expires_in: `${data.expiresInMinutes} minutes`,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  // ============ SMS Notifications ============

  async notifySmsVerification(
    userId: string,
    data: { otp: string; phone: string; expiresInMinutes: number },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.SMS_VERIFICATION, [userId], {
      otp: data.otp,
      phone: data.phone,
      expires_in: `${data.expiresInMinutes} minutes`,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifySmsLogin2fa(
    userId: string,
    data: { otp: string; phone: string; expiresInMinutes: number },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.SMS_LOGIN_2FA, [userId], {
      otp: data.otp,
      phone: data.phone,
      expires_in: `${data.expiresInMinutes} minutes`,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifySmsWithdrawalConfirm(
    userId: string,
    data: { otp: string; phone: string; amount: number; currency: string; expiresInMinutes: number },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.SMS_WITHDRAWAL_CONFIRM, [userId], {
      otp: data.otp,
      phone: data.phone,
      amount: data.amount,
      currency: data.currency,
      expires_in: `${data.expiresInMinutes} minutes`,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  async notifySmsPasswordReset(
    userId: string,
    data: { otp: string; phone: string; expiresInMinutes: number },
    tenantId?: string,
  ): Promise<KnockTriggerResult> {
    return this.knock.triggerWorkflow(WorkflowKey.SMS_PASSWORD_RESET, [userId], {
      otp: data.otp,
      phone: data.phone,
      expires_in: `${data.expiresInMinutes} minutes`,
      timestamp: new Date().toISOString(),
    }, { tenant: tenantId });
  }

  // ============ Helpers ============

  private getSessionReminderMessage(durationMinutes: number): string {
    const hours = Math.floor(durationMinutes / 60);
    if (hours < 1) return `You've been playing for ${durationMinutes} minutes`;
    if (hours === 1) return `You've been playing for 1 hour`;
    return `You've been playing for ${hours} hours`;
  }

  private formatDuration(minutes: number): string {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours === 0) return `${mins}m`;
    if (mins === 0) return `${hours}h`;
    return `${hours}h ${mins}m`;
  }
}
