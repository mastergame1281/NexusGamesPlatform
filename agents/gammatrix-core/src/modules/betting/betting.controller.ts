import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiHeader,
  ApiResponse,
  ApiQuery,
} from '@nestjs/swagger';
import { BettingService } from './betting.service';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import { ServiceOrJwtAuthGuard } from '../../common/guards/service-or-jwt-auth.guard';
import {
  PlaceBetDto,
  SettleRoundDto,
  GetRoundsQueryDto,
  PlaceBetResponseDto,
  GameRoundResponseDto,
  PaginatedRoundsResponseDto,
} from './dto/betting.dto';
import { GameRoundStatus } from './entities/game-round.entity';

@ApiTags('betting')
@Controller('betting')
@ApiBearerAuth()
export class BettingController {
  constructor(private bettingService: BettingService) {}

  // ============ Bet Operations (internal service use) ============

  @Post('bet')
  @UseGuards(ServiceAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Place a bet or process win/refund (unified endpoint)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: true })
  @ApiResponse({ status: 200, description: 'Bet processed successfully', type: PlaceBetResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid request or insufficient balance' })
  @ApiResponse({ status: 409, description: 'Duplicate bet (idempotency - returns existing bet)' })
  async placeBet(@Body() dto: PlaceBetDto): Promise<PlaceBetResponseDto> {
    return this.bettingService.placeBet(dto);
  }

  // ============ Round Operations ============

  @Post('rounds/:roundId/settle')
  @UseGuards(ServiceAuthGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Settle a game round (internal service use)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: true })
  @ApiResponse({ status: 200, description: 'Round settled', type: GameRoundResponseDto })
  @ApiResponse({ status: 404, description: 'Round not found' })
  async settleRound(
    @Param('roundId') roundId: string,
    @Body() dto: SettleRoundDto,
  ): Promise<GameRoundResponseDto> {
    dto.roundId = roundId;
    return this.bettingService.settleRound(dto);
  }

  @Get('rounds')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get game rounds with pagination and filters' })
  @ApiQuery({ name: 'playerId', required: false })
  @ApiQuery({ name: 'provider', required: false })
  @ApiQuery({ name: 'gameCode', required: false })
  @ApiQuery({ name: 'status', enum: GameRoundStatus, required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiResponse({ status: 200, description: 'Paginated rounds', type: PaginatedRoundsResponseDto })
  async getRounds(@Query() query: GetRoundsQueryDto): Promise<PaginatedRoundsResponseDto> {
    return this.bettingService.getRounds(query);
  }

  @Get('rounds/:roundId')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get a game round by ID' })
  @ApiResponse({ status: 200, description: 'Round found', type: GameRoundResponseDto })
  @ApiResponse({ status: 404, description: 'Round not found' })
  async getRound(@Param('roundId') roundId: string): Promise<GameRoundResponseDto> {
    return this.bettingService.getRound(roundId);
  }

  @Get('rounds/external/:provider/:externalRoundId')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get a game round by provider and external round ID (internal)' })
  @ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal service API key', required: false })
  @ApiResponse({ status: 200, description: 'Round found', type: GameRoundResponseDto })
  @ApiResponse({ status: 404, description: 'Round not found' })
  async getRoundByExternalId(
    @Param('provider') provider: string,
    @Param('externalRoundId') externalRoundId: string,
  ): Promise<GameRoundResponseDto | null> {
    return this.bettingService.getRoundByExternalId(provider, externalRoundId);
  }

  @Get('rounds/:roundId/bets')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get all bets for a game round' })
  @ApiResponse({ status: 200, description: 'Bets for round' })
  async getBetsForRound(@Param('roundId') roundId: string) {
    const bets = await this.bettingService.getBetsForRound(roundId);
    return { data: bets };
  }

  // ============ Player Stats ============

  @Get('players/:playerId/stats')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get betting statistics for a player' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiResponse({ status: 200, description: 'Player betting statistics' })
  async getPlayerStats(
    @Param('playerId') playerId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.bettingService.getPlayerStats(
      playerId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  @Get('players/:playerId/rounds')
  @UseGuards(ServiceOrJwtAuthGuard)
  @ApiOperation({ summary: 'Get game rounds for a player' })
  @ApiQuery({ name: 'status', enum: GameRoundStatus, required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false })
  @ApiResponse({ status: 200, description: 'Paginated rounds for player', type: PaginatedRoundsResponseDto })
  async getPlayerRounds(
    @Param('playerId') playerId: string,
    @Query() query: GetRoundsQueryDto,
  ): Promise<PaginatedRoundsResponseDto> {
    query.playerId = playerId;
    return this.bettingService.getRounds(query);
  }
}
