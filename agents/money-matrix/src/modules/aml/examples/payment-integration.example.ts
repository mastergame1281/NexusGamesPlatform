/**
 * EXAMPLE: How to integrate AML Monitoring with Payment Flows
 *
 * This file demonstrates how to integrate the AML Monitoring Service
 * into deposit and withdrawal processing flows.
 *
 * Location: This logic should be added to PaymentsService
 */

import { AMLMonitoringService } from '../services/aml-monitoring.service';
import { TransactionForAnalysis } from '../interfaces/aml-monitoring.interface';

/**
 * STEP 1: Inject AMLMonitoringService into PaymentsService
 *
 * In payments.service.ts constructor:
 *
 * constructor(
 *   // ... existing dependencies
 *   private readonly amlMonitoringService: AMLMonitoringService,
 * ) {}
 */

/**
 * STEP 2: Add AML check BEFORE processing deposit
 *
 * In initiateDeposit() method, add this AFTER validation but BEFORE creating transaction:
 */
async function exampleDepositWithAML(
  userId: string,
  tenantId: string,
  amount: number,
  currency: string,
  paymentMethod: string,
  userIp: string,
  countryCode: string,
  amlService: AMLMonitoringService,
) {
  // Prepare transaction for AML analysis
  const transactionForAnalysis: TransactionForAnalysis = {
    transactionId: 'temp-' + Date.now(), // Temporary ID, will be replaced with actual transaction ID
    playerId: userId,
    tenantId: tenantId,
    type: 'deposit',
    amount: amount,
    currency: currency,
    paymentMethod: paymentMethod,
    ipAddress: userIp,
    countryCode: countryCode,
    timestamp: new Date(),
  };

  // Run AML analysis
  const amlResult = await amlService.analyzeTransaction(transactionForAnalysis);

  // Handle AML result
  if (amlResult.action === 'block') {
    throw new Error(
      `Transaction blocked due to AML flags: ${amlResult.flags.map((f) => f.name).join(', ')}`,
    );
  }

  if (amlResult.action === 'review') {
    // For high-risk transactions, you might want to:
    // 1. Flag the transaction for manual review
    // 2. Notify compliance team
    // 3. Still allow the transaction but with additional monitoring
    console.log(
      `Transaction flagged for review: ${amlResult.flags.map((f) => f.name).join(', ')}`,
    );

    // Optionally, you could hold the deposit in a pending state
    // await amlService.flagForReview(actualTransactionId, amlResult.flags[0].description, tenantId);
  }

  // Log AML check
  console.log(`AML Check - Risk Level: ${amlResult.riskLevel}, Score: ${amlResult.riskScore}`);
  if (amlResult.requiresEDD) {
    console.log('Enhanced Due Diligence required for this player');
  }
  if (amlResult.requiresSAR) {
    console.log('SAR filing may be required');
  }

  // Continue with normal deposit processing...
  return amlResult;
}

/**
 * STEP 3: Add AML check for withdrawals
 *
 * In initiateWithdrawal() method:
 */
async function exampleWithdrawalWithAML(
  userId: string,
  tenantId: string,
  amount: number,
  currency: string,
  paymentMethod: string,
  userIp: string,
  countryCode: string,
  amlService: AMLMonitoringService,
) {
  const transactionForAnalysis: TransactionForAnalysis = {
    transactionId: 'temp-' + Date.now(),
    playerId: userId,
    tenantId: tenantId,
    type: 'withdrawal',
    amount: amount,
    currency: currency,
    paymentMethod: paymentMethod,
    ipAddress: userIp,
    countryCode: countryCode,
    timestamp: new Date(),
  };

  const amlResult = await amlService.analyzeTransaction(transactionForAnalysis);

  // Withdrawals typically have stricter AML requirements
  if (amlResult.action === 'block' || amlResult.action === 'review') {
    // For withdrawals, you might want to block even on 'review'
    throw new Error(
      `Withdrawal requires manual approval due to AML flags: ${amlResult.flags.map((f) => f.name).join(', ')}`,
    );
  }

  // Check for rapid withdrawal pattern
  const rapidWithdrawalFlag = amlResult.flags.find((f) => f.code === 'AML004');
  if (rapidWithdrawalFlag) {
    // Implement additional verification
    console.log('Rapid withdrawal detected - additional verification required');
  }

  return amlResult;
}

/**
 * STEP 4: Periodic risk score updates
 *
 * Create a scheduled task to update player risk scores:
 */
async function scheduleRiskScoreUpdates(amlService: AMLMonitoringService) {
  // This could be a cron job that runs daily
  // @Cron('0 2 * * *') // Run at 2 AM daily
  async function updatePlayerRiskScores() {
    // Get players who had transactions in last 24 hours
    // For each player:
    //   const riskScore = await amlService.getPlayerRiskScore(playerId, tenantId);
    //
    //   if (riskScore.riskLevel === 'high' || riskScore.riskLevel === 'critical') {
    //     // Notify compliance team
    //     // Consider enhanced monitoring
    //   }
  }
}

/**
 * STEP 5: SAR Generation workflow
 *
 * When multiple critical alerts are detected:
 */
async function handleHighRiskPlayer(
  playerId: string,
  tenantId: string,
  amlService: AMLMonitoringService,
) {
  // Get player risk score
  const riskScore = await amlService.getPlayerRiskScore(playerId, tenantId);

  // If player has critical risk level or multiple high-severity alerts
  if (
    riskScore.riskLevel === 'critical' ||
    riskScore.overallScore >= 80
  ) {
    // Generate SAR
    const sar = await amlService.generateSAR(
      playerId,
      tenantId,
      `Player risk score of ${riskScore.overallScore} triggered automatic SAR generation. Risk factors: ${riskScore.factors.map((f) => f.name).join(', ')}`,
    );

    console.log(`SAR generated: ${sar.reportId}`);

    // Notify compliance team
    // Block further transactions until review
    // etc.
  }
}

/**
 * COMPLETE INTEGRATION EXAMPLE for PaymentsService.initiateDeposit():
 */
async function completeDepositExample(
  // This shows where to insert AML checks in the existing flow
) {
  // ... existing code: verify player eligibility, validate payment method, etc.

  // INSERT AML CHECK HERE (after validation, before transaction creation):
  /*
  const transactionForAnalysis: TransactionForAnalysis = {
    transactionId: 'temp-' + Date.now(),
    playerId: userId,
    tenantId: tenantId,
    type: 'deposit',
    amount: dto.amount,
    currency: dto.currency,
    paymentMethod: paymentMethod.code,
    ipAddress: userIp || 'unknown',
    deviceFingerprint: dto.metadata?.deviceFingerprint,
    countryCode: dto.metadata?.countryCode,
    timestamp: new Date(),
    metadata: dto.metadata,
  };

  this.logger.log(`Running AML check for deposit: ${userId}`);
  const amlResult = await this.amlMonitoringService.analyzeTransaction(transactionForAnalysis);

  if (amlResult.action === 'block') {
    this.logger.warn(`Deposit blocked for ${userId}: ${amlResult.flags.map(f => f.name).join(', ')}`);
    throw new ForbiddenException(
      `Transaction blocked due to compliance requirements: ${amlResult.flags[0].description}`
    );
  }

  if (amlResult.action === 'review') {
    this.logger.warn(`Deposit flagged for review: ${userId} - ${amlResult.flags.map(f => f.name).join(', ')}`);
    // You can still process but flag for review
  }

  this.logger.log(`AML check passed: Risk Level ${amlResult.riskLevel}, Score ${amlResult.riskScore}`);
  */

  // ... continue with existing transaction creation and processing
}

export {
  exampleDepositWithAML,
  exampleWithdrawalWithAML,
  scheduleRiskScoreUpdates,
  handleHighRiskPlayer,
};
