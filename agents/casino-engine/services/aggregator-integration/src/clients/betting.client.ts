import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export enum BetAction {
  BET = 'BET',
  WIN = 'WIN',
  REFUND = 'REFUND',
  ROLLBACK = 'ROLLBACK',
  TIP = 'TIP',
  BONUS = 'BONUS',
  JACKPOT = 'JACKPOT',
  CANCEL = 'CANCEL',
  VOID = 'VOID',
}

export enum GameType {
  SLOT = 'SLOT',
  LIVE_CASINO = 'LIVE_CASINO',
  SPORT_BOOK = 'SPORT_BOOK',
  VIRTUAL_SPORT = 'VIRTUAL_SPORT',
  LOTTERY = 'LOTTERY',
  TABLE_GAME = 'TABLE_GAME',
  POKER = 'POKER',
  FISHING = 'FISHING',
  CRASH = 'CRASH',
  OTHER = 'OTHER',
}

export interface PlaceBetRequest {
  playerId: string;
  walletId: string;
  provider: string;
  aggregator: string;
  externalBetId: string;
  externalRoundId: string;
  externalWagerCode?: string;
  action: BetAction;
  amount: number;
  currency: string;
  gameCode: string;
  gameName?: string;
  gameType?: GameType;
  productCode?: number;
  wagerStatus?: string;
  wagerType?: string;
  channelCode?: string;
  isFreeRound?: boolean;
  bonusId?: string;
  deviceType?: string;
  ipAddress?: string;
  sessionId?: string;
  providerData?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface PlaceBetResponse {
  success: boolean;
  bet: {
    id: string;
    roundId: string;
    playerId: string;
    provider: string;
    externalBetId: string;
    action: BetAction;
    amount: number;
    balanceBefore: number;
    balanceAfter: number;
    currency: string;
    status: string;
    walletTransactionId: string;
    createdAt: Date;
  };
  round: {
    id: string;
    playerId: string;
    provider: string;
    aggregator: string;
    externalRoundId: string;
    gameCode: string;
    gameType: GameType;
    totalBetAmount: number;
    validBetAmount: number;
    totalWinAmount: number;
    netResult: number;
    currency: string;
    status: string;
    isFreeRound: boolean;
    startedAt: Date;
    settledAt: Date;
    createdAt: Date;
  };
  balanceBefore: number;
  balanceAfter: number;
}

@Injectable()
export class BettingClient {
  private readonly logger = new Logger(BettingClient.name);
  private readonly gammatrixCoreUrl: string;
  private readonly internalApiKey: string;

  constructor(
    private httpService: HttpService,
    private configService: ConfigService,
  ) {
    this.gammatrixCoreUrl = this.configService.get(
      'GAMMATRIX_URL',
      'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000',
    );
    this.internalApiKey = this.configService.get(
      'INTERNAL_API_KEY',
      'nexusgames-internal-service-key-2024-secure',
    );
  }

  /**
   * Place a bet via unified betting API
   */
  async placeBet(request: PlaceBetRequest): Promise<PlaceBetResponse> {
    try {
      this.logger.debug(
        `Placing bet: ${request.action} ${request.amount} ${request.currency} for ${request.playerId}`,
      );

      const response = await firstValueFrom(
        this.httpService.post(`${this.gammatrixCoreUrl}/api/v1/betting/bet`, request, {
          headers: {
            'X-Internal-Api-Key': this.internalApiKey,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }),
      );

      this.logger.debug(
        `Bet placed successfully: ${response.data.bet?.id}, balance: ${response.data.balanceAfter}`,
      );

      return response.data;
    } catch (error: any) {
      this.logger.error(`Failed to place bet: ${error.message}`, error.response?.data);
      throw error;
    }
  }

  /**
   * Map GSC action to unified BetAction
   */
  mapGscActionToBetAction(gscAction: string): BetAction {
    const mapping: Record<string, BetAction> = {
      bet: BetAction.BET,
      settled: BetAction.WIN,
      rollback: BetAction.ROLLBACK,
      tip: BetAction.TIP,
      bonus: BetAction.BONUS,
      jackpot: BetAction.JACKPOT,
      wbet: BetAction.WIN,
      cancel: BetAction.CANCEL,
      void: BetAction.VOID,
      refund: BetAction.REFUND,
    };
    return mapping[gscAction?.toLowerCase()] || BetAction.BET;
  }

  /**
   * Map GSC game type to unified GameType
   */
  mapGscGameType(gscGameType: string): GameType {
    const mapping: Record<string, GameType> = {
      SLOT: GameType.SLOT,
      LIVE_CASINO: GameType.LIVE_CASINO,
      SPORT_BOOK: GameType.SPORT_BOOK,
      VIRTUAL_SPORT: GameType.VIRTUAL_SPORT,
      LOTTERY: GameType.LOTTERY,
      QIPAI: GameType.TABLE_GAME,
      P2P: GameType.TABLE_GAME,
      FISHING: GameType.FISHING,
      POKER: GameType.POKER,
      ESPORT: GameType.SPORT_BOOK,
      CRASH: GameType.CRASH,
    };
    return mapping[gscGameType] || GameType.OTHER;
  }
}
