import { Injectable, NotFoundException, ConflictException, ForbiddenException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual, Like, ILike } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Player, PlayerStatus } from '../player/entities/player.entity';
import { Wallet, WalletStatus } from '../wallet/entities/wallet.entity';
import { Transaction, TransactionType, TransactionStatus } from '../transaction/entities/transaction.entity';
import { Admin, AdminRole, AdminStatus } from '../auth/entities/admin.entity';
import { AuditLog, AuditAction, AuditLevel } from '../audit/entities/audit-log.entity';
import { WalletService } from '../wallet/wallet.service';
import {
  WalletQueryDto,
  AdjustWalletDto,
  PlayerSearchDto,
  DailySettlementQueryDto,
  DailySettlementReport,
  ListAdminUsersDto,
  CreateAdminUserDto,
  UpdateAdminUserDto,
  AuditLogQueryDto,
  ReportsQueryDto,
  ReportType,
  WithdrawalsQueryDto,
  WithdrawalStatus,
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
    @InjectRepository(Admin)
    private adminRepo: Repository<Admin>,
    @InjectRepository(AuditLog)
    private auditLogRepo: Repository<AuditLog>,
    private walletService: WalletService,
  ) {}

  // ============================================
  // Admin User Management
  // ============================================

  async listAdminUsers(query: ListAdminUsersDto) {
    const qb = this.adminRepo.createQueryBuilder('a');

    if (query.tenantId) {
      qb.andWhere('a.tenant_id = :tenantId', { tenantId: query.tenantId });
    }

    if (query.role) {
      qb.andWhere('a.role = :role', { role: query.role });
    }

    if (query.status) {
      qb.andWhere('a.status = :status', { status: query.status });
    }

    if (query.search) {
      qb.andWhere('(LOWER(a.email) LIKE LOWER(:search) OR LOWER(a.name) LIKE LOWER(:search))', {
        search: `%${query.search}%`,
      });
    }

    const [data, total] = await qb
      .orderBy('a.createdAt', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 100)
      .getManyAndCount();

    return { data, total, limit: query.limit || 100, offset: query.offset || 0 };
  }

  async createAdminUser(dto: CreateAdminUserDto, createdBy?: string) {
    const existing = await this.adminRepo.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException(`Admin with email ${dto.email} already exists`);
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const admin = this.adminRepo.create({
      email: dto.email,
      name: dto.name,
      password: hashedPassword,
      role: dto.role,
      permissions: dto.permissions || [],
      status: AdminStatus.ACTIVE,
      tenantId: dto.tenantId,
    });

    const saved = await this.adminRepo.save(admin);
    this.logger.log(`Admin user created: ${saved.email} by ${createdBy || 'system'}`);

    const { password, ...result } = saved;
    return result;
  }

  async updateAdminUser(id: string, dto: UpdateAdminUserDto, updatedBy?: string, tenantId?: string) {
    const where: any = { id };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const admin = await this.adminRepo.findOne({ where });
    if (!admin) {
      throw new NotFoundException(`Admin ${id} not found`);
    }

    const oldValues = { ...admin };

    if (dto.name !== undefined) admin.name = dto.name;
    if (dto.role !== undefined) admin.role = dto.role;
    if (dto.status !== undefined) admin.status = dto.status;
    if (dto.permissions !== undefined) admin.permissions = dto.permissions;
    if (dto.password) {
      admin.password = await bcrypt.hash(dto.password, 10);
    }

    const saved = await this.adminRepo.save(admin);
    this.logger.log(`Admin user updated: ${saved.email} by ${updatedBy || 'system'}`);

    const { password, ...result } = saved;
    return result;
  }

  async deleteAdminUser(id: string, deletedBy?: string, tenantId?: string) {
    const where: any = { id };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const admin = await this.adminRepo.findOne({ where });
    if (!admin) {
      throw new NotFoundException(`Admin ${id} not found`);
    }

    await this.adminRepo.remove(admin);
    this.logger.log(`Admin user deleted: ${admin.email} by ${deletedBy || 'system'}`);

    return { success: true, deletedId: id };
  }

  async getAdminUser(id: string, tenantId?: string) {
    const where: any = { id };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const admin = await this.adminRepo.findOne({ where });
    if (!admin) {
      throw new NotFoundException(`Admin ${id} not found`);
    }
    return admin;
  }

  // ============================================
  // Audit Logs
  // ============================================

  async getAuditLogs(query: AuditLogQueryDto) {
    const qb = this.auditLogRepo.createQueryBuilder('a');

    if (query.tenantId) {
      qb.andWhere('a.tenant_id = :tenantId', { tenantId: query.tenantId });
    }

    if (query.action) {
      qb.andWhere('a.action = :action', { action: query.action });
    }

    if (query.level) {
      qb.andWhere('a.level = :level', { level: query.level });
    }

    if (query.entityType) {
      qb.andWhere('a.entity_type = :entityType', { entityType: query.entityType });
    }

    if (query.entityId) {
      qb.andWhere('a.entity_id = :entityId', { entityId: query.entityId });
    }

    if (query.adminId) {
      qb.andWhere('a.admin_id = :adminId', { adminId: query.adminId });
    }

    if (query.playerId) {
      qb.andWhere('a.player_id = :playerId', { playerId: query.playerId });
    }

    if (query.startDate) {
      qb.andWhere('a.created_at >= :startDate', { startDate: new Date(query.startDate) });
    }

    if (query.endDate) {
      qb.andWhere('a.created_at <= :endDate', { endDate: new Date(query.endDate) });
    }

    const [data, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(query.offset || 0)
      .take(query.limit || 100)
      .getManyAndCount();

    return { data, total, limit: query.limit || 100, offset: query.offset || 0 };
  }

  async getWallets(query: WalletQueryDto) {
    if (query.tenantId) {
      // Join through player to filter by tenant
      const qb = this.walletRepo.createQueryBuilder('w')
        .innerJoin('players', 'p', 'w.player_id = p.id')
        .where('p.tenant_id = :tenantId', { tenantId: query.tenantId });

      if (query.playerId) qb.andWhere('w.player_id = :playerId', { playerId: query.playerId });
      if (query.currency) qb.andWhere('w.currency = :currency', { currency: query.currency });
      if (query.status) qb.andWhere('w.status = :status', { status: query.status });

      const [data, total] = await qb
        .orderBy('w.updated_at', 'DESC')
        .skip(query.offset || 0)
        .take(query.limit || 100)
        .getManyAndCount();

      return { data, total, limit: query.limit || 100, offset: query.offset || 0 };
    }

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

  async adjustWallet(walletId: string, dto: AdjustWalletDto, tenantId?: string) {
    const wallet = await this.walletRepo.findOne({ where: { id: walletId } });
    if (!wallet) {
      throw new NotFoundException(`Wallet ${walletId} not found`);
    }

    // Verify wallet belongs to the tenant
    if (tenantId) {
      const player = await this.playerRepo.findOne({ where: { id: wallet.playerId } });
      if (!player || player.tenantId !== tenantId) {
        throw new ForbiddenException('Wallet does not belong to your tenant');
      }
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

    if (query.tenantId) {
      qb.andWhere('p.tenant_id = :tenantId', { tenantId: query.tenantId });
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

    // Get completed transactions for the day, filtered by tenant
    const transactionsQb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('t.created_at BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.currency = :currency', { currency });

    if (query.tenantId) {
      transactionsQb.andWhere('p.tenant_id = :tenantId', { tenantId: query.tenantId });
    }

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
    const activePlayersQb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('t.created_at BETWEEN :start AND :end', { start: startOfDay, end: endOfDay });

    if (query.tenantId) {
      activePlayersQb.andWhere('p.tenant_id = :tenantId', { tenantId: query.tenantId });
    }

    const activePlayersResult = await activePlayersQb
      .select('COUNT(DISTINCT w.player_id)', 'count')
      .getRawOne();

    // New registrations
    const newRegWhere: any = {
      createdAt: Between(startOfDay, endOfDay),
    };
    if (query.tenantId) {
      newRegWhere.tenantId = query.tenantId;
    }
    const newRegistrations = await this.playerRepo.count({ where: newRegWhere });

    // First time depositors (players who made their first deposit today)
    const ftdQb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('t.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.created_at BETWEEN :start AND :end', { start: startOfDay, end: endOfDay })
      .andWhere(`w.player_id NOT IN (
        SELECT DISTINCT w2.player_id FROM transactions t2
        INNER JOIN wallets w2 ON t2.wallet_id = w2.id
        WHERE t2.type = :type
        AND t2.status = :status
        AND t2.created_at < :start
      )`);

    if (query.tenantId) {
      ftdQb.andWhere('p.tenant_id = :tenantId', { tenantId: query.tenantId });
    }

    const firstTimeDepositorsResult = await ftdQb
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

  // ============================================
  // Reports
  // ============================================

  async getReports(query: ReportsQueryDto) {
    // Default to last 7 days if dates not provided
    const now = new Date();
    const endDate = query.endDate ? new Date(query.endDate) : now;
    const startDate = query.startDate
      ? new Date(query.startDate)
      : new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const currency = query.currency || 'USD';
    const reportType = query.type || ReportType.REVENUE;

    switch (reportType) {
      case ReportType.REVENUE:
        return this.getRevenueReport(startDate, endDate, currency, query.tenantId, query.groupBy);
      case ReportType.REGISTRATIONS:
        return this.getRegistrationsReport(startDate, endDate, query.tenantId, query.groupBy);
      case ReportType.DEPOSITS:
        return this.getDepositsReport(startDate, endDate, currency, query.tenantId, query.groupBy);
      case ReportType.WITHDRAWALS:
        return this.getWithdrawalsReport(startDate, endDate, currency, query.tenantId, query.groupBy);
      default:
        return { type: reportType, message: 'Report type not implemented' };
    }
  }

  private async getRevenueReport(startDate: Date, endDate: Date, currency: string, tenantId?: string, groupBy?: string) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('t.created_at BETWEEN :start AND :end', { start: startDate, end: endDate })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.currency = :currency', { currency });

    if (tenantId) {
      qb.andWhere('p.tenant_id = :tenantId', { tenantId });
    }

    const transactions = await qb.getMany();

    const bets = transactions.filter(t => t.type === TransactionType.BET);
    const wins = transactions.filter(t => t.type === TransactionType.WIN);
    const deposits = transactions.filter(t => t.type === TransactionType.DEPOSIT);
    const withdrawals = transactions.filter(t => t.type === TransactionType.WITHDRAWAL);

    const totalBets = bets.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
    const totalWins = wins.reduce((sum, t) => sum + Number(t.amount), 0);
    const totalDeposits = deposits.reduce((sum, t) => sum + Number(t.amount), 0);
    const totalWithdrawals = withdrawals.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

    return {
      type: ReportType.REVENUE,
      period: { startDate, endDate },
      currency,
      summary: {
        ggr: totalBets - totalWins,
        ngr: totalBets - totalWins, // simplified, would include bonuses
        totalBets,
        totalWins,
        totalDeposits,
        totalWithdrawals,
        netCashflow: totalDeposits - totalWithdrawals,
      },
    };
  }

  private async getRegistrationsReport(startDate: Date, endDate: Date, tenantId?: string, groupBy?: string) {
    const qb = this.playerRepo.createQueryBuilder('p')
      .where('p.created_at BETWEEN :start AND :end', { start: startDate, end: endDate });

    if (tenantId) {
      qb.andWhere('p.tenant_id = :tenantId', { tenantId });
    }

    const players = await qb.getMany();

    return {
      type: ReportType.REGISTRATIONS,
      period: { startDate, endDate },
      summary: {
        totalRegistrations: players.length,
        verified: players.filter(p => p.emailVerified).length,
        active: players.filter(p => p.status === PlayerStatus.ACTIVE).length,
      },
    };
  }

  private async getDepositsReport(startDate: Date, endDate: Date, currency: string, tenantId?: string, groupBy?: string) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('t.created_at BETWEEN :start AND :end', { start: startDate, end: endDate })
      .andWhere('t.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.currency = :currency', { currency });

    if (tenantId) {
      qb.andWhere('p.tenant_id = :tenantId', { tenantId });
    }

    const deposits = await qb.getMany();

    const total = deposits.reduce((sum, t) => sum + Number(t.amount), 0);

    return {
      type: ReportType.DEPOSITS,
      period: { startDate, endDate },
      currency,
      summary: {
        count: deposits.length,
        total,
        average: deposits.length > 0 ? total / deposits.length : 0,
      },
    };
  }

  private async getWithdrawalsReport(startDate: Date, endDate: Date, currency: string, tenantId?: string, groupBy?: string) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .innerJoin('wallets', 'w', 't.wallet_id = w.id')
      .innerJoin('players', 'p', 'w.player_id = p.id')
      .where('t.created_at BETWEEN :start AND :end', { start: startDate, end: endDate })
      .andWhere('t.type = :type', { type: TransactionType.WITHDRAWAL })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.currency = :currency', { currency });

    if (tenantId) {
      qb.andWhere('p.tenant_id = :tenantId', { tenantId });
    }

    const withdrawals = await qb.getMany();

    const total = withdrawals.reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);

    return {
      type: ReportType.WITHDRAWALS,
      period: { startDate, endDate },
      currency,
      summary: {
        count: withdrawals.length,
        total,
        average: withdrawals.length > 0 ? total / withdrawals.length : 0,
      },
    };
  }

  // ============================================
  // Withdrawals Management
  // ============================================

  async getPendingWithdrawals(query: WithdrawalsQueryDto) {
    const qb = this.transactionRepo.createQueryBuilder('t')
      .leftJoinAndSelect('t.wallet', 'w')
      .where('t.type = :type', { type: TransactionType.WITHDRAWAL });

    // Default to pending if no status specified
    const status = query.status || WithdrawalStatus.PENDING;
    qb.andWhere('t.status = :status', { status: status.toLowerCase() });

    if (query.tenantId) {
      qb.innerJoin('players', 'p', 'w.player_id = p.id')
        .andWhere('p.tenant_id = :tenantId', { tenantId: query.tenantId });
    }

    if (query.playerId) {
      qb.andWhere('w.player_id = :playerId', { playerId: query.playerId });
    }

    if (query.minAmount) {
      qb.andWhere('ABS(t.amount) >= :minAmount', { minAmount: query.minAmount });
    }

    if (query.maxAmount) {
      qb.andWhere('ABS(t.amount) <= :maxAmount', { maxAmount: query.maxAmount });
    }

    if (query.startDate) {
      qb.andWhere('t.created_at >= :startDate', { startDate: new Date(query.startDate) });
    }

    if (query.endDate) {
      qb.andWhere('t.created_at <= :endDate', { endDate: new Date(query.endDate) });
    }

    const [data, total] = await qb
      .orderBy('t.created_at', 'ASC') // oldest first for processing
      .skip(query.offset || 0)
      .take(query.limit || 100)
      .getManyAndCount();

    return {
      data: data.map(t => ({
        ...t,
        playerId: t.wallet?.playerId,
      })),
      total,
      limit: query.limit || 100,
      offset: query.offset || 0,
    };
  }
}
