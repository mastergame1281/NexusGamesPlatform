import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { PageService } from './page.service';
import { CreatePageDto, UpdatePageDto, PageQueryDto } from './dto/page.dto';

@ApiTags('pages')
@Controller('pages')
export class PageController {
  private readonly logger = new Logger(PageController.name);

  constructor(private readonly pageService: PageService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new page' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreatePageDto,
  ) {
    this.logger.log(`POST /pages - Creating page for tenant ${tenantId}`);
    return this.pageService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all pages (admin)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: PageQueryDto,
  ) {
    this.logger.log(`GET /pages - Listing pages for tenant ${tenantId}`);
    return this.pageService.findAll(tenantId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get page by ID' })
  @ApiParam({ name: 'id', description: 'Page UUID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /pages/${id} - Finding page for tenant ${tenantId}`);
    return this.pageService.findById(tenantId, id);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get page by slug (admin)' })
  @ApiParam({ name: 'slug', description: 'Page slug' })
  async findBySlug(
    @Headers('x-tenant-id') tenantId: string,
    @Param('slug') slug: string,
  ) {
    this.logger.log(`GET /pages/slug/${slug} - Finding page for tenant ${tenantId}`);
    return this.pageService.findBySlug(tenantId, slug);
  }

  @Get('published/:slug')
  @ApiOperation({ summary: 'Get published page by slug (player-facing)' })
  @ApiParam({ name: 'slug', description: 'Page slug' })
  async findPublishedBySlug(
    @Headers('x-tenant-id') tenantId: string,
    @Param('slug') slug: string,
  ) {
    this.logger.log(`GET /pages/published/${slug} - Finding published page for tenant ${tenantId}`);
    return this.pageService.findPublishedBySlug(tenantId, slug);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a page' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePageDto,
  ) {
    this.logger.log(`PUT /pages/${id} - Updating page for tenant ${tenantId}`);
    return this.pageService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a page' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /pages/${id} - Removing page for tenant ${tenantId}`);
    return this.pageService.remove(tenantId, id);
  }
}
