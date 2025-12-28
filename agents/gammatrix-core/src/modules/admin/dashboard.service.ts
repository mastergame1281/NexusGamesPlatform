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

  async getDashboardStats(tenantId: string): Promise<DashboardStats> {
    // Get total players
    const totalPlayers = await this.playerRepository.count({
      where: { tenantId }
    });

    // Get active players (logged in within last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const activePlayers = await this.playerRepository.count({
      where: [
        { tenantId, status: PlayerStatus.ACTIVE, lastLoginAt: MoreThan(thirtyDaysAgo) },
        { tenantId, status: PlayerStatus.ACTIVE }
      ]
    });

    // Get total transactions count (filter by tenant via wallet->player join)
    const totalTransactions = await this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('p.tenant_id = :tenantId', { tenantId })
      .getCount();

    // Calculate total revenue from deposits (filter by tenant)
    const revenueResult = await this.transactionRepository
      .createQueryBuilder('transaction')
      .innerJoin('wallets', 'w', 'transaction.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .select('COALESCE(SUM(transaction.amount), 0)', 'total')
      .where('transaction.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('transaction.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('p.tenant_id = :tenantId', { tenantId })
      .getRawOne();

    const totalRevenue = parseFloat(revenueResult?.total || '0');

    // Get recent players (last 10)
    const recentPlayers = await this.playerRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      take: 10,
      select: ['id', 'email', 'username', 'firstName', 'lastName', 'status', 'createdAt', 'lastLoginAt', 'vipTier'],
    });

    // Get recent transactions (last 10, filter by tenant)
    const recentTransactions = await this.transactionRepository
      .createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('p.tenant_id = :tenantId', { tenantId })
      .orderBy('t.created_at', 'DESC')
      .limit(10)
      .select(['t.id', 't.wallet_id', 't.type', 't.amount', 't.currency', 't.status', 't.created_at', 't.description'])
      .getRawMany()
      .then(results => results.map(r => ({
        id: r.t_id,
        walletId: r.t_wallet_id,
        type: r.t_type,
        amount: r.t_amount,
        currency: r.t_currency,
        status: r.t_status,
        createdAt: r.t_created_at,
        description: r.t_description
      })));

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
