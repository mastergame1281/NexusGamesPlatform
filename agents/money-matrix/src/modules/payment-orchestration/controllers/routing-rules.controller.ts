import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RoutingRule } from '../entities/routing-rule.entity';
import { RoutingDecision } from '../entities/routing-decision.entity';
import { CreateRoutingRuleDto, UpdateRoutingRuleDto } from '../dto/orchestration.dto';
import { RoutingEngineService } from '../services/routing-engine.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

@ApiTags('Routing Rules')
@Controller('routing-rules')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class RoutingRulesController {
  constructor(
    @InjectRepository(RoutingRule)
    private readonly ruleRepo: Repository<RoutingRule>,
    @InjectRepository(RoutingDecision)
    private readonly decisionRepo: Repository<RoutingDecision>,
    private readonly routingEngine: RoutingEngineService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create new routing rule' })
  @ApiResponse({
    status: 201,
    description: 'Routing rule created successfully',
  })
  async createRule(
    @Body() dto: CreateRoutingRuleDto,
    @Req() req: any,
  ): Promise<RoutingRule> {
    const rule = this.ruleRepo.create({
      ...dto,
      conditionType: dto.conditionType as any,
      action: dto.action as any,
    });
    const savedRule = await this.ruleRepo.save(rule) as RoutingRule;

    // Audit log: Routing rule created
    await this.kafkaProducer.emit('audit.payment', savedRule.id, {
      tenantId: savedRule.tenantId,
      event: 'ROUTING_RULE_CREATED',
      category: 'routing',
      severity: 'info',
      timestamp: new Date().toISOString(),
      description: `Routing rule created: ${savedRule.name}`,
      metadata: {
        ruleId: savedRule.id,
        ruleName: savedRule.name,
        conditionType: savedRule.conditionType,
        action: savedRule.action,
        priority: savedRule.priority,
        isEnabled: savedRule.isEnabled,
        createdBy: req.user?.userId,
      },
    });

    return savedRule;
  }

  @Get()
  @ApiOperation({ summary: 'Get all routing rules for tenant' })
  @ApiResponse({
    status: 200,
    description: 'List of routing rules',
  })
  async getRules(
    @Query('tenantId') tenantId: string,
  ): Promise<RoutingRule[]> {
    return this.ruleRepo.find({
      where: { tenantId },
      order: { priority: 'DESC', createdAt: 'DESC' },
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get routing rule by ID' })
  @ApiResponse({
    status: 200,
    description: 'Routing rule details',
  })
  async getRule(@Param('id') id: string): Promise<RoutingRule | null> {
    return this.ruleRepo.findOne({ where: { id } });
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update routing rule' })
  @ApiResponse({
    status: 200,
    description: 'Routing rule updated successfully',
  })
  async updateRule(
    @Param('id') id: string,
    @Body() dto: UpdateRoutingRuleDto,
    @Req() req: any,
  ): Promise<RoutingRule> {
    const existingRule = await this.ruleRepo.findOne({ where: { id } });
    if (!existingRule) {
      throw new Error('Routing rule not found');
    }

    await this.ruleRepo.update(id, dto);
    const updatedRule = await this.ruleRepo.findOne({ where: { id } });
    if (!updatedRule) {
      throw new Error('Failed to fetch updated routing rule');
    }

    // Audit log: Routing rule updated
    await this.kafkaProducer.emit('audit.payment', updatedRule.id, {
      tenantId: updatedRule.tenantId,
      event: 'ROUTING_RULE_UPDATED',
      category: 'routing',
      severity: 'info',
      timestamp: new Date().toISOString(),
      description: `Routing rule updated: ${updatedRule.name}`,
      metadata: {
        ruleId: updatedRule.id,
        ruleName: updatedRule.name,
        changes: this.getChanges(existingRule, updatedRule),
        updatedBy: req.user?.userId,
      },
    });

    return updatedRule;
  }

  private getChanges(oldRule: RoutingRule, newRule: RoutingRule): Record<string, any> {
    const changes: Record<string, any> = {};
    const fieldsToCheck = ['name', 'conditionType', 'action', 'priority', 'isEnabled', 'conditionConfig', 'actionConfig'];

    for (const field of fieldsToCheck) {
      const oldValue = (oldRule as any)[field];
      const newValue = (newRule as any)[field];
      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        changes[field] = { old: oldValue, new: newValue };
      }
    }

    return changes;
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete routing rule' })
  @ApiResponse({
    status: 204,
    description: 'Routing rule deleted successfully',
  })
  async deleteRule(
    @Param('id') id: string,
    @Req() req: any,
  ): Promise<void> {
    const rule = await this.ruleRepo.findOne({ where: { id } });

    if (!rule) {
      throw new Error('Routing rule not found');
    }

    await this.ruleRepo.delete(id);

    // Audit log: Routing rule deleted
    await this.kafkaProducer.emit('audit.payment', rule.id, {
      tenantId: rule.tenantId,
      event: 'ROUTING_RULE_DELETED',
      category: 'routing',
      severity: 'warning',
      timestamp: new Date().toISOString(),
      description: `Routing rule deleted: ${rule.name}`,
      metadata: {
        ruleId: rule.id,
        ruleName: rule.name,
        conditionType: rule.conditionType,
        action: rule.action,
        deletedBy: req.user?.userId,
      },
    });
  }

  @Post(':id/toggle')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Enable/disable routing rule' })
  @ApiResponse({
    status: 200,
    description: 'Routing rule toggled successfully',
  })
  async toggleRule(
    @Param('id') id: string,
    @Req() req: any,
  ): Promise<RoutingRule> {
    const rule = await this.ruleRepo.findOne({ where: { id } });
    if (!rule) {
      throw new Error('Rule not found');
    }

    const wasEnabled = rule.isEnabled;
    rule.isEnabled = !rule.isEnabled;
    const savedRule = await this.ruleRepo.save(rule);

    // Audit log: Routing rule toggled
    await this.kafkaProducer.emit('audit.payment', savedRule.id, {
      tenantId: savedRule.tenantId,
      event: 'ROUTING_RULE_TOGGLED',
      category: 'routing',
      severity: 'info',
      timestamp: new Date().toISOString(),
      description: `Routing rule ${savedRule.isEnabled ? 'enabled' : 'disabled'}: ${savedRule.name}`,
      metadata: {
        ruleId: savedRule.id,
        ruleName: savedRule.name,
        previousState: wasEnabled ? 'enabled' : 'disabled',
        newState: savedRule.isEnabled ? 'enabled' : 'disabled',
        toggledBy: req.user?.userId,
      },
    });

    return savedRule;
  }

  @Post('evaluate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Evaluate routing rules for a transaction context' })
  @ApiResponse({
    status: 200,
    description: 'Routing evaluation result with selected provider',
  })
  async evaluateRules(
    @Body() body: { amount: number; currency: string; paymentMethod: string; country?: string; tenantId: string },
  ) {
    const rules = await this.ruleRepo.find({
      where: { tenantId: body.tenantId, isEnabled: true },
      order: { priority: 'DESC' },
    });

    const matchingRules = rules.filter((rule) => {
      const config = rule.conditionConfig;
      if (rule.conditionType === 'amount_range') {
        if (config.minAmount && body.amount < config.minAmount) return false;
        if (config.maxAmount && body.amount > config.maxAmount) return false;
      }
      if (rule.conditionType === 'currency' && config.currencies && !config.currencies.includes(body.currency)) {
        return false;
      }
      if (rule.conditionType === 'country' && body.country && config.countries && !config.countries.includes(body.country)) {
        return false;
      }
      if (rule.conditionType === 'payment_method' && config.methods && !config.methods.includes(body.paymentMethod)) {
        return false;
      }
      return true;
    });

    return {
      totalRulesEvaluated: rules.length,
      matchingRules: matchingRules.map((r) => ({
        id: r.id,
        name: r.name,
        conditionType: r.conditionType,
        action: r.action,
        actionConfig: r.actionConfig,
        priority: r.priority,
      })),
      context: {
        amount: body.amount,
        currency: body.currency,
        paymentMethod: body.paymentMethod,
        country: body.country || null,
        tenantId: body.tenantId,
      },
    };
  }

  @Get('decisions/recent')
  @ApiOperation({ summary: 'Get recent routing decisions for analytics' })
  @ApiResponse({
    status: 200,
    description: 'Recent routing decisions',
  })
  async getRecentDecisions(
    @Query('tenantId') tenantId: string,
    @Query('limit') limit: number = 100,
  ): Promise<RoutingDecision[]> {
    return this.routingEngine.getRoutingDecisions(tenantId, limit);
  }

  @Get('decisions/:transactionId')
  @ApiOperation({ summary: 'Get routing decision for specific transaction' })
  @ApiResponse({
    status: 200,
    description: 'Routing decision details',
  })
  async getDecision(
    @Param('transactionId') transactionId: string,
  ): Promise<RoutingDecision | null> {
    return this.decisionRepo.findOne({ where: { transactionId } });
  }
}
