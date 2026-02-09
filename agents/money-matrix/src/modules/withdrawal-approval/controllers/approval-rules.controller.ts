import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiHeader,
} from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApprovalRule, ApprovalRuleType } from '../entities/approval-rule.entity';
import { ApprovalEngineService } from '../services/approval-engine.service';
import {
  CreateApprovalRuleDto,
  UpdateApprovalRuleDto,
  ApprovalRuleResponseDto,
} from '../dto/approval-rule.dto';

@ApiTags('Approval Rules')
@Controller('approval-rules')
@ApiBearerAuth()
@ApiHeader({ name: 'x-tenant-id', required: false, description: 'Tenant ID' })
export class ApprovalRulesController {
  private readonly logger = new Logger(ApprovalRulesController.name);

  constructor(
    @InjectRepository(ApprovalRule)
    private readonly ruleRepo: Repository<ApprovalRule>,
    private readonly engineService: ApprovalEngineService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all approval rules' })
  @ApiQuery({ name: 'type', enum: ApprovalRuleType, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (1-based)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of records to return' })
  @ApiResponse({ status: 200, description: 'Rules retrieved' })
  @ApiResponse({ status: 500, description: 'Internal server error' })
  async getRules(
    @Headers('x-tenant-id') tenantId: string,
    @Query('type') type?: ApprovalRuleType,
    @Query('isActive') isActive?: boolean,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<{ data: ApprovalRuleResponseDto[]; total: number; page: number; limit: number }> {
    try {
      const where: any = {};

      if (tenantId) {
        where.tenantId = tenantId;
      }

      if (type) {
        where.type = type;
      }

      if (isActive !== undefined) {
        where.isActive = isActive;
      }

      const take = limit ? Number(limit) : 50;
      const pageNum = page ? Math.max(1, Number(page)) : 1;
      const skip = (pageNum - 1) * take;

      const [data, total] = await this.ruleRepo.findAndCount({
        where,
        order: { priority: 'ASC' },
        take,
        skip,
      });

      return { data, total, page: pageNum, limit: take };
    } catch (error) {
      this.logger.error(`Failed to fetch approval rules: ${error.message}`, error.stack);
      throw new InternalServerErrorException('Failed to fetch approval rules');
    }
  }

  // Static routes MUST come before :id parameterized routes

  @Post('seed-defaults')
  @ApiOperation({ summary: 'Seed default approval rules for tenant' })
  @ApiResponse({ status: 201, description: 'Default rules seeded' })
  async seedDefaults(
    @Headers('x-tenant-id') tenantId: string,
    @Query('createdBy') createdBy?: string,
  ): Promise<{ created: number; message: string }> {
    // Check if rules already exist for this tenant
    const existingCount = await this.ruleRepo.count({
      where: tenantId ? { tenantId } : {},
    });

    if (existingCount > 0) {
      return { created: 0, message: `${existingCount} rules already exist for tenant` };
    }

    const defaultRules = this.engineService.getDefaultRules();

    const rules = defaultRules.map(ruleData =>
      this.ruleRepo.create({
        ...ruleData,
        tenantId: tenantId || undefined,
        createdBy: createdBy || 'SYSTEM',
        conditions: [],
        isActive: true,
      })
    );

    await this.ruleRepo.save(rules);

    return { created: rules.length, message: `Seeded ${rules.length} default approval rules` };
  }

  @Post('reorder')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reorder rules by priority' })
  @ApiResponse({ status: 200, description: 'Rules reordered' })
  async reorderRules(
    @Body() orderData: { ruleId: string; priority: number }[],
    @Query('updatedBy') updatedBy: string,
  ): Promise<{ updated: number }> {
    let updated = 0;

    for (const item of orderData) {
      const result = await this.ruleRepo.update(
        { id: item.ruleId },
        { priority: item.priority, updatedBy },
      );
      if (result.affected) {
        updated++;
      }
    }

    return { updated };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get rule by ID' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiResponse({ status: 200, description: 'Rule retrieved', type: ApprovalRuleResponseDto })
  @ApiResponse({ status: 404, description: 'Rule not found' })
  async getRuleById(@Param('id') id: string): Promise<ApprovalRuleResponseDto> {
    const rule = await this.ruleRepo.findOne({ where: { id } });

    if (!rule) {
      throw new NotFoundException(`Rule ${id} not found`);
    }

    return rule;
  }

  @Post()
  @ApiOperation({ summary: 'Create a new approval rule' })
  @ApiResponse({ status: 201, description: 'Rule created', type: ApprovalRuleResponseDto })
  async createRule(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateApprovalRuleDto,
    @Query('createdBy') createdBy: string,
  ): Promise<ApprovalRuleResponseDto> {
    const rule = this.ruleRepo.create({
      ...dto,
      tenantId: dto.tenantId || tenantId,
      createdBy,
      conditions: dto.conditions || [],
    });

    return this.ruleRepo.save(rule);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an approval rule' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiResponse({ status: 200, description: 'Rule updated', type: ApprovalRuleResponseDto })
  @ApiResponse({ status: 404, description: 'Rule not found' })
  async updateRule(
    @Param('id') id: string,
    @Body() dto: UpdateApprovalRuleDto,
    @Query('updatedBy') updatedBy: string,
  ): Promise<ApprovalRuleResponseDto> {
    const rule = await this.ruleRepo.findOne({ where: { id } });

    if (!rule) {
      throw new NotFoundException(`Rule ${id} not found`);
    }

    Object.assign(rule, dto, { updatedBy });

    return this.ruleRepo.save(rule);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an approval rule' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiResponse({ status: 204, description: 'Rule deleted' })
  @ApiResponse({ status: 404, description: 'Rule not found' })
  async deleteRule(@Param('id') id: string): Promise<void> {
    const rule = await this.ruleRepo.findOne({ where: { id } });

    if (!rule) {
      throw new NotFoundException(`Rule ${id} not found`);
    }

    await this.ruleRepo.remove(rule);
  }

  @Post(':id/toggle')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Toggle rule active status' })
  @ApiParam({ name: 'id', description: 'Rule ID' })
  @ApiResponse({ status: 200, description: 'Rule toggled', type: ApprovalRuleResponseDto })
  @ApiResponse({ status: 404, description: 'Rule not found' })
  async toggleRule(
    @Param('id') id: string,
    @Query('updatedBy') updatedBy: string,
  ): Promise<ApprovalRuleResponseDto> {
    const rule = await this.ruleRepo.findOne({ where: { id } });

    if (!rule) {
      throw new NotFoundException(`Rule ${id} not found`);
    }

    rule.isActive = !rule.isActive;
    rule.updatedBy = updatedBy;

    return this.ruleRepo.save(rule);
  }

  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Duplicate an approval rule' })
  @ApiParam({ name: 'id', description: 'Rule ID to duplicate' })
  @ApiResponse({ status: 201, description: 'Rule duplicated', type: ApprovalRuleResponseDto })
  @ApiResponse({ status: 404, description: 'Rule not found' })
  async duplicateRule(
    @Param('id') id: string,
    @Query('createdBy') createdBy: string,
  ): Promise<ApprovalRuleResponseDto> {
    const rule = await this.ruleRepo.findOne({ where: { id } });

    if (!rule) {
      throw new NotFoundException(`Rule ${id} not found`);
    }

    const { id: _, createdAt, updatedAt, ...ruleData } = rule;

    const newRule = this.ruleRepo.create({
      ...ruleData,
      name: `${rule.name} (Copy)`,
      createdBy,
      isActive: false, // New duplicates start inactive
    });

    return this.ruleRepo.save(newRule);
  }
}
