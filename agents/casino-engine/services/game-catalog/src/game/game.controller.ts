import { Controller, Get, Query, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { GameService } from './game.service';
import { GameSearchDto } from './dto/game-search.dto';

@ApiTags('games')
@Controller('games')
export class GameController {
  constructor(private readonly gameService: GameService) {}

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

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get game by slug' })
  async getBySlug(@Param('slug') slug: string) {
    return this.gameService.findBySlug(slug);
  }
}
