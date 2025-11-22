import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  ParseIntPipe,
  Logger,
  HttpException,
  HttpStatus
} from '@nestjs/common';
import { GameSyncService, SyncResult } from './game-sync.service';
import { AggregatorService } from '../aggregator/aggregator.service';

@Controller('sync')
export class SyncController {
  private readonly logger = new Logger(SyncController.name);

  constructor(
    private gameSyncService: GameSyncService,
    private aggregatorService: AggregatorService
  ) {}

  /**
   * Get list of available products from GSC
   */
  @Get('products')
  async getProducts() {
    try {
      const gscAdapter = this.aggregatorService.getGscAdapter();
      const products = await gscAdapter.getProducts();

      return {
        success: true,
        data: products
      };
    } catch (error) {
      this.logger.error('Failed to get products', error);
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
   * Get sync status for all products
   */
  @Get('status')
  async getSyncStatus() {
    try {
      const status = await this.gameSyncService.getSyncStatus();

      return {
        success: true,
        data: status
      };
    } catch (error) {
      this.logger.error('Failed to get sync status', error);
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
   * Sync games for a specific product
   */
  @Post('product/:productCode')
  async syncProduct(
    @Param('productCode', ParseIntPipe) productCode: number
  ): Promise<{ success: boolean; data: SyncResult }> {
    this.logger.log(`Starting sync for product ${productCode}`);

    try {
      const result = await this.gameSyncService.syncProductGames(productCode);

      return {
        success: true,
        data: result
      };
    } catch (error) {
      this.logger.error(`Failed to sync product ${productCode}`, error);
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
   * Sync all products
   */
  @Post('all')
  async syncAll(): Promise<{ success: boolean; data: SyncResult[] }> {
    this.logger.log('Starting sync for all products');

    try {
      const results = await this.gameSyncService.syncAllProducts();

      return {
        success: true,
        data: results
      };
    } catch (error) {
      this.logger.error('Failed to sync all products', error);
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
   * Get games for a specific product (preview without syncing)
   */
  @Get('preview/:productCode')
  async previewGames(
    @Param('productCode', ParseIntPipe) productCode: number,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50
  ) {
    try {
      const gscAdapter = this.aggregatorService.getGscAdapter();
      const games = await gscAdapter.getGames(productCode);

      // Paginate
      const start = (page - 1) * limit;
      const paginatedGames = games.slice(start, start + limit);

      return {
        success: true,
        data: {
          total: games.length,
          page,
          limit,
          games: paginatedGames
        }
      };
    } catch (error) {
      this.logger.error(`Failed to preview games for product ${productCode}`, error);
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
   * Get game mapping by external ID
   */
  @Get('mapping/:externalId')
  async getGameMapping(@Param('externalId') externalId: string) {
    try {
      const mapping = await this.gameSyncService.getGameMapping(externalId);

      if (!mapping) {
        throw new HttpException(
          {
            success: false,
            message: 'Game mapping not found'
          },
          HttpStatus.NOT_FOUND
        );
      }

      return {
        success: true,
        data: mapping
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;

      this.logger.error(`Failed to get mapping for ${externalId}`, error);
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
