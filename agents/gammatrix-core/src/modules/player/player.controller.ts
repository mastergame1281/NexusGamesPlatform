import { Controller, Get, Put, Delete, Param, Body, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { PlayerService, PlayerFilters } from './player.service';
import { UpdatePlayerDto } from './dto/update-player.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('players')
@Controller('players')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PlayerController {
  constructor(private playerService: PlayerService) {}

  @Get()
  @ApiOperation({ summary: 'Get players list with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'vipTier', required: false, type: String })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('vipTier') vipTier?: string,
  ) {
    const filters: PlayerFilters = {
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      status,
      search,
      vipTier,
    };
    return this.playerService.findAllPaginated(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get player by ID' })
  findOne(@Param('id') id: string) {
    return this.playerService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update player' })
  update(@Param('id') id: string, @Body() dto: UpdatePlayerDto) {
    return this.playerService.update(id, dto);
  }

  @Put(':id/suspend')
  @ApiOperation({ summary: 'Suspend player' })
  suspend(@Param('id') id: string) {
    return this.playerService.suspend(id);
  }

  @Put(':id/activate')
  @ApiOperation({ summary: 'Activate player' })
  activate(@Param('id') id: string) {
    return this.playerService.activate(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete player' })
  delete(@Param('id') id: string) {
    return this.playerService.delete(id);
  }
}
