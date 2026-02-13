import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { CategoryService } from './category.service';
import { CreateCategoryDto, UpdateCategoryDto, CategoryQueryDto } from './dto/category.dto';

@ApiTags('categories')
@Controller('categories')
export class CategoryController {
  private readonly logger = new Logger(CategoryController.name);

  constructor(private readonly categoryService: CategoryService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new category' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateCategoryDto,
  ) {
    this.logger.log(`POST /categories - Creating category for tenant ${tenantId}`);
    return this.categoryService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all categories (admin)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: CategoryQueryDto,
  ) {
    this.logger.log(`GET /categories - Listing categories for tenant ${tenantId}`);
    return this.categoryService.findAll(tenantId, query);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get all active categories (player-facing)' })
  async findActive(@Headers('x-tenant-id') tenantId: string) {
    this.logger.log(`GET /categories/active - Finding active categories for tenant ${tenantId}`);
    return this.categoryService.findActive(tenantId);
  }

  @Get('root')
  @ApiOperation({ summary: 'Get root categories (no parent)' })
  async findRoot(@Headers('x-tenant-id') tenantId: string) {
    this.logger.log(`GET /categories/root - Finding root categories for tenant ${tenantId}`);
    return this.categoryService.findRoot(tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get category by ID' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /categories/${id} - Finding category for tenant ${tenantId}`);
    return this.categoryService.findById(tenantId, id);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get category by slug' })
  @ApiParam({ name: 'slug', description: 'Category slug' })
  async findBySlug(
    @Headers('x-tenant-id') tenantId: string,
    @Param('slug') slug: string,
  ) {
    this.logger.log(`GET /categories/slug/${slug} - Finding category for tenant ${tenantId}`);
    return this.categoryService.findBySlug(tenantId, slug);
  }

  @Get('parent/:parentId')
  @ApiOperation({ summary: 'Get subcategories by parent ID' })
  @ApiParam({ name: 'parentId', description: 'Parent category UUID' })
  async findChildren(
    @Headers('x-tenant-id') tenantId: string,
    @Param('parentId') parentId: string,
  ) {
    this.logger.log(`GET /categories/parent/${parentId} - Finding subcategories for tenant ${tenantId}`);
    return this.categoryService.findChildren(tenantId, parentId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a category' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    this.logger.log(`PUT /categories/${id} - Updating category for tenant ${tenantId}`);
    return this.categoryService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a category' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /categories/${id} - Removing category for tenant ${tenantId}`);
    return this.categoryService.remove(tenantId, id);
  }
}
