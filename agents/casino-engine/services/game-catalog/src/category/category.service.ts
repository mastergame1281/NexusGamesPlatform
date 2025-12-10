import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Category } from './category.entity';

@Injectable()
export class CategoryService {
  private readonly logger = new Logger(CategoryService.name);

  constructor(
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
  ) {}

  async findAll(): Promise<Category[]> {
    this.logger.log('Finding all categories');
    return this.categoryRepository.find({
      order: { sortOrder: 'ASC', name: 'ASC' },
      relations: ['parent'],
    });
  }

  async findById(id: string): Promise<Category> {
    this.logger.log(`Finding category by ID: ${id}`);
    const category = await this.categoryRepository.findOne({
      where: { id },
      relations: ['parent'],
    });

    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }

    return category;
  }

  async findBySlug(slug: string): Promise<Category> {
    this.logger.log(`Finding category by slug: ${slug}`);
    const category = await this.categoryRepository.findOne({
      where: { slug },
      relations: ['parent'],
    });

    if (!category) {
      throw new NotFoundException(`Category with slug ${slug} not found`);
    }

    return category;
  }

  async findRootCategories(): Promise<Category[]> {
    this.logger.log('Finding root categories');
    return this.categoryRepository.find({
      where: { parentId: IsNull() },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  async findByParent(parentId: string): Promise<Category[]> {
    this.logger.log(`Finding categories by parent: ${parentId}`);
    return this.categoryRepository.find({
      where: { parentId },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }
}
