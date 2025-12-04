import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { BonusTemplateService } from './bonus-template.service';
import { BonusTemplate, TemplateCategory } from './entities/bonus-template.entity';
import { Bonus, BonusStatus } from './entities/bonus.entity';
import { CreateBonusFromTemplateInput, CreateTemplateInput, UpdateTemplateInput } from './dto/template.input';

@Resolver(() => BonusTemplate)
export class BonusTemplateResolver {
  constructor(private readonly templateService: BonusTemplateService) {}

  @Query(() => [BonusTemplate], { name: 'bonusTemplates' })
  async getTemplates(
    @Args('category', { type: () => TemplateCategory, nullable: true }) category?: TemplateCategory,
  ): Promise<BonusTemplate[]> {
    return this.templateService.findAll(category);
  }

  @Query(() => BonusTemplate, { name: 'bonusTemplate', nullable: true })
  async getTemplate(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<BonusTemplate | null> {
    return this.templateService.findOne(id);
  }

  @Mutation(() => BonusTemplate)
  async createBonusTemplate(
    @Args('input') input: CreateTemplateInput,
  ): Promise<BonusTemplate> {
    return this.templateService.createTemplate(input);
  }

  @Mutation(() => BonusTemplate)
  async updateBonusTemplate(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateTemplateInput,
  ): Promise<BonusTemplate> {
    return this.templateService.updateTemplate(id, input);
  }

  @Mutation(() => Boolean)
  async deleteBonusTemplate(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    return this.templateService.deleteTemplate(id);
  }

  @Mutation(() => Bonus)
  async createBonusFromTemplate(
    @Args('input') input: CreateBonusFromTemplateInput,
  ): Promise<Bonus> {
    return this.templateService.createBonusFromTemplate(input.templateId, {
      name: input.name,
      description: input.description,
      startDate: input.startDate,
      endDate: input.endDate,
      bonusCode: input.bonusCode,
      requiresCode: input.requiresCode,
      isAutoClaim: input.isAutoClaim,
      status: input.activateImmediately ? BonusStatus.ACTIVE : BonusStatus.DRAFT,
    });
  }
}
