import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Transaction, TransactionType, TransactionStatus } from '../transactions/entities/transaction.entity';
import { FinancialReportsQueryDto } from './dto/reports.dto';

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Transaction)
    private transactionRepository: Repository<Transaction>,
  ) {}

  async getFinancialReports(query: FinancialReportsQueryDto) {
    const {
      startDate,
      endDate,
      tenantId,
      currency = 'USD',
    } = query;

    // Default to last 30 days if no dates provided
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    // Build query conditions
    const whereConditions: any = {
      createdAt: Between(start, end),
    };

    if (tenantId) {
      whereConditions.tenantId = tenantId;
    }

    if (currency) {
      whereConditions.currency = currency;
    }

    // Get transaction summary
    const transactions = await this.transactionRepository.find({
      where: whereConditions,
      select: ['type', 'amount', 'status', 'currency', 'createdAt'],
    });

    // Calculate metrics
    const deposits = transactions.filter(t => t.type === TransactionType.DEPOSIT && t.status === TransactionStatus.SUCCESS);
    const withdrawals = transactions.filter(t => t.type === TransactionType.WITHDRAWAL && t.status === TransactionStatus.SUCCESS);
    const pending = transactions.filter(t => t.status === TransactionStatus.PENDING);
    const failed = transactions.filter(t => t.status === TransactionStatus.FAILED);

    const totalDeposits = deposits.reduce((sum, t) => sum + Number(t.amount), 0);
    const totalWithdrawals = withdrawals.reduce((sum, t) => sum + Number(t.amount), 0);
    const pendingAmount = pending.reduce((sum, t) => sum + Number(t.amount), 0);

    // Calculate daily breakdown
    const dailyData = this.calculateDailyBreakdown(transactions, start, end);

    // Transaction status breakdown
    const statusBreakdown = {
      completed: transactions.filter(t => t.status === TransactionStatus.SUCCESS).length,
      pending: pending.length,
      failed: failed.length,
      cancelled: transactions.filter(t => t.status === TransactionStatus.CANCELLED).length,
    };

    return {
      period: {
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      },
      currency,
      summary: {
        totalDeposits: totalDeposits.toFixed(2),
        totalWithdrawals: totalWithdrawals.toFixed(2),
        netRevenue: (totalDeposits - totalWithdrawals).toFixed(2),
        pendingAmount: pendingAmount.toFixed(2),
        transactionCount: transactions.length,
        depositsCount: deposits.length,
        withdrawalsCount: withdrawals.length,
      },
      statusBreakdown,
      dailyBreakdown: dailyData,
      byType: [
        {
          type: 'Deposits',
          amount: totalDeposits.toFixed(2),
          count: deposits.length,
          percentage: transactions.length > 0 ? Math.round((deposits.length / transactions.length) * 100) : 0,
        },
        {
          type: 'Withdrawals',
          amount: totalWithdrawals.toFixed(2),
          count: withdrawals.length,
          percentage: transactions.length > 0 ? Math.round((withdrawals.length / transactions.length) * 100) : 0,
        },
        {
          type: 'Pending',
          amount: pendingAmount.toFixed(2),
          count: pending.length,
          percentage: transactions.length > 0 ? Math.round((pending.length / transactions.length) * 100) : 0,
        },
      ],
    };
  }

  private calculateDailyBreakdown(transactions: Transaction[], start: Date, end: Date) {
    const dailyMap = new Map<string, { deposits: number; withdrawals: number; count: number }>();

    // Initialize all days in range
    const currentDate = new Date(start);
    while (currentDate <= end) {
      const dateKey = currentDate.toISOString().split('T')[0];
      dailyMap.set(dateKey, { deposits: 0, withdrawals: 0, count: 0 });
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Aggregate transactions by day
    transactions.forEach(transaction => {
      const dateKey = new Date(transaction.createdAt).toISOString().split('T')[0];
      const dayData = dailyMap.get(dateKey);

      if (dayData) {
        dayData.count++;
        if (transaction.type === TransactionType.DEPOSIT && transaction.status === TransactionStatus.SUCCESS) {
          dayData.deposits += Number(transaction.amount);
        } else if (transaction.type === TransactionType.WITHDRAWAL && transaction.status === TransactionStatus.SUCCESS) {
          dayData.withdrawals += Number(transaction.amount);
        }
      }
    });

    // Convert to array
    return Array.from(dailyMap.entries())
      .map(([date, data]) => ({
        date,
        deposits: data.deposits.toFixed(2),
        withdrawals: data.withdrawals.toFixed(2),
        net: (data.deposits - data.withdrawals).toFixed(2),
        transactionCount: data.count,
      }))
      .slice(0, 31); // Limit to 31 days max for response size
  }
}
