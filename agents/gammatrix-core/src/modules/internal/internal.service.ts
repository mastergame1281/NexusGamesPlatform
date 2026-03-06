import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { Repository, IsNull } from 'typeorm';
import { firstValueFrom } from 'rxjs';
import { Player, PlayerStatus } from '../player/entities/player.entity';
import { WalletService } from '../wallet/wallet.service';
import { WalletType } from '../wallet/entities/wallet.entity';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';
import { CreatePlayerFromAuthDto } from './dto/create-player.dto';

@Injectable()
export class InternalService {
  private readonly logger = new Logger(InternalService.name);
  private readonly partnerMatrixUrl: string;
  private readonly internalApiKey: string;

  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    private walletService: WalletService,
    private kafkaService: KafkaService,
    private configService: ConfigService,
    private httpService: HttpService,
  ) {
    this.partnerMatrixUrl = this.configService.get('PARTNER_MATRIX_URL', 'http://partner-matrix-nexusgames-service.applications.svc.cluster.local:3000');
    this.internalApiKey = this.configService.get('INTERNAL_API_KEY', 'internal-api-key');
  }

  /**
   * Create player from auth-service registration
   * Called by auth-service after creating user identity
   */
  async createPlayerFromAuth(dto: CreatePlayerFromAuthDto): Promise<Player> {
    // Normalize tenantId
    const tenantId = (dto.tenantId || 'default').trim().toLowerCase();

    // Check if player already exists (by ID or email+tenant)
    const existing = await this.playerRepo.findOne({
      where: [
        { id: dto.userId },
        { email: dto.email, tenantId },
      ],
    });

    if (existing) {
      throw new ConflictException(`Player already exists: ${dto.email}`);
    }

    // Create player with auth-service UUID
    const player = this.playerRepo.create({
      id: dto.userId, // Use same UUID as auth-service
      email: dto.email,
      username: dto.username,
      password: '', // No password stored - auth-service handles auth
      tenantId,
      firstName: dto.firstName || '',
      lastName: dto.lastName || '',
      country: dto.country || 'US',
      phone: '',
      dateOfBirth: new Date('1990-01-01'), // Placeholder - can be updated later
      status: PlayerStatus.ACTIVE,
      registrationIp: dto.registrationIp,
      currency: dto.currency || 'USD',
    });

    const savedPlayer = await this.playerRepo.save(player);
    this.logger.log(`Created player from auth-service: ${savedPlayer.id} (${dto.email})`);

    // Create default wallet
    const currency = dto.currency || 'USD';
    try {
      await this.walletService.createWallet(savedPlayer.id, currency, WalletType.REAL_MONEY);
      this.logger.log(`Created ${currency} wallet for player ${savedPlayer.id}`);
    } catch (error) {
      this.logger.error(`Failed to create wallet: ${error.message}`);
    }

    // Emit player registered event for affiliate tracking (Kafka - async)
    this.kafkaService?.publish(
      KafkaTopics.PLAYER_REGISTERED,
      {
        eventType: 'player.registered',
        playerId: savedPlayer.id,
        username: savedPlayer.username,
        email: savedPlayer.email,
        tenantId: savedPlayer.tenantId,
        currency,
        registrationIp: dto.registrationIp,
        timestamp: new Date(),
        metadata: {
          affiliateCode: dto.affiliateCode || null,
          source: 'auth-service',
        },
      },
      savedPlayer.id,
    );

    // Notify partner-matrix directly via HTTP for affiliate attribution
    // This ensures attribution works even when Kafka is disabled
    if (dto.affiliateCode) {
      this.notifyPartnerMatrix(savedPlayer, dto).catch((error) => {
        this.logger.warn(`Failed to notify partner-matrix for affiliate attribution: ${error.message}`);
      });
    }

    return savedPlayer;
  }

  /**
   * Notify partner-matrix of player registration for affiliate attribution
   * Fire-and-forget with retry - does not block player creation
   */
  private async notifyPartnerMatrix(player: Player, dto: CreatePlayerFromAuthDto): Promise<void> {
    const payload = {
      playerId: player.id,
      tenantId: player.tenantId,
      affiliateCode: dto.affiliateCode,
      registrationIp: dto.registrationIp,
    };

    const headers = { 'X-Internal-Api-Key': this.internalApiKey };

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await firstValueFrom(
          this.httpService.post(
            `${this.partnerMatrixUrl}/api/v1/internal/player-registered`,
            payload,
            { headers, timeout: 5000 },
          ),
        );

        const result = response.data;
        if (result.success) {
          this.logger.log(`Affiliate attribution created for player ${player.id} -> affiliate ${result.affiliateId} (${result.attributionType})`);
        } else {
          this.logger.debug(`No affiliate attribution for player ${player.id}: ${result.reason}`);
        }
        return;
      } catch (error) {
        this.logger.warn(`Partner-matrix notification attempt ${attempt}/3 failed: ${error.message}`);
        if (attempt < 3) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt - 1) * 500));
        }
      }
    }

    this.logger.error(`Failed to notify partner-matrix after 3 attempts for player ${player.id}`);
  }

  /**
   * Get player by ID for auth-service
   */
  async getPlayer(playerId: string): Promise<Player | null> {
    return this.playerRepo.findOne({ where: { id: playerId } });
  }

  /**
   * Get multiple players by IDs (batch lookup for partner-matrix member search)
   */
  async getPlayersBatch(playerIds: string[]): Promise<Player[]> {
    if (!playerIds.length) return [];
    return this.playerRepo
      .createQueryBuilder('player')
      .where('player.id IN (:...ids)', { ids: playerIds })
      .getMany();
  }

  /**
   * Get player domain data for token enrichment
   */
  async getPlayerClaims(playerId: string): Promise<Record<string, any> | null> {
    const player = await this.playerRepo.findOne({ where: { id: playerId } });
    if (!player) return null;

    return {
      vipTier: player.vipTier,
      kycVerified: player.kycVerified,
      emailVerified: player.emailVerified,
      phoneVerified: player.phoneVerified,
      currency: player.currency,
      status: player.status,
    };
  }

  /**
   * Update player's email_verified flag
   * Called by auth-service after OTP verification succeeds
   */
  async updateEmailVerified(userId: string): Promise<boolean> {
    const result = await this.playerRepo.update(
      { id: userId },
      { emailVerified: true },
    );

    if (result.affected === 0) {
      this.logger.warn(`Player not found for email verification sync: ${userId}`);
      return false;
    }

    this.logger.log(`Email verified synced for player ${userId}`);
    return true;
  }

  /**
   * Update player's phone_verified flag
   * Called by auth-service after SMS OTP verification succeeds
   */
  async updatePhoneVerified(userId: string): Promise<boolean> {
    const result = await this.playerRepo.update(
      { id: userId },
      { phoneVerified: true },
    );

    if (result.affected === 0) {
      this.logger.warn(`Player not found for phone verification sync: ${userId}`);
      return false;
    }

    this.logger.log(`Phone verified synced for player ${userId}`);
    return true;
  }

  /**
   * Get all player IDs for reconciliation with auth-service
   */
  async getAllPlayerIds(page = 0, limit = 1000): Promise<{ ids: string[]; page: number; limit: number }> {
    const safeLimit = Math.min(limit, 10000);
    const players = await this.playerRepo.find({
      select: ['id'],
      where: { deletedAt: IsNull() },
      skip: page * safeLimit,
      take: safeLimit,
    });
    return { ids: players.map(p => p.id), page, limit: safeLimit };
  }
}
