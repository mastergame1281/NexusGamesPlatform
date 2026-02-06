import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { LobbySectionService } from './lobby-section.service';
import { CreateLobbySectionDto, UpdateLobbySectionDto, LobbySectionQueryDto } from './dto/lobby-section.dto';

@ApiTags('lobby')
@Controller('lobby')
export class LobbySectionController {
  private readonly logger = new Logger(LobbySectionController.name);

  constructor(private readonly lobbySectionService: LobbySectionService) {}

  @Get('layout')
  @ApiOperation({ summary: 'Get full lobby layout (player-facing)' })
  async getLobbyLayout(@Headers('x-tenant-id') tenantId: string) {
    this.logger.log(`GET /lobby/layout - Getting lobby layout for tenant ${tenantId}`);
    return this.lobbySectionService.getLobbyLayout(tenantId);
  }

  @Post('sections')
  @ApiOperation({ summary: 'Create a new lobby section' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateLobbySectionDto,
  ) {
    this.logger.log(`POST /lobby/sections - Creating section for tenant ${tenantId}`);
    return this.lobbySectionService.create(tenantId, dto);
  }

  @Get('sections')
  @ApiOperation({ summary: 'Get all lobby sections (admin)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: LobbySectionQueryDto,
  ) {
    this.logger.log(`GET /lobby/sections - Listing sections for tenant ${tenantId}`);
    return this.lobbySectionService.findAll(tenantId, query);
  }

  @Get('sections/active')
  @ApiOperation({ summary: 'Get active lobby sections' })
  async findActive(@Headers('x-tenant-id') tenantId: string) {
    this.logger.log(`GET /lobby/sections/active - Finding active sections for tenant ${tenantId}`);
    return this.lobbySectionService.findActive(tenantId);
  }

  @Get('sections/type/:type')
  @ApiOperation({ summary: 'Get lobby sections by type' })
  async findByType(
    @Headers('x-tenant-id') tenantId: string,
    @Param('type') type: string,
  ) {
    this.logger.log(`GET /lobby/sections/type/${type} - Finding sections for tenant ${tenantId}`);
    return this.lobbySectionService.findByType(tenantId, type);
  }

  @Get('sections/:id')
  @ApiOperation({ summary: 'Get lobby section by ID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /lobby/sections/${id} - Finding section for tenant ${tenantId}`);
    return this.lobbySectionService.findById(tenantId, id);
  }

  @Get('sections/slug/:slug')
  @ApiOperation({ summary: 'Get lobby section by slug' })
  async findBySlug(
    @Headers('x-tenant-id') tenantId: string,
    @Param('slug') slug: string,
  ) {
    this.logger.log(`GET /lobby/sections/slug/${slug} - Finding section for tenant ${tenantId}`);
    return this.lobbySectionService.findBySlug(tenantId, slug);
  }

  @Put('sections/:id')
  @ApiOperation({ summary: 'Update a lobby section' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateLobbySectionDto,
  ) {
    this.logger.log(`PUT /lobby/sections/${id} - Updating section for tenant ${tenantId}`);
    return this.lobbySectionService.update(tenantId, id, dto);
  }

  @Put('sections/:id/games')
  @ApiOperation({ summary: 'Update games in a lobby section' })
  async updateGameIds(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() body: { gameIds: string[] },
  ) {
    this.logger.log(`PUT /lobby/sections/${id}/games - Updating game IDs for tenant ${tenantId}`);
    return this.lobbySectionService.updateGameIds(tenantId, id, body.gameIds);
  }

  @Delete('sections/:id')
  @ApiOperation({ summary: 'Delete a lobby section' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /lobby/sections/${id} - Removing section for tenant ${tenantId}`);
    return this.lobbySectionService.remove(tenantId, id);
  }
}
