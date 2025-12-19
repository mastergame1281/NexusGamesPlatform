import { Controller, Get, Param, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { CategoryService } from './category.service';

@ApiTags('categories')
@Controller('categories')
export class CategoryController {
  private readonly logger = new Logger(CategoryController.name);

  constructor(private readonly categoryService: CategoryService) {}

  @Get()
  @ApiOperation({ summary: 'Get all categories' })
  async findAll() {
    this.logger.log('GET /categories - Finding all categories');
    return this.categoryService.findAll();
  }

  @Get('root')
  @ApiOperation({ summary: 'Get root categories (no parent)' })
  async findRoot() {
    this.logger.log('GET /categories/root - Finding root categories');
    return this.categoryService.findRootCategories();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get category by ID' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  async findById(@Param('id') id: string) {
    this.logger.log(`GET /categories/${id} - Finding category by ID`);
    return this.categoryService.findById(id);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get category by slug' })
  @ApiParam({ name: 'slug', description: 'Category slug' })
  async findBySlug(@Param('slug') slug: string) {
    this.logger.log(`GET /categories/slug/${slug} - Finding category by slug`);
    return this.categoryService.findBySlug(slug);
  }

  @Get('parent/:parentId')
  @ApiOperation({ summary: 'Get subcategories by parent ID' })
  @ApiParam({ name: 'parentId', description: 'Parent category UUID' })
  async findByParent(@Param('parentId') parentId: string) {
    this.logger.log(`GET /categories/parent/${parentId} - Finding subcategories`);
    return this.categoryService.findByParent(parentId);
  }
}
