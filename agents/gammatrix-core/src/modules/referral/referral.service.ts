import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, IsNull, DataSource } from 'typeorm';
import { Referral, ReferralStatus } from './entities/referral.entity';
import { Player } from '../player/entities/player.entity';
import { WalletService } from '../wallet/wallet.service';
import { randomBytes } from 'crypto';

export interface ReferralStats {
  referralCode: string;
  referralLink: string;
  referralCount: number;
  todayRewards: number;
  yesterdayRewards: number;
  availableCashRewards: number;
  lifetimeRewards: number;
}

export interface ReferralRecord {
  id: string;
  bonusType: string;
  invitedUsers: number;
  rewardAmount: number;
  status: string;
  createdAt: Date;
}

@Injectable()
export class ReferralService {
  private readonly logger = new Logger(ReferralService.name);
  private readonly baseUrl = process.env.FRONTEND_URL || 'https://nexusgames.xyz';

  constructor(
    @InjectRepository(Referral)
    private referralRepository: Repository<Referral>,
    @InjectRepository(Player)
    private playerRepository: Repository<Player>,
    private walletService: WalletService,
    private dataSource: DataSource,
  ) {}

  /**
   * Generate a unique referral code for a player
   */
  async generateReferralCode(playerId: string): Promise<{ code: string; link: string }> {
    this.logger.log(`Generating referral code for player: ${playerId}`);

    // Check if player already has a referral code
    const existing = await this.referralRepository.findOne({
      where: { referrerId: playerId, referredId: IsNull() },
    });

    if (existing) {
      return {
        code: existing.referralCode,
        link: `${this.baseUrl}/register?ref=${existing.referralCode}`,
      };
    }

    // Generate unique code
    const code = this.generateUniqueCode();

    const player = await this.playerRepository.findOne({ where: { id: playerId } });
    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }

    // Create referral entry as template
    const referral = this.referralRepository.create({
      tenantId: player.tenantId,
      referrerId: playerId,
      referralCode: code,
      status: ReferralStatus.PENDING,
      currency: player.currency,
    });

    await this.referralRepository.save(referral);

    return {
      code,
      link: `${this.baseUrl}/register?ref=${code}`,
    };
  }

  /**
   * Get referral statistics for a player
   */
  async getReferralStats(playerId: string): Promise<ReferralStats> {
    this.logger.log(`Getting referral stats for player: ${playerId}`);

    const player = await this.playerRepository.findOne({ where: { id: playerId } });
    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }

    // Get or create referral code
    let referralCode = await this.getPlayerReferralCode(playerId);
    if (!referralCode) {
      const generated = await this.generateReferralCode(playerId);
      referralCode = generated.code;
    }

    // Get completed referrals
    const completedReferrals = await this.referralRepository.find({
      where: { referrerId: playerId, status: ReferralStatus.COMPLETED },
    });

    // Calculate stats
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    const todayRewards = completedReferrals
      .filter(r => r.completedAt && r.completedAt >= todayStart)
      .reduce((sum, r) => sum + Number(r.rewardAmount), 0);

    const yesterdayRewards = completedReferrals
      .filter(r => r.completedAt && r.completedAt >= yesterdayStart && r.completedAt < todayStart)
      .reduce((sum, r) => sum + Number(r.rewardAmount), 0);

    const availableCashRewards = completedReferrals
      .filter(r => !r.rewardClaimed)
      .reduce((sum, r) => sum + Number(r.rewardAmount), 0);

    const lifetimeRewards = completedReferrals
      .reduce((sum, r) => sum + Number(r.rewardAmount), 0);

    return {
      referralCode,
      referralLink: `${this.baseUrl}/register?ref=${referralCode}`,
      referralCount: completedReferrals.length,
      todayRewards,
      yesterdayRewards,
      availableCashRewards,
      lifetimeRewards,
    };
  }

  /**
   * Get referral records for a player
   */
  async getReferralRecords(
    playerId: string,
    params?: { bonusType?: string; status?: string; page?: number; limit?: number },
  ): Promise<{ records: ReferralRecord[]; total: number; page: number; limit: number }> {
    this.logger.log(`Getting referral records for player: ${playerId}`);

    const page = params?.page || 1;
    const limit = params?.limit || 20;
    const skip = (page - 1) * limit;

    const queryBuilder = this.referralRepository
      .createQueryBuilder('referral')
      .where('referral.referrer_id = :playerId', { playerId })
      .andWhere('referral.referred_id IS NOT NULL');

    if (params?.status && params.status !== 'all') {
      queryBuilder.andWhere('referral.status = :status', { status: params.status.toUpperCase() });
    }

    if (params?.bonusType && params.bonusType !== 'all') {
      queryBuilder.andWhere('referral.bonus_type = :bonusType', { bonusType: params.bonusType });
    }

    const [referrals, total] = await queryBuilder
      .orderBy('referral.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const records: ReferralRecord[] = referrals.map(r => ({
      id: r.id,
      bonusType: r.bonusType || 'Referral Bonus',
      invitedUsers: 1,
      rewardAmount: Number(r.rewardAmount),
      status: r.status.toLowerCase(),
      createdAt: r.createdAt,
    }));

    return { records, total, page, limit };
  }

  /**
   * Claim available referral rewards
   */
  async claimRewards(playerId: string): Promise<{ success: boolean; amount: number }> {
    this.logger.log(`Claiming referral rewards for player: ${playerId}`);

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const unclaimedReferrals = await queryRunner.manager.find(Referral, {
        where: {
          referrerId: playerId,
          status: ReferralStatus.COMPLETED,
          rewardClaimed: false,
        },
        lock: { mode: 'pessimistic_write' },
      });

      if (unclaimedReferrals.length === 0) {
        await queryRunner.rollbackTransaction();
        throw new BadRequestException('No rewards available to claim');
      }

      const totalAmount = unclaimedReferrals.reduce((sum, r) => sum + Number(r.rewardAmount), 0);

      // Credit to player's wallet
      const player = await this.playerRepository.findOne({ where: { id: playerId } });
      if (!player) {
        await queryRunner.rollbackTransaction();
        throw new NotFoundException(`Player ${playerId} not found`);
      }

      // Get player's main wallet
      const wallets = await this.walletService.findByPlayer(playerId);
      const mainWallet = wallets.find(w => w.currency === player.currency) || wallets[0];

      if (mainWallet) {
        await this.walletService.credit(
          mainWallet.id,
          totalAmount,
          'REFERRAL_BONUS' as any,
          {
            transactionId: `REF-CLAIM-${Date.now()}`,
            description: `Referral rewards claim - ${unclaimedReferrals.length} referrals`,
          },
        );
      }

      // Mark all as claimed
      await queryRunner.manager.update(
        Referral,
        { id: In(unclaimedReferrals.map(r => r.id)) },
        { rewardClaimed: true, claimedAt: new Date() },
      );

      await queryRunner.commitTransaction();
      return { success: true, amount: totalAmount };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error;
      }
      this.logger.error(`Failed to claim rewards: ${error.message}`);
      throw new BadRequestException('Failed to claim rewards');
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Process a referral when a new player registers with a referral code
   */
  async processReferral(referralCode: string, referredPlayerId: string, tenantId: string): Promise<void> {
    this.logger.log(`Processing referral code: ${referralCode} for player: ${referredPlayerId}`);

    const referralTemplate = await this.referralRepository.findOne({
      where: { referralCode, referredId: IsNull() },
    });

    if (!referralTemplate) {
      this.logger.warn(`Invalid referral code: ${referralCode}`);
      return;
    }

    // Create completed referral record
    const referral = this.referralRepository.create({
      tenantId,
      referrerId: referralTemplate.referrerId,
      referredId: referredPlayerId,
      referralCode,
      status: ReferralStatus.COMPLETED,
      bonusType: 'Registration Bonus',
      rewardAmount: 100, // Default reward amount - can be configured
      currency: referralTemplate.currency,
      completedAt: new Date(),
    });

    await this.referralRepository.save(referral);
    this.logger.log(`Referral processed successfully for referrer: ${referralTemplate.referrerId}`);
  }

  /**
   * Get player's referral code
   */
  private async getPlayerReferralCode(playerId: string): Promise<string | null> {
    const referral = await this.referralRepository.findOne({
      where: { referrerId: playerId },
      order: { createdAt: 'ASC' },
    });
    return referral?.referralCode || null;
  }

  /**
   * Generate unique 6-character code
   */
  private generateUniqueCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    const bytes = randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += chars[bytes[i] % chars.length];
    }
    return code;
  }
}

// TypeORM In operator import
import { In } from 'typeorm';
