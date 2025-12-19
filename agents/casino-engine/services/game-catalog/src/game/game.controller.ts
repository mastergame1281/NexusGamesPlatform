import { Controller, Get, Post, Put, Query, Param, Body, Headers, Req, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosResponse } from 'axios';
import { GameService } from './game.service';
import { GameSearchDto } from './dto/game-search.dto';
import { FastifyRequest } from 'fastify';

interface LaunchGameDto {
  mode?: 'real' | 'demo';
  currency?: string;
}

@ApiTags('games')
@Controller('games')
export class GameController {
  private readonly logger = new Logger(GameController.name);

  constructor(
    private readonly gameService: GameService,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService
  ) {}

  @Get()
  @ApiOperation({ summary: 'Search games' })
  async search(@Query() dto: GameSearchDto) {
    return this.gameService.search(dto);
  }

  @Get('featured')
  @ApiOperation({ summary: 'Get featured games' })
  async getFeatured(@Query('limit') limit?: string) {
    const numLimit = limit ? parseInt(limit, 10) : 10;
    return this.gameService.findFeatured(numLimit);
  }

  @Get('new')
  @ApiOperation({ summary: 'Get new games' })
  async getNew(@Query('limit') limit?: string) {
    const numLimit = limit ? parseInt(limit, 10) : 10;
    return this.gameService.findNew(numLimit);
  }

  @Get('popular')
  @ApiOperation({ summary: 'Get popular games' })
  async getPopular(@Query('limit') limit?: string) {
    const numLimit = limit ? parseInt(limit, 10) : 10;
    return this.gameService.findPopular(numLimit);
  }

  @Get('provider/:providerId')
  @ApiOperation({ summary: 'Get games by provider' })
  async getByProvider(@Param('providerId') providerId: string, @Query('limit') limit?: string) {
    const numLimit = limit ? parseInt(limit, 10) : 20;
    return this.gameService.findByProvider(providerId, numLimit);
  }

  @Get('category/:categoryId')
  @ApiOperation({ summary: 'Get games by category' })
  async getByCategory(@Param('categoryId') categoryId: string, @Query('limit') limit?: string) {
    const numLimit = limit ? parseInt(limit, 10) : 20;
    return this.gameService.findByCategory(categoryId, numLimit);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get game by ID' })
  async getById(@Param('id') id: string) {
    return this.gameService.findById(id);
  }

  @Put(':id/status')
  @ApiOperation({ summary: 'Update game status (admin)' })
  async updateGameStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'INACTIVE' }
  ) {
    return this.gameService.updateStatus(id, body.status);
  }

  @Put(':id/featured')
  @ApiOperation({ summary: 'Update game featured status (admin)' })
  async updateGameFeatured(
    @Param('id') id: string,
    @Body() body: { featured: boolean }
  ) {
    return this.gameService.updateFeatured(id, body.featured);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get game by slug' })
  async getBySlug(@Param('slug') slug: string) {
    return this.gameService.findBySlug(slug);
  }

  /**
   * Launch a game session
   * Forwards request to aggregator-integration service
   */
  @Post(':id/launch')
  @ApiOperation({ summary: 'Launch game session' })
  async launchGame(
    @Param('id') gameId: string,
    @Body() dto: LaunchGameDto,
    @Headers('authorization') authorization: string,
    @Headers('x-player-id') playerId: string,
    @Req() req: FastifyRequest
  ) {
    this.logger.log(`Launch game ${gameId} for player ${playerId}`);

    if (!playerId) {
      throw new HttpException('Player ID is required', HttpStatus.BAD_REQUEST);
    }

    // Get client IP
    const forwardedFor = req.headers['x-forwarded-for'];
    const playerIp = (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : forwardedFor?.[0]) ||
                     req.ip ||
                     '127.0.0.1';

    // Get aggregator URL from config
    const aggregatorUrl = this.configService.get<string>('AGGREGATOR_INTEGRATION_URL', 'http://aggregator-integration:3007');

    try {
      // Increment popularity score
      await this.gameService.incrementPopularity(gameId);

      // Get language and user agent
      const acceptLanguage = req.headers['accept-language'];
      const language = (typeof acceptLanguage === 'string' ? acceptLanguage.split(',')[0] : acceptLanguage?.[0]) || 'en';
      const userAgent = req.headers['user-agent'];
      const platform = this.detectPlatform(typeof userAgent === 'string' ? userAgent : userAgent?.[0]);

      // Forward to aggregator-integration
      const response: AxiosResponse<{ data: { url: string; sessionId: string } }> = await firstValueFrom(
        this.httpService.post(`${aggregatorUrl}/v1/api/launch/game`, {
          playerId,
          gameId,
          language,
          platform,
          playerIp,
          currency: dto.currency,
          returnUrl: this.configService.get<string>('DEFAULT_LOBBY_URL', 'https://nexusgames.com/lobby')
        }, {
          headers: {
            'Authorization': authorization,
            'Content-Type': 'application/json'
          }
        })
      );

      // Return game URL for frontend
      return {
        gameUrl: response.data.data?.url,
        sessionId: response.data.data?.sessionId
      };
    } catch (error: any) {
      this.logger.error(`Failed to launch game ${gameId}`, error.response?.data || error.message);

      throw new HttpException(
        error.response?.data?.message || 'Failed to launch game',
        error.response?.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Detect platform from user agent
   */
  private detectPlatform(userAgent?: string): string {
    if (!userAgent) return 'WEB';

    const ua = userAgent.toLowerCase();
    if (ua.includes('mobile') || ua.includes('android') || ua.includes('iphone')) {
      return 'MOBILE';
    }
    return 'WEB';
  }
}
