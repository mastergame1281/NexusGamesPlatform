export enum ReconciliationAuditEvent {
  RECONCILIATION_STARTED = 'RECONCILIATION_STARTED',
  RECONCILIATION_COMPLETED = 'RECONCILIATION_COMPLETED',
  RECONCILIATION_FAILED = 'RECONCILIATION_FAILED',
  RECONCILIATION_DISCREPANCY = 'RECONCILIATION_DISCREPANCY',
  ROUND_CREATED = 'ROUND_CREATED',
  ROUND_UPDATED = 'ROUND_UPDATED',
  ROUND_CLOSED = 'ROUND_CLOSED',
  ROUND_RECONCILED = 'ROUND_RECONCILED',
  MANUAL_RECONCILIATION = 'MANUAL_RECONCILIATION',
  RECONCILIATION_ALERT_TRIGGERED = 'RECONCILIATION_ALERT_TRIGGERED'
}

export interface AuditEventPayload {
  event: ReconciliationAuditEvent;
  timestamp: Date;
  providerId?: string;
  roundId?: string;
  tenantId?: string;
  playerId?: string;
  details: Record<string, any>;
  severity?: 'info' | 'warning' | 'error' | 'critical';
}

export class AuditLogger {
  /**
   * Log reconciliation audit event
   */
  static log(payload: AuditEventPayload): void {
    // TODO: Integrate with actual audit service
    console.log('[AUDIT]', JSON.stringify({
      ...payload,
      timestamp: payload.timestamp.toISOString()
    }));

    // Could send to:
    // - Kafka topic for audit events
    // - Dedicated audit database
    // - External SIEM system
    // - CloudWatch / DataDog
  }

  /**
   * Log reconciliation started
   */
  static logReconciliationStarted(
    providerId: string,
    dateRange: { startDate: string; endDate: string }
  ): void {
    this.log({
      event: ReconciliationAuditEvent.RECONCILIATION_STARTED,
      timestamp: new Date(),
      providerId,
      details: {
        dateRange
      },
      severity: 'info'
    });
  }

  /**
   * Log reconciliation completed
   */
  static logReconciliationCompleted(
    providerId: string,
    result: {
      matched: number;
      discrepancies: number;
      ourRounds: number;
      providerRounds: number;
    }
  ): void {
    this.log({
      event: ReconciliationAuditEvent.RECONCILIATION_COMPLETED,
      timestamp: new Date(),
      providerId,
      details: result,
      severity: 'info'
    });
  }

  /**
   * Log reconciliation discrepancy
   */
  static logDiscrepancy(
    providerId: string,
    roundId: string,
    discrepancy: {
      type: string;
      ourAmount?: number;
      providerAmount?: number;
      details: string;
    }
  ): void {
    this.log({
      event: ReconciliationAuditEvent.RECONCILIATION_DISCREPANCY,
      timestamp: new Date(),
      providerId,
      roundId,
      details: discrepancy,
      severity: 'warning'
    });
  }

  /**
   * Log manual reconciliation
   */
  static logManualReconciliation(
    roundId: string,
    providerId: string,
    notes: string,
    userId?: string
  ): void {
    this.log({
      event: ReconciliationAuditEvent.MANUAL_RECONCILIATION,
      timestamp: new Date(),
      roundId,
      providerId,
      details: {
        notes,
        userId
      },
      severity: 'info'
    });
  }

  /**
   * Log reconciliation alert
   */
  static logAlert(
    providerId: string,
    alert: {
      severity: string;
      message: string;
      discrepancyCount: number;
      totalAmountDifference: number;
    }
  ): void {
    this.log({
      event: ReconciliationAuditEvent.RECONCILIATION_ALERT_TRIGGERED,
      timestamp: new Date(),
      providerId,
      details: alert,
      severity: alert.severity as any
    });
  }

  /**
   * Log round created
   */
  static logRoundCreated(
    roundId: string,
    providerId: string,
    playerId: string,
    tenantId: string,
    totalBet: number
  ): void {
    this.log({
      event: ReconciliationAuditEvent.ROUND_CREATED,
      timestamp: new Date(),
      roundId,
      providerId,
      playerId,
      tenantId,
      details: {
        totalBet
      },
      severity: 'info'
    });
  }

  /**
   * Log round closed
   */
  static logRoundClosed(
    roundId: string,
    providerId: string,
    playerId: string,
    tenantId: string,
    totalBet: number,
    totalWin: number
  ): void {
    this.log({
      event: ReconciliationAuditEvent.ROUND_CLOSED,
      timestamp: new Date(),
      roundId,
      providerId,
      playerId,
      tenantId,
      details: {
        totalBet,
        totalWin,
        netResult: totalWin - totalBet
      },
      severity: 'info'
    });
  }
}
