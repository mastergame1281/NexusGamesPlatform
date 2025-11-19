import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { Player, PlayerStatus } from '../player/entities/player.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transaction/entities/transaction.entity';

export interface DashboardStats {
  totalPlayers: number;
  activePlayers: number;
  totalRevenue: number;
  totalTransactions: number;
  recentPlayers: Partial<Player>[];
  recentTransactions: Partial<Transaction>[];
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
  ) {}

  async getDashboardStats(): Promise<DashboardStats> {
    // Get total players
    const totalPlayers = await this.playerRepository.count();

    // Get active players (logged in within last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const activePlayers = await this.playerRepository.count({
      where: [
        { status: PlayerStatus.ACTIVE, lastLoginAt: MoreThan(thirtyDaysAgo) },
        { status: PlayerStatus.ACTIVE }
      ]
    });

    // Get total transactions count
    const totalTransactions = await this.transactionRepository.count();

    // Calculate total revenue from deposits
    const revenueResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .select('COALESCE(SUM(transaction.amount), 0)', 'total')
      .where('transaction.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('transaction.status = :status', { status: TransactionStatus.COMPLETED })
      .getRawOne();

    const totalRevenue = parseFloat(revenueResult?.total || '0');

    // Get recent players (last 10)
    const recentPlayers = await this.playerRepository.find({
      order: { createdAt: 'DESC' },
      take: 10,
      select: ['id', 'email', 'username', 'firstName', 'lastName', 'status', 'createdAt', 'lastLoginAt', 'vipTier'],
    });

    // Get recent transactions (last 10)
    const recentTransactions = await this.transactionRepository.find({
      order: { createdAt: 'DESC' },
      take: 10,
      select: ['id', 'walletId', 'type', 'amount', 'currency', 'status', 'createdAt', 'description'],
    });

    return {
      totalPlayers,
      activePlayers,
      totalRevenue,
      totalTransactions,
      recentPlayers,
      recentTransactions,
    };
  }
}
