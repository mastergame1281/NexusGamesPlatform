import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Player, PlayerStatus } from '../player/entities/player.entity';
import { WalletService } from '../wallet/wallet.service';
import { WalletType } from '../wallet/entities/wallet.entity';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';
import { CreatePlayerFromAuthDto } from './dto/create-player.dto';

@Injectable()
export class InternalService {
  private readonly logger = new Logger(InternalService.name);

  constructor(
    @InjectRepository(Player)
    private playerRepo: Repository<Player>,
    private walletService: WalletService,
    private kafkaService: KafkaService,
  ) {}

  /**
   * Create player from auth-service registration
   * Called by auth-service after creating user identity
   */
  async createPlayerFromAuth(dto: CreatePlayerFromAuthDto): Promise<Player> {
    // Check if player already exists
    const existing = await this.playerRepo.findOne({
      where: [{ id: dto.userId }, { email: dto.email }],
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
      tenantId: dto.tenantId,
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

    // Emit player registered event for affiliate tracking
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

    return savedPlayer;
  }

  /**
   * Get player by ID for auth-service
   */
  async getPlayer(playerId: string): Promise<Player | null> {
    return this.playerRepo.findOne({ where: { id: playerId } });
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
   * Get all player IDs for reconciliation with auth-service
   */
  async getAllPlayerIds(): Promise<string[]> {
    const players = await this.playerRepo.find({
      select: ['id'],
      where: { deletedAt: IsNull() },
    });
    return players.map(p => p.id);
  }
}
