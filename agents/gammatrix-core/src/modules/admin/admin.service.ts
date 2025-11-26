import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual, Like, ILike } from 'typeorm';
import { Player, PlayerStatus } from '../player/entities/player.entity';
import { Wallet, WalletStatus } from '../wallet/entities/wallet.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transaction/entities/transaction.entity';
import { WalletService } from '../wallet/wallet.service';
import {
  WalletQueryDto,
  AdjustWalletDto,
  PlayerSearchDto,
  DailySettlementQueryDto,
  DailySettlementReport,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    @InjectRepository(Wallet)
    private walletRepo: Repository<Wallet>,
    @InjectRepository(Transaction)
    private transactionRepo: Repository<Transaction>,
    private walletService: WalletService,
  ) {}

  async getWallets(query: WalletQueryDto) {
    const where: any = {};

    if (query.playerId) where.playerId = query.playerId;
    if (query.currency) where.currency = query.currency;
    if (query.status) where.status = query.status;

    const [data, total] = await this.walletRepo.findAndCount({
      where,
      order: { updatedAt: 'DESC' },
      skip: query.offset || 0,
      take: query.limit || 100,
    });

    return {
      data,
      total,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }

  async adjustWallet(walletId: string, dto: AdjustWalletDto) {
    const wallet = await this.walletRepo.findOne({ where: { id: walletId } });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }

    const metadata = {
      adjustmentReason: dto.reason,
      adjustedBy: dto.adminId || 'system',
      ticketId: dto.ticketId,
      isManualAdjustment: true,
    };

    let result;
    if (dto.amount > 0) {
      result = await this.walletService.credit(walletId, dto.amount, dto.type, metadata);
      this.logger.log(`Admin credit: wallet=${walletId} amount=${dto.amount} by=${dto.adminId} reason=${dto.reason}`);
    } else {
      result = await this.walletService.debit(walletId, Math.abs(dto.amount), dto.type, metadata);
      this.logger.log(`Admin debit: wallet=${walletId} amount=${dto.amount} by=${dto.adminId} reason=${dto.reason}`);
    }

    return {
      success: true,
      wallet: result,
      adjustment: {
        amount: dto.amount,
        type: dto.type,
        reason: dto.reason,
        adminId: dto.adminId,
        ticketId: dto.ticketId,
      },
    };
  }

  async searchPlayers(query: PlayerSearchDto) {
    const qb = this.playerRepo.createQueryBuilder('p');

    if (query.email) {
      qb.andWhere('LOWER(p.email) LIKE LOWER(:email)', { email: `%${query.email}%` });
    }

    if (query.username) {
      qb.andWhere('LOWER(p.username) LIKE LOWER(:username)', { username: `%${query.username}%` });
    }

    if (query.firstName) {
      qb.andWhere('LOWER(p.first_name) LIKE LOWER(:firstName)', { firstName: `%${query.firstName}%` });
    }

    if (query.lastName) {
      qb.andWhere('LOWER(p.last_name) LIKE LOWER(:lastName)', { lastName: `%${query.lastName}%` });
    }

    if (query.status) {
      qb.andWhere('p.status = :status', { status: query.status });
    }

    if (query.vipTier) {
      qb.andWhere('p.vip_tier = :vipTier', { vipTier: query.vipTier });
    }

    if (query.registeredAfter) {
      qb.andWhere('p.created_at >= :after', { after: new Date(query.registeredAfter) });
    }

    if (query.registeredBefore) {
      qb.andWhere('p.created_at <= :before', { before: new Date(query.registeredBefore) });
    }

    const [data, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 100)
      .getManyAndCount();

    return {
      data,
      total,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }

  async getDailySettlement(query: DailySettlementQueryDto): Promise<DailySettlementReport> {
    const date = new Date(query.date);
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const currency = query.currency || 'USD';

    // Get completed transactions for the day
    const transactionsQb = this.transactionRepo.createQueryBuilder('t')
      .where('t.created_at BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.currency = :currency', { currency });

    // Deposits
    const deposits = await transactionsQb.clone()
      .andWhere('t.type = :type', { type: TransactionType.DEPOSIT })
      .select('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'total')
      .addSelect('COALESCE(AVG(t.amount), 0)', 'average')
      .getRawOne();

    // Withdrawals
    const withdrawals = await transactionsQb.clone()
      .andWhere('t.type = :type', { type: TransactionType.WITHDRAWAL })
      .select('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(ABS(t.amount)), 0)', 'total')
      .addSelect('COALESCE(AVG(ABS(t.amount)), 0)', 'average')
      .getRawOne();

    // Bets
    const bets = await transactionsQb.clone()
      .andWhere('t.type = :type', { type: TransactionType.BET })
      .select('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(ABS(t.amount)), 0)', 'total')
      .getRawOne();

    // Wins
    const wins = await transactionsQb.clone()
      .andWhere('t.type = :type', { type: TransactionType.WIN })
      .select('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(t.amount), 0)', 'total')
      .getRawOne();

    // Total transaction count
    const totalCount = await transactionsQb.clone().getCount();

    // Active players (had transactions today)
    const activePlayersResult = await this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .where('t.created_at BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
      .select('COUNT(DISTINCT w.player_id)', 'count')
      .getRawOne();

    // New registrations
    const newRegistrations = await this.playerRepo.count({
      where: {
        createdAt: Between(startOfDay, endOfDay),
      },
    });

    // First time depositors (players who made their first deposit today)
    const firstTimeDepositorsResult = await this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .where('t.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.created_at BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
      .andWhere(`w.player_id NOT IN (
        SELECT DISTINCT w2.player_id FROM transactions t2
        INNER JOIN wallets w2 ON t2.wallet_id = w2.id
        WHERE t2.type = :type
        AND t2.status = :status
        AND t2.created_at < :start
      )`)
      .select('COUNT(DISTINCT w.player_id)', 'count')
      .getRawOne();

    const totalDeposits = parseFloat(deposits.total) || 0;
    const totalWithdrawals = parseFloat(withdrawals.total) || 0;
    const totalBets = parseFloat(bets.total) || 0;
    const totalWins = parseFloat(wins.total) || 0;
    const ggr = totalBets - totalWins;

    return {
      date: query.date,
      currency,
      summary: {
        totalDeposits,
        totalWithdrawals,
        totalBets,
        totalWins,
        netRevenue: ggr,
        transactionCount: totalCount,
      },
      deposits: {
        count: parseInt(deposits.count) || 0,
        total: totalDeposits,
        average: parseFloat(deposits.average) || 0,
      },
      withdrawals: {
        count: parseInt(withdrawals.count) || 0,
        total: totalWithdrawals,
        average: parseFloat(withdrawals.average) || 0,
      },
      gaming: {
        betCount: parseInt(bets.count) || 0,
        betTotal: totalBets,
        winCount: parseInt(wins.count) || 0,
        winTotal: totalWins,
        ggr,
      },
      players: {
        activeCount: parseInt(activePlayersResult?.count) || 0,
        newRegistrations,
        firstTimeDepositors: parseInt(firstTimeDepositorsResult?.count) || 0,
      },
    };
  }
}
