import { Controller, Get, Post, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SearchService } from './search.service';
import { GameSearchDto, IndexGameDto, BulkIndexDto } from './dto/search.dto';

@ApiTags('search')
@Controller('search')
export class SearchController {
  private readonly logger = new Logger(SearchController.name);

  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Search games' })
  async search(
    @Headers('x-tenant-id') tenantId: string,
    @Query() dto: GameSearchDto,
  ) {
    this.logger.log(`GET /search - Searching games for tenant ${tenantId}`);
    return this.searchService.search(tenantId, dto);
  }

  @Get('suggest')
  @ApiOperation({ summary: 'Get search autocomplete suggestions' })
  async suggest(
    @Headers('x-tenant-id') tenantId: string,
    @Query('q') query: string,
    @Query('limit') limit?: string,
  ) {
    this.logger.log(`GET /search/suggest - Getting suggestions for tenant ${tenantId}`);
    const numLimit = limit ? parseInt(limit, 10) : 5;
    return this.searchService.suggest(tenantId, query, numLimit);
  }

  @Post('index')
  @ApiOperation({ summary: 'Index a single game (internal use)' })
  async indexGame(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: IndexGameDto,
  ) {
    this.logger.log(`POST /search/index - Indexing game for tenant ${tenantId}`);
    return this.searchService.indexGame(tenantId, dto);
  }

  @Post('index/bulk')
  @ApiOperation({ summary: 'Bulk index games (internal use)' })
  async bulkIndex(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: BulkIndexDto,
  ) {
    this.logger.log(`POST /search/index/bulk - Bulk indexing for tenant ${tenantId}`);
    return this.searchService.bulkIndex(tenantId, dto.games);
  }

  @Delete('index/:gameId')
  @ApiOperation({ summary: 'Remove a game from search index (internal use)' })
  async removeFromIndex(
    @Headers('x-tenant-id') tenantId: string,
    @Param('gameId') gameId: string,
  ) {
    this.logger.log(`DELETE /search/index/${gameId} - Removing from index for tenant ${tenantId}`);
    return this.searchService.removeFromIndex(tenantId, gameId);
  }
}
