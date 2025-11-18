import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Reconciliation, ReconciliationStatus } from '../entities/reconciliation.entity';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import Decimal from 'decimal.js';

@Injectable()
export class ReconciliationService {
  constructor(
    @InjectRepository(Reconciliation)
    private readonly reconciliationRepo: Repository<Reconciliation>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
  ) {}

  async reconcileProvider(providerId: string, date: Date): Promise<Reconciliation> {
    const provider = await this.providerRepo.findOne({ where: { id: providerId } });

    if (!provider) {
      throw new Error('Provider not found');
    }

    // Get all transactions for the provider on the date
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const transactions = await this.transactionRepo.find({
      where: {
        providerId,
        status: TransactionStatus.SUCCESS,
        completedAt: Between(startOfDay, endOfDay),
      },
    });

    // Calculate our totals
    const ourTotalAmount = transactions.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );

    // Get provider statement (mock)
    const providerStatement = await this.getProviderStatement(providerId, date);

    // Match transactions
    const matched: string[] = [];
    const unmatchedOurs: string[] = [];
    const unmatchedProvider: any[] = [];

    for (const transaction of transactions) {
      const providerTx = providerStatement.transactions.find(
        (pt: any) => pt.externalId === transaction.externalTransactionId
      );

      if (providerTx) {
        matched.push(transaction.id);

        // Mark transaction as reconciled
        await this.transactionRepo.update(transaction.id, {
          reconciled: true,
          reconciledAt: new Date(),
        });
      } else {
        unmatchedOurs.push(transaction.id);
      }
    }

    // Find provider transactions not in our system
    for (const providerTx of providerStatement.transactions) {
      const ourTx = transactions.find(
        t => t.externalTransactionId === providerTx.externalId
      );

      if (!ourTx) {
        unmatchedProvider.push(providerTx);
      }
    }

    const differenceAmount = ourTotalAmount.minus(providerStatement.totalAmount);

    const reconciliation = this.reconciliationRepo.create({
      providerId,
      reconciliationDate: date,
      totalTransactions: transactions.length,
      matchedTransactions: matched.length,
      unmatchedTransactions: unmatchedOurs.length + unmatchedProvider.length,
      ourTotalAmount: ourTotalAmount.toString(),
      providerTotalAmount: providerStatement.totalAmount,
      differenceAmount: differenceAmount.abs().toString(),
      unmatchedOurTransactions: unmatchedOurs,
      unmatchedProviderTransactions: unmatchedProvider,
      status: differenceAmount.abs().lt(0.01)
        ? ReconciliationStatus.MATCHED
        : ReconciliationStatus.UNMATCHED,
      reconciledAt: new Date(),
    });

    return this.reconciliationRepo.save(reconciliation);
  }

  async reconcileAllProviders(date: Date): Promise<Reconciliation[]> {
    const providers = await this.providerRepo.find({
      where: { isActive: true },
    });

    const reconciliations: Reconciliation[] = [];

    for (const provider of providers) {
      try {
        const reconciliation = await this.reconcileProvider(provider.id, date);
        reconciliations.push(reconciliation);
      } catch (error) {
        console.error(`Failed to reconcile provider ${provider.code}:`, error.message);
      }
    }

    return reconciliations;
  }

  async getReconciliationsByProvider(providerId: string, limit = 30): Promise<Reconciliation[]> {
    return this.reconciliationRepo.find({
      where: { providerId },
      order: { reconciliationDate: 'DESC' },
      take: limit,
    });
  }

  async getReconciliationsByDate(date: Date): Promise<Reconciliation[]> {
    return this.reconciliationRepo.find({
      where: { reconciliationDate: date },
      order: { createdAt: 'DESC' },
    });
  }

  async getUnmatchedReconciliations(): Promise<Reconciliation[]> {
    return this.reconciliationRepo.find({
      where: { status: ReconciliationStatus.UNMATCHED },
      order: { reconciliationDate: 'DESC' },
    });
  }

  async resolveDiscrepancy(
    reconciliationId: string,
    resolvedBy: string,
    notes: string
  ): Promise<Reconciliation> {
    await this.reconciliationRepo.update(reconciliationId, {
      status: ReconciliationStatus.RESOLVED,
      reconciledBy: resolvedBy,
      notes,
    });

    const reconciliation = await this.reconciliationRepo.findOne({ where: { id: reconciliationId } });
    if (!reconciliation) {
      throw new Error(`Reconciliation with id ${reconciliationId} not found`);
    }
    return reconciliation;
  }

  private async getProviderStatement(providerId: string, date: Date): Promise<any> {
    // Mock provider statement - in production, fetch from provider API
    await this.simulateDelay(2000);

    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const transactions = await this.transactionRepo.find({
      where: {
        providerId,
        status: TransactionStatus.SUCCESS,
        completedAt: Between(startOfDay, endOfDay),
      },
    });

    // Simulate 98% match rate
    const matchedTransactions = transactions
      .filter(() => Math.random() < 0.98)
      .map(t => ({
        externalId: t.externalTransactionId,
        amount: t.amount,
        currency: t.currency,
        timestamp: t.completedAt,
      }));

    const totalAmount = matchedTransactions.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );

    return {
      transactions: matchedTransactions,
      totalAmount: totalAmount.toString(),
      statementDate: date,
    };
  }

  async generateReconciliationReport(startDate: Date, endDate: Date): Promise<any> {
    const reconciliations = await this.reconciliationRepo.find({
      where: {
        reconciliationDate: Between(startDate, endDate),
      },
      relations: ['provider'],
    });

    const summary = {
      totalReconciliations: reconciliations.length,
      matched: reconciliations.filter(r => r.status === ReconciliationStatus.MATCHED).length,
      unmatched: reconciliations.filter(r => r.status === ReconciliationStatus.UNMATCHED).length,
      disputed: reconciliations.filter(r => r.status === ReconciliationStatus.DISPUTED).length,
      resolved: reconciliations.filter(r => r.status === ReconciliationStatus.RESOLVED).length,
      totalDifference: reconciliations.reduce(
        (sum, r) => sum.plus(r.differenceAmount),
        new Decimal(0)
      ).toString(),
      byProvider: {} as Record<string, {
        reconciliations: number;
        matched: number;
        unmatched: number;
        totalDifference: string;
      }>,
    };

    // Group by provider
    for (const reconciliation of reconciliations) {
      const providerId = reconciliation.providerId;

      if (!summary.byProvider[providerId]) {
        summary.byProvider[providerId] = {
          reconciliations: 0,
          matched: 0,
          unmatched: 0,
          totalDifference: '0',
        };
      }

      summary.byProvider[providerId].reconciliations++;

      if (reconciliation.status === ReconciliationStatus.MATCHED) {
        summary.byProvider[providerId].matched++;
      } else if (reconciliation.status === ReconciliationStatus.UNMATCHED) {
        summary.byProvider[providerId].unmatched++;
      }

      summary.byProvider[providerId].totalDifference = new Decimal(
        summary.byProvider[providerId].totalDifference
      ).plus(reconciliation.differenceAmount).toString();
    }

    return summary;
  }

  private simulateDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
