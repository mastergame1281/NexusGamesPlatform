import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { AggregatorService } from '../aggregator/aggregator.service';
import { PlayerMappingService } from '../callback/player-mapping.service';
import { GameSyncService } from '../sync/game-sync.service';
import { GscCurrencyService } from '../aggregator/gsc/gsc-currency.service';
import { SessionStoreService } from '../session/session-store.service';
import { GSC_LANGUAGE_MAP, GSC_LANGUAGE_CODE_MAP, INTERNAL_TO_GSC_GAME_TYPE } from '../aggregator/gsc/gsc.config';
import { AggregatorLaunchParams } from '../aggregator/base-aggregator.adapter';
import { firstValueFrom } from 'rxjs';

export interface LaunchOptions {
  language?: string;
  platform?: string;
  playerIp: string;
  returnUrl?: string;
  isDemo?: boolean;
  currency?: string;
  authToken?: string;
}

export interface LaunchResult {
  url: string;
  sessionId: string;
}

// Interface for external player service
export interface PlayerServiceClient {
  findById(playerId: string): Promise<PlayerData>;
}

// Interface for external session service
export interface SessionServiceClient {
  create(data: SessionData): Promise<{ id: string }>;
}

export interface PlayerData {
  id: string;
  username: string;
  currency: string;
  tenantId?: string;
}

export interface SessionData {
  playerId: string;
  gameId: string;
  metadata: Record<string, any>;
}

@Injectable()
export class GameLaunchService {
  private readonly logger = new Logger(GameLaunchService.name);

  private playerService: PlayerServiceClient | null = null;
  private sessionService: SessionServiceClient | null = null;

  constructor(
    private configService: ConfigService,
    private aggregatorService: AggregatorService,
    private playerMappingService: PlayerMappingService,
    private gameSyncService: GameSyncService,
    private currencyService: GscCurrencyService,
    private httpService: HttpService,
    private sessionStoreService: SessionStoreService
  ) {}

  /**
   * Set player service client
   */
  setPlayerService(service: PlayerServiceClient): void {
    this.playerService = service;
  }

  /**
   * Set session service client
   */
  setSessionService(service: SessionServiceClient): void {
    this.sessionService = service;
  }

  /**
   * Launch a game for a player
   */
  async launchGame(
    playerId: string,
    gameId: string,
    options: LaunchOptions
  ): Promise<LaunchResult> {
    // Get game mapping
    let gameMapping = await this.gameSyncService.getGameMapping(gameId);
    if (!gameMapping) {
      // Try by internal ID
      gameMapping = await this.gameSyncService.getGameMappingByInternalId(gameId);
      if (!gameMapping) {
        throw new NotFoundException('Game not available via GSC');
      }
    }

    // Get member account
    const memberAccount = await this.playerMappingService.getOrCreateMemberAccount(playerId);

    // Get player details - always fetch from database to get correct currency
    let player: PlayerData = {
      id: playerId,
      username: memberAccount,
      currency: 'IDR'  // Default, will be overwritten by database value
    };

    // Always fetch player's currency from database (don't trust frontend payload)
    if (this.playerService) {
      player = await this.playerService.findById(playerId);
    } else {
      // Fetch player from GamMatrix Core
      try {
        const gammatrixUrl = this.configService.get('GAMMATRIX_URL', 'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000');
        const headers: any = {};
        if (options.authToken) {
          headers['Authorization'] = options.authToken;
        }
        const response = await firstValueFrom(
          this.httpService.get(`${gammatrixUrl}/api/v1/players/${playerId}`, { headers })
        );
        if (response.data) {
          player.currency = response.data.currency || 'IDR';
          player.username = response.data.username || memberAccount;
        }
      } catch (error) {
        this.logger.warn(`Failed to fetch player from GamMatrix: ${error.message}, using defaults`);
      }
    }

    // Validate currency support - disabled for now, focusing on IDR
    // TODO: Re-enable when supporting multiple currencies
    // const metadata = gameMapping.metadata as any;
    // if (metadata?.supportCurrency) {
    //   const supportedCurrencies = Array.isArray(metadata.supportCurrency)
    //     ? metadata.supportCurrency.flatMap((c: string) => c.split(',').map(s => s.trim()))
    //     : [];
    //   const gscCurrency = this.currencyService.toGscCurrency(player.currency);
    //   const isSupported = supportedCurrencies.length === 0 ||
    //                       supportedCurrencies.includes(player.currency) ||
    //                       supportedCurrencies.includes(gscCurrency);
    //   if (!isSupported) {
    //     throw new BadRequestException(
    //       `Game not available in ${player.currency}. Supported: ${supportedCurrencies.join(', ')}`
    //     );
    //   }
    // }

    // Create session
    let sessionId: string = crypto.randomUUID();

    if (this.sessionService) {
      const session = await this.sessionService.create({
        playerId,
        gameId: gameMapping.internalGameId,
        metadata: {
          aggregator: 'GSC',
          productCode: gameMapping.productCode,
          externalGameId: gameMapping.externalId
        }
      });
      sessionId = session.id;
    }

    // Generate session password
    const password = this.generateSessionPassword(sessionId);

    // Build launch params - use player currency directly (IDR for IDR games, IDR2 for IDR2 games)
    // Currency is managed in player profile, no conversion needed
    const launchParams: AggregatorLaunchParams = {
      memberAccount,
      password,
      nickname: player.username,
      currency: player.currency,  // Pass player currency directly (IDR or IDR2)
      gameCode: gameMapping.externalId,
      productCode: gameMapping.productCode,
      gameType: this.mapGameType(gameMapping.gameType),
      languageCode: this.mapLanguage(options.language),
      ip: options.playerIp,
      platform: this.mapPlatform(options.platform),
      operatorLobbyUrl: options.returnUrl || this.configService.get('DEFAULT_LOBBY_URL')
    };

    // Launch game via GSC
    const gscAdapter = this.aggregatorService.getGscAdapter();
    const gameUrl = await gscAdapter.launchGame(launchParams);

    // Store session with JWT for callbacks (include tenantId for bonus lookups)
    if (options.authToken) {
      try {
        await this.sessionStoreService.storeSession({
          sessionId,
          playerId,
          memberAccount,
          authToken: options.authToken,
          gameId: gameMapping.internalGameId,
          currency: player.currency,
          tenantId: player.tenantId,
        });
        this.logger.log(`Stored JWT session for ${playerId} (member: ${memberAccount}, tenant: ${player.tenantId || 'none'})`);
      } catch (error) {
        this.logger.warn(`Failed to store session: ${error.message}`);
        // Don't fail the launch if session storage fails
      }
    } else {
      this.logger.warn(`No authToken provided for player ${playerId}, callbacks may fail`);
    }

    // Update player mapping with tenantId if available (may have been created without it earlier)
    if (player.tenantId) {
      try {
        await this.playerMappingService.getOrCreateMemberAccount(playerId, player.tenantId);
      } catch (error) {
        this.logger.warn(`Failed to update player mapping with tenantId: ${error.message}`);
      }
    }

    this.logger.log(`Launched game ${gameMapping.externalId} for player ${playerId}`);

    return {
      url: gameUrl,
      sessionId
    };
  }

  /**
   * Launch super lobby
   */
  async launchSuperLobby(
    playerId: string,
    options: LaunchOptions
  ): Promise<LaunchResult> {
    // Get member account
    const memberAccount = await this.playerMappingService.getOrCreateMemberAccount(playerId);

    // Get player details
    let player: PlayerData = {
      id: playerId,
      username: memberAccount,
      currency: 'USD'
    };

    if (this.playerService) {
      player = await this.playerService.findById(playerId);
    }

    // Create session
    let sessionId: string = crypto.randomUUID();

    if (this.sessionService) {
      const session = await this.sessionService.create({
        playerId,
        gameId: 'super-lobby',
        metadata: {
          aggregator: 'GSC',
          type: 'super-lobby'
        }
      });
      sessionId = session.id;
    }

    // Generate session password
    const password = this.generateSessionPassword(sessionId);

    // Launch super lobby via GSC - use player currency directly
    const gscAdapter = this.aggregatorService.getGscAdapter();
    const lobbyUrl = await gscAdapter.launchSuperLobby({
      memberAccount,
      password,
      nickname: player.username,
      currency: player.currency,
      languageCode: this.mapLanguage(options.language),
      ip: options.playerIp,
      platform: this.mapPlatform(options.platform),
      operatorLobbyUrl: options.returnUrl || this.configService.get('DEFAULT_LOBBY_URL')
    });

    this.logger.log(`Launched super lobby for player ${playerId}`);

    return {
      url: lobbyUrl,
      sessionId
    };
  }

  /**
   * Launch a product directly (without gameId) - for SPORT_BOOK and other products without gameList
   */
  async launchProduct(
    playerId: string,
    productCode: number,
    gameType: string,
    options: LaunchOptions
  ): Promise<LaunchResult> {
    // Get member account
    const memberAccount = await this.playerMappingService.getOrCreateMemberAccount(playerId);

    // Get player details
    let player: PlayerData = {
      id: playerId,
      username: memberAccount,
      currency: 'IDR'
    };

    // Fetch player's currency from database
    if (this.playerService) {
      player = await this.playerService.findById(playerId);
    } else {
      try {
        const gammatrixUrl = this.configService.get('GAMMATRIX_URL', 'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000');
        const headers: any = {};
        if (options.authToken) {
          headers['Authorization'] = options.authToken;
        }
        const response = await firstValueFrom(
          this.httpService.get(`${gammatrixUrl}/api/v1/players/${playerId}`, { headers })
        );
        if (response.data) {
          player.currency = response.data.currency || 'IDR';
          player.username = response.data.username || memberAccount;
        }
      } catch (error) {
        this.logger.warn(`Failed to fetch player from GamMatrix: ${error.message}, using defaults`);
      }
    }

    // Create session
    let sessionId: string = crypto.randomUUID();

    if (this.sessionService) {
      const session = await this.sessionService.create({
        playerId,
        gameId: `product-${productCode}`,
        metadata: {
          aggregator: 'GSC',
          productCode,
          gameType,
          directProductLaunch: true
        }
      });
      sessionId = session.id;
    }

    // Generate session password
    const password = this.generateSessionPassword(sessionId);

    // Build launch params - no gameCode for direct product launch
    const launchParams: AggregatorLaunchParams = {
      memberAccount,
      password,
      nickname: player.username,
      currency: player.currency,
      gameCode: null,  // No game code for direct product launch
      productCode,
      gameType: this.mapGameType(gameType),
      languageCode: this.mapLanguage(options.language),
      ip: options.playerIp,
      platform: this.mapPlatform(options.platform),
      operatorLobbyUrl: options.returnUrl || this.configService.get('DEFAULT_LOBBY_URL')
    };

    // Launch via GSC
    const gscAdapter = this.aggregatorService.getGscAdapter();
    const gameUrl = await gscAdapter.launchGame(launchParams);

    // Store session with JWT for callbacks (include tenantId for bonus lookups)
    if (options.authToken) {
      try {
        await this.sessionStoreService.storeSession({
          sessionId,
          playerId,
          memberAccount,
          authToken: options.authToken,
          gameId: `product-${productCode}`,
          currency: player.currency,
          tenantId: player.tenantId,
        });
        this.logger.log(`Stored JWT session for ${playerId} (product: ${productCode}, tenant: ${player.tenantId || 'none'})`);
      } catch (error) {
        this.logger.warn(`Failed to store session: ${error.message}`);
      }
    }

    // Update player mapping with tenantId if available
    if (player.tenantId) {
      try {
        await this.playerMappingService.getOrCreateMemberAccount(playerId, player.tenantId);
      } catch (error) {
        this.logger.warn(`Failed to update player mapping with tenantId: ${error.message}`);
      }
    }

    this.logger.log(`Launched product ${productCode} for player ${playerId}`);

    return {
      url: gameUrl,
      sessionId
    };
  }



  /**
   * Get game history URL
   */
  async getGameHistory(wagerCode: string): Promise<string> {
    const gscAdapter = this.aggregatorService.getGscAdapter();
    return gscAdapter.getGameHistory(wagerCode);
  }

  /**
   * Generate session password using HMAC-SHA256 (more secure than MD5)
   */
  private generateSessionPassword(sessionId: string): string {
    const secretKey = this.configService.get<string>('GSC_SECRET_KEY', '');
    return crypto
      .createHmac('sha256', secretKey)
      .update(sessionId)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * Map internal game type to GSC format
   * Uses INTERNAL_TO_GSC_GAME_TYPE mapping from gsc.config.ts
   */
  private mapGameType(gameType?: string): string {
    if (!gameType) return 'SLOT';

    // First try the mapping for lowercase internal types
    const mappedType = INTERNAL_TO_GSC_GAME_TYPE[gameType.toLowerCase()];
    if (mappedType) return mappedType;

    // If already in GSC format (uppercase), return as-is
    const upperType = gameType.toUpperCase();
    const validGscTypes = ['SLOT', 'LIVE_CASINO', 'SPORT_BOOK', 'FISHING', 'POKER', 'P2P', 'LOTTERY', 'VIRTUAL_SPORT', 'TABLE', 'OTHER'];
    if (validGscTypes.includes(upperType)) return upperType;

    // Default to SLOT
    return 'SLOT';
  }

  /**
   * Map language code to GSC format (integer)
   */
  private mapLanguage(language?: string): string {
    if (!language) return '0'; // Default to English (0)

    // First map to standard locale string
    const localeString = GSC_LANGUAGE_MAP[language] || 'en-US';

    // Then convert to integer code as string
    return String(GSC_LANGUAGE_CODE_MAP[localeString] ?? 0);
  }

  /**
   * Map platform to GSC format
   */
  private mapPlatform(platform?: string): string {
    const mapping: Record<string, string> = {
      'web': 'WEB',
      'desktop': 'WEB',
      'mobile': 'MOBILE',
      'mobile-web': 'MOBILE_WEB',
      'app': 'APP',
      'ios': 'APP',
      'android': 'APP'
    };

    return mapping[platform?.toLowerCase() || 'web'] || 'WEB';
  }
}
