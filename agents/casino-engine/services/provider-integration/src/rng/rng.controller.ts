import { Controller, Post, Get, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { RngService } from './rng.service';
import {
  GenerateRandomNumberDto,
  GenerateRandomBytesDto,
  ShuffleArrayDto,
  RandomNumberResponse,
  RandomFloatResponse,
  RandomBytesResponse,
  ShuffleArrayResponse,
  SeedGenerationResponse,
} from './dto/rng.dto';

/**
 * GLI-19 §3 Compliant RNG Controller
 * Provides API endpoints for random number generation and testing
 */
@ApiTags('RNG')
@Controller('rng')
export class RngController {
  constructor(private readonly rngService: RngService) {}

  @Post('random-number')
  @ApiOperation({ summary: 'Generate cryptographically secure random integer' })
  @ApiResponse({ status: 201, description: 'Random number generated', type: RandomNumberResponse })
  @ApiResponse({ status: 400, description: 'Invalid parameters' })
  async generateRandomNumber(
    @Body() dto: GenerateRandomNumberDto,
  ): Promise<RandomNumberResponse> {
    return await this.rngService.generateRandomNumber(
      dto.min,
      dto.max,
      dto.sessionId,
      dto.userId,
    );
  }

  @Get('random-float')
  @ApiOperation({ summary: 'Generate cryptographically secure random float (0-1)' })
  @ApiResponse({ status: 200, description: 'Random float generated', type: RandomFloatResponse })
  async generateRandomFloat(
    @Query('sessionId') sessionId?: string,
    @Query('userId') userId?: string,
  ): Promise<RandomFloatResponse> {
    return await this.rngService.generateRandomFloat(sessionId, userId);
  }

  @Post('random-bytes')
  @ApiOperation({ summary: 'Generate cryptographically secure random bytes' })
  @ApiResponse({ status: 201, description: 'Random bytes generated', type: RandomBytesResponse })
  @ApiResponse({ status: 400, description: 'Invalid length parameter' })
  async generateRandomBytes(
    @Body() dto: GenerateRandomBytesDto,
  ): Promise<RandomBytesResponse> {
    return await this.rngService.generateRandomBytes(dto.length, dto.sessionId);
  }

  @Post('shuffle')
  @ApiOperation({ summary: 'Shuffle array using Fisher-Yates with cryptographic randomness' })
  @ApiResponse({ status: 201, description: 'Array shuffled', type: ShuffleArrayResponse })
  @ApiResponse({ status: 400, description: 'Invalid array parameter' })
  async shuffleArray(
    @Body() dto: ShuffleArrayDto,
  ): Promise<ShuffleArrayResponse> {
    return await this.rngService.shuffleArray(dto.array, dto.sessionId, dto.userId);
  }

  @Post('generate-seed')
  @ApiOperation({ summary: 'Generate new cryptographic seed from hardware entropy' })
  @ApiResponse({ status: 201, description: 'Seed generated', type: SeedGenerationResponse })
  async generateSeed(): Promise<SeedGenerationResponse> {
    return await this.rngService.generateSeed();
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Retrieve RNG audit logs for compliance' })
  @ApiResponse({ status: 200, description: 'Audit logs retrieved' })
  async getAuditLogs(
    @Query('limit') limit: number = 100,
    @Query('offset') offset: number = 0,
    @Query('tenantId') tenantId?: string,
  ) {
    return await this.rngService.getAuditLogs(limit, offset, tenantId);
  }
}
