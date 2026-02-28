import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { Player, PlayerStatus } from '../player/entities/player.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transaction/entities/transaction.entity';

export interface DashboardStats {
  totalPlayers: number;
  activePlayers: number;
  newPlayersToday: number;
  newPlayersYesterday: number;
  revenueToday: number;
  revenueYesterday: number;
  ggr: number;
  ngr: number;
  totalRevenue: number;
  totalDeposits: number;
  totalWithdrawals: number;
  totalTransactions: number;
  pendingWithdrawals: number;
  pendingKyc: number;
  revenueTrend: { date: string; amount: number }[];
  registrationTrend: { date: string; count: number }[];
  topGames: { game: string; revenue: number }[];
  recentTransactions: Partial<Transaction>[];
  currencyBreakdown: { currency: string; amount: number }[];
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
    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayMidnight = new Date(todayMidnight);
    yesterdayMidnight.setDate(yesterdayMidnight.getDate() - 1);
    const sevenDaysAgo = new Date(todayMidnight);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      totalPlayers,
      activePlayers,
      newPlayersToday,
      newPlayersYesterday,
      pendingKyc,
      revenueTodayResult,
      revenueYesterdayResult,
      totalRevenueResult,
      totalDepositsResult,
      totalWithdrawalsResult,
      totalTransactions,
      pendingWithdrawals,
      ggrResult,
      bonusAwardsResult,
      revenueTrend,
      registrationTrend,
      topGames,
      recentTransactions,
      currencyBreakdown,
    ] = await Promise.all([
      // totalPlayers
      this.playerRepository.count({ where: { tenantId } }),

      // activePlayers (logged in within last 30 days)
      this.playerRepository.count({
        where: [
          { tenantId, status: PlayerStatus.ACTIVE, lastLoginAt: MoreThan(thirtyDaysAgo) },
          { tenantId, status: PlayerStatus.ACTIVE },
        ],
      }),

      // newPlayersToday
      this.playerRepository
        .createQueryBuilder('p')
        .where('p.tenant_id = :tenantId', { tenantId })
        .andWhere('p.created_at >= :todayMidnight', { todayMidnight })
        .getCount(),

      // newPlayersYesterday
      this.playerRepository
        .createQueryBuilder('p')
        .where('p.tenant_id = :tenantId', { tenantId })
        .andWhere('p.created_at >= :yesterdayMidnight', { yesterdayMidnight })
        .andWhere('p.created_at < :todayMidnight', { todayMidnight })
        .getCount(),

      // pendingKyc
      this.playerRepository
        .createQueryBuilder('p')
        .where('p.tenant_id = :tenantId', { tenantId })
        .andWhere('p.kyc_verified = false')
        .andWhere('p.status != :closed', { closed: PlayerStatus.CLOSED })
        .getCount(),

      // revenueToday (completed deposits today)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.type = :type', { type: TransactionType.DEPOSIT })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .andWhere('t.created_at >= :todayMidnight', { todayMidnight })
        .getRawOne(),

      // revenueYesterday (completed deposits yesterday)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.type = :type', { type: TransactionType.DEPOSIT })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .andWhere('t.created_at >= :yesterdayMidnight', { yesterdayMidnight })
        .andWhere('t.created_at < :todayMidnight', { todayMidnight })
        .getRawOne(),

      // totalRevenue (all completed deposits)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.type = :type', { type: TransactionType.DEPOSIT })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .getRawOne(),

      // totalDeposits (sum of all completed deposits)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.type = :type', { type: TransactionType.DEPOSIT })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .getRawOne(),

      // totalWithdrawals (sum of all completed withdrawals)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.type = :type', { type: TransactionType.WITHDRAWAL })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .getRawOne(),

      // totalTransactions count
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .where('p.tenant_id = :tenantId', { tenantId })
        .getCount(),

      // pendingWithdrawals count
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .where('t.type = :type', { type: TransactionType.WITHDRAWAL })
        .andWhere('t.status = :status', { status: TransactionStatus.PENDING })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .getCount(),

      // GGR: SUM(completed bets) - SUM(completed wins)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select(`COALESCE(SUM(CASE WHEN t.type = '${TransactionType.BET}' THEN t.amount ELSE 0 END), 0)`, 'totalBets')
        .addSelect(`COALESCE(SUM(CASE WHEN t.type = '${TransactionType.WIN}' THEN t.amount ELSE 0 END), 0)`, 'totalWins')
        .where('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .getRawOne(),

      // Bonus awards total (for NGR calculation)
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.type = :type', { type: TransactionType.BONUS_AWARD })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .getRawOne(),

      // revenueTrend: last 7 days completed deposits grouped by day
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('DATE(t.created_at)', 'date')
        .addSelect('COALESCE(SUM(t.amount), 0)', 'amount')
        .where('t.type = :type', { type: TransactionType.DEPOSIT })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .andWhere('t.created_at >= :sevenDaysAgo', { sevenDaysAgo })
        .groupBy('DATE(t.created_at)')
        .orderBy('DATE(t.created_at)', 'ASC')
        .getRawMany(),

      // registrationTrend: last 7 days player registrations grouped by day
      this.playerRepository
        .createQueryBuilder('p')
        .select('DATE(p.created_at)', 'date')
        .addSelect('COUNT(*)', 'count')
        .where('p.tenant_id = :tenantId', { tenantId })
        .andWhere('p.created_at >= :sevenDaysAgo', { sevenDaysAgo })
        .groupBy('DATE(p.created_at)')
        .orderBy('DATE(p.created_at)', 'ASC')
        .getRawMany(),

      // topGames: top 10 games by revenue from transaction metadata
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select("t.metadata->>'gameId'", 'game')
        .addSelect('COALESCE(SUM(t.amount), 0)', 'revenue')
        .where('t.type = :type', { type: TransactionType.BET })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .andWhere("t.metadata->>'gameId' IS NOT NULL")
        .groupBy("t.metadata->>'gameId'")
        .orderBy('revenue', 'DESC')
        .limit(10)
        .getRawMany()
        .catch(() => []),

      // recentTransactions (last 10)
      this.transactionRepository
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
          description: r.t_description,
        }))),

      // currencyBreakdown: deposit amounts grouped by currency
      this.transactionRepository
        .createQueryBuilder('t')
        .innerJoin('wallets', 'w', 't.wallet_id = w.id')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .select('t.currency', 'currency')
        .addSelect('COALESCE(SUM(t.amount), 0)', 'amount')
        .where('t.type = :type', { type: TransactionType.DEPOSIT })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('p.tenant_id = :tenantId', { tenantId })
        .groupBy('t.currency')
        .orderBy('amount', 'DESC')
        .getRawMany(),
    ]);

    const ggr = parseFloat(ggrResult?.totalBets || '0') - parseFloat(ggrResult?.totalWins || '0');
    const ngr = ggr - parseFloat(bonusAwardsResult?.total || '0');

    return {
      totalPlayers,
      activePlayers,
      newPlayersToday,
      newPlayersYesterday,
      revenueToday: parseFloat(revenueTodayResult?.total || '0'),
      revenueYesterday: parseFloat(revenueYesterdayResult?.total || '0'),
      ggr,
      ngr,
      totalRevenue: parseFloat(totalRevenueResult?.total || '0'),
      totalDeposits: parseFloat(totalDepositsResult?.total || '0'),
      totalWithdrawals: parseFloat(totalWithdrawalsResult?.total || '0'),
      totalTransactions,
      pendingWithdrawals,
      pendingKyc,
      revenueTrend: revenueTrend.map(r => ({
        date: r.date,
        amount: parseFloat(r.amount || '0'),
      })),
      registrationTrend: registrationTrend.map(r => ({
        date: r.date,
        count: parseInt(r.count, 10),
      })),
      topGames: topGames.map(r => ({
        game: r.game,
        revenue: parseFloat(r.revenue || '0'),
      })),
      recentTransactions,
      currencyBreakdown: currencyBreakdown.map(r => ({
        currency: r.currency,
        amount: parseFloat(r.amount || '0'),
      })),
    };
  }
}
