import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Logger,
  HttpException,
  HttpStatus,
  Headers,
  Request
} from '@nestjs/common';
import { GameLaunchService, LaunchOptions } from './game-launch.service';
import { GscFreeRoundService } from './gsc-freeround.service';
import { GscWageringService } from './gsc-wagering.service';
import { FreeRoundManagementService } from './free-round-management.service';
import { ListFreeRoundsDto } from './dto/free-round.dto';
import { IsString, IsNumber, IsArray, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

// DTOs
class LaunchGameDto {
  // playerId is extracted from JWT token, not from body anymore
  // However, we allow it in the body for backward compatibility (it will be ignored)
  @IsString()
  @IsOptional()
  playerId?: string;

  @IsString()
  @IsOptional()
  gameId?: string;

  @IsNumber()
  @IsOptional()
  productCode?: number;

  @IsString()
  @IsOptional()
  gameType?: string;

  @IsString()
  @IsOptional()
  language?: string;

  @IsString()
  @IsOptional()
  platform?: string;

  @IsString()
  playerIp: string;

  @IsString()
  @IsOptional()
  returnUrl?: string;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  mode?: 'real' | 'demo';
}

class LaunchSuperLobbyDto {
  // playerId is extracted from JWT token
  // However, we allow it in the body for backward compatibility (it will be ignored)
  @IsString()
  @IsOptional()
  playerId?: string;

  @IsString()
  @IsOptional()
  language?: string;

  @IsString()
  @IsOptional()
  platform?: string;

  @IsString()
  playerIp: string;

  @IsString()
  @IsOptional()
  returnUrl?: string;
}


// DTO for launching products directly (without gameId) - for SPORT_BOOK products
class LaunchProductDto {
  // playerId is extracted from JWT token
  // However, we allow it in the body for backward compatibility (it will be ignored)
  @IsString()
  @IsOptional()
  playerId?: string;

  @IsNumber()
  productCode: number;

  @IsString()
  gameType: string;

  @IsString()
  @IsOptional()
  language?: string;

  @IsString()
  @IsOptional()
  platform?: string;

  @IsString()
  playerIp: string;

  @IsString()
  @IsOptional()
  returnUrl?: string;

  @IsString()
  @IsOptional()
  currency?: string;
}

class BetValueDto {
  @IsNumber()
  @IsOptional()
  betPerLine?: number;

  @IsNumber()
  @IsOptional()
  totalBetAmount?: number;

  @IsString()
  currency: string;
}

class CreateFreeRoundDto {
  @IsString()
  playerId: string;

  @IsString()
  bonusId: string;

  @IsArray()
  @IsString({ each: true })
  gameIds: string[];

  @IsNumber()
  rounds: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BetValueDto)
  betValues: BetValueDto[];

  @IsString()
  @IsOptional()
  currency?: string;
}

class CancelFreeRoundDto {
  @IsString()
  playerId: string;

  @IsString()
  bonusId: string;
}

@Controller('launch')
export class LaunchController {
  private readonly logger = new Logger(LaunchController.name);

  constructor(
    private gameLaunchService: GameLaunchService,
    private freeRoundService: GscFreeRoundService,
    private wageringService: GscWageringService,
    private freeRoundManagementService: FreeRoundManagementService
  ) {}

  /**
   * Launch a game or product directly
   * - With gameId: launches specific game
   * - With productCode + gameType (no gameId): launches product directly (for SPORT_BOOK)
   */
  @Post('game')
  async launchGame(@Body() dto: LaunchGameDto, @Request() req: any, @Headers('authorization') authHeader?: string) {
    // Extract playerId from JWT token
    const playerId = req.user?.sub;
    if (!playerId) {
      throw new HttpException(
        { success: false, message: 'Player ID not found in token' },
        HttpStatus.UNAUTHORIZED
      );
    }

    const options: LaunchOptions = {
      language: dto.language,
      platform: dto.platform,
      playerIp: dto.playerIp,
      returnUrl: dto.returnUrl,
      currency: dto.currency,
      authToken: authHeader
    };

    try {
      let result;

      // Product launch (SPORT_BOOK products without gameList)
      if (dto.productCode && dto.gameType && !dto.gameId) {
        this.logger.log(`Launching product ${dto.productCode} (${dto.gameType}) for player ${playerId}`);
        result = await this.gameLaunchService.launchProduct(
          playerId,
          dto.productCode,
          dto.gameType,
          options
        );
      } else if (dto.gameId) {
        // Standard game launch
        this.logger.log(`Launching game ${dto.gameId} for player ${playerId}`);
        result = await this.gameLaunchService.launchGame(
          playerId,
          dto.gameId,
          options
        );
      } else {
        throw new HttpException(
          { success: false, message: 'Either gameId or productCode/gameType required' },
          HttpStatus.BAD_REQUEST
        );
      }

      return {
        success: true,
        data: result
      };
    } catch (error) {
      this.logger.error('Failed to launch', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Launch super lobby
   */
  @Post('super-lobby')
  async launchSuperLobby(@Body() dto: LaunchSuperLobbyDto, @Request() req: any) {
    // Extract playerId from JWT token
    const playerId = req.user?.sub;
    if (!playerId) {
      throw new HttpException(
        { success: false, message: 'Player ID not found in token' },
        HttpStatus.UNAUTHORIZED
      );
    }

    this.logger.log(`Launching super lobby for player ${playerId}`);

    try {
      const options: LaunchOptions = {
        language: dto.language,
        platform: dto.platform,
        playerIp: dto.playerIp,
        returnUrl: dto.returnUrl
      };

      const result = await this.gameLaunchService.launchSuperLobby(playerId, options);

      return {
        success: true,
        data: result
      };
    } catch (error) {
      this.logger.error('Failed to launch super lobby', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Launch a product directly (without gameId) - for SPORT_BOOK products
   */
  @Post('product')
  async launchProduct(@Body() dto: LaunchProductDto, @Request() req: any, @Headers('authorization') authHeader?: string) {
    // Extract playerId from JWT token
    const playerId = req.user?.sub;
    if (!playerId) {
      throw new HttpException(
        { success: false, message: 'Player ID not found in token' },
        HttpStatus.UNAUTHORIZED
      );
    }

    this.logger.log(`Launching product ${dto.productCode} (${dto.gameType}) for player ${playerId}`);

    try {
      const options: LaunchOptions = {
        language: dto.language,
        platform: dto.platform,
        playerIp: dto.playerIp,
        returnUrl: dto.returnUrl,
        currency: dto.currency,
        authToken: authHeader
      };

      const result = await this.gameLaunchService.launchProduct(
        playerId,
        dto.productCode,
        dto.gameType,
        options
      );

      return {
        success: true,
        data: result
      };
    } catch (error) {
      this.logger.error('Failed to launch product', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }



  /**
   * Get game history URL
   */
  @Get('history/:wagerCode')
  async getGameHistory(@Param('wagerCode') wagerCode: string) {
    try {
      const url = await this.gameLaunchService.getGameHistory(wagerCode);

      return {
        success: true,
        data: { url }
      };
    } catch (error) {
      this.logger.error('Failed to get game history', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * List all free rounds with pagination and filters
   * Frontend compatibility endpoint for GET /aggregator/launch/freeround
   */
  @Get('freeround')
  async listFreeRounds(@Query() query: ListFreeRoundsDto, @Request() req: any) {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      const result = await this.freeRoundManagementService.findAll(query, tenantId);

      return {
        success: true,
        data: result.data,
        pagination: result.pagination
      };
    } catch (error) {
      this.logger.error('Failed to list free rounds', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Create free round
   */
  @Post('freeround')
  async createFreeRound(@Body() dto: CreateFreeRoundDto) {
    this.logger.log(`Creating free round for player ${dto.playerId}`);

    try {
      const bonusCode = await this.freeRoundService.createFreeRound({
        playerId: dto.playerId,
        bonusId: dto.bonusId,
        gameIds: dto.gameIds,
        rounds: dto.rounds,
        betValues: dto.betValues,
        currency: dto.currency
      });

      return {
        success: true,
        data: { bonusCode }
      };
    } catch (error) {
      this.logger.error('Failed to create free round', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Cancel free round
   */
  @Post('freeround/cancel')
  async cancelFreeRound(@Body() dto: CancelFreeRoundDto) {
    this.logger.log(`Cancelling free round for player ${dto.playerId}`);

    try {
      await this.freeRoundService.cancelFreeRound(dto.playerId, dto.bonusId);

      return {
        success: true,
        message: 'Free round cancelled'
      };
    } catch (error) {
      this.logger.error('Failed to cancel free round', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get player's free rounds
   */
  @Get('freeround/player/:playerId')
  async getPlayerFreeRounds(
    @Param('playerId') playerId: string,
    @Query('currency') currency: string,
    @Query('productCode') productCode: string,
    @Query('gameType') gameType: string,
    @Query('channelCode') channelCode?: string
  ) {
    try {
      const freeRounds = await this.freeRoundService.getPlayerFreeRounds(
        playerId,
        currency,
        parseInt(productCode, 10),
        gameType,
        channelCode
      );

      return {
        success: true,
        data: freeRounds
      };
    } catch (error) {
      this.logger.error('Failed to get player free rounds', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get bet scales for games
   */
  @Get('betscales')
  async getBetScales(
    @Query('gameIds') gameIds: string,
    @Query('currency') currency: string,
    @Query('productCode') productCode: string,
    @Query('gameType') gameType: string,
    @Query('channelCode') channelCode?: string
  ) {
    try {
      const ids = gameIds.split(',');
      const betScales = await this.freeRoundService.getGameBetScales(
        ids,
        currency,
        parseInt(productCode, 10),
        gameType,
        channelCode
      );

      return {
        success: true,
        data: betScales
      };
    } catch (error) {
      this.logger.error('Failed to get bet scales', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get wagering summary for player
   */
  @Get('wagering/:playerId')
  async getWageringSummary(
    @Param('playerId') playerId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string
  ) {
    try {
      const summary = await this.wageringService.getWageringSummary(
        playerId,
        startDate ? new Date(startDate) : undefined,
        endDate ? new Date(endDate) : undefined
      );

      return {
        success: true,
        data: summary
      };
    } catch (error) {
      this.logger.error('Failed to get wagering summary', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}
