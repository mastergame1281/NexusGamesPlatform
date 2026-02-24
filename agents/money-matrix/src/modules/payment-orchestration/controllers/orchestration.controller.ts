import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Request } from 'express';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { PaymentOrchestratorService } from '../services/payment-orchestrator.service';
import { RoutingRule } from '../entities/routing-rule.entity';
import { RoutingDecision } from '../entities/routing-decision.entity';
import {
  InitiateDepositDto,
  InitiateWithdrawalDto,
  SelectProviderDto,
  DepositResultDto,
  WithdrawalResultDto,
  ProviderHealthResponseDto,
} from '../dto/orchestration.dto';

@ApiTags('Payment Orchestration')
@Controller('orchestration')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class OrchestrationController {
  constructor(
    private readonly orchestrator: PaymentOrchestratorService,
    @InjectRepository(RoutingRule)
    private readonly ruleRepo: Repository<RoutingRule>,
    @InjectRepository(RoutingDecision)
    private readonly decisionRepo: Repository<RoutingDecision>,
  ) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  @Get('routes')
  @ApiOperation({ summary: 'Get configured orchestration routes (routing rules)' })
  @ApiResponse({
    status: 200,
    description: 'List of orchestration routes',
  })
  async getRoutes(
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const where: any = { tenantId };

    const rules = await this.ruleRepo.find({
      where,
      order: { priority: 'DESC', createdAt: 'DESC' },
    });

    return {
      routes: rules.map((r) => ({
        id: r.id,
        name: r.name,
        description: r.description,
        isEnabled: r.isEnabled,
        priority: r.priority,
        conditionType: r.conditionType,
        conditionConfig: r.conditionConfig,
        action: r.action,
        actionConfig: r.actionConfig,
        appliesToDeposit: r.appliesToDeposit,
        appliesToWithdrawal: r.appliesToWithdrawal,
        validFrom: r.validFrom,
        validUntil: r.validUntil,
        usageCount: r.usageCount,
        lastUsedAt: r.lastUsedAt,
      })),
      total: rules.length,
    };
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get orchestration statistics' })
  @ApiResponse({
    status: 200,
    description: 'Orchestration statistics',
  })
  async getStats(
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const where: any = { tenantId };

    const decisions = await this.decisionRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: 1000,
    });

    const totalTransactions = decisions.length;
    const avgExecutionTime = totalTransactions > 0
      ? decisions.reduce((sum, d) => sum + (d.executionTimeMs || 0), 0) / totalTransactions
      : 0;

    const providerCounts: Record<string, { count: number; fallbackCount: number }> = {};
    for (const d of decisions) {
      if (!providerCounts[d.selectedProvider]) {
        providerCounts[d.selectedProvider] = { count: 0, fallbackCount: 0 };
      }
      providerCounts[d.selectedProvider].count++;
      if (d.wasFallback) {
        providerCounts[d.selectedProvider].fallbackCount++;
      }
    }

    const providerBreakdown = Object.entries(providerCounts).map(([provider, stats]) => ({
      provider,
      transactionCount: stats.count,
      fallbackCount: stats.fallbackCount,
      percentage: totalTransactions > 0 ? ((stats.count / totalTransactions) * 100).toFixed(1) : '0',
    }));

    return {
      totalTransactions,
      avgProcessingTimeMs: Math.round(avgExecutionTime),
      providerBreakdown,
      recentDecisionsCount: decisions.length,
    };
  }

  @Post('deposit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate deposit with smart routing and failover' })
  @ApiResponse({
    status: 200,
    description: 'Deposit initiated successfully',
    type: DepositResultDto,
  })
  async initiateDeposit(
    @Body() dto: InitiateDepositDto,
    @Req() req: Request,
  ): Promise<DepositResultDto> {
    const tenantId = this.getTenantId(req);
    return this.orchestrator.initiateDeposit({ ...dto, tenantId });
  }

  @Post('withdrawal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate withdrawal with smart routing and failover' })
  @ApiResponse({
    status: 200,
    description: 'Withdrawal initiated successfully',
    type: WithdrawalResultDto,
  })
  async initiateWithdrawal(
    @Body() dto: InitiateWithdrawalDto,
    @Req() req: Request,
  ): Promise<WithdrawalResultDto> {
    const tenantId = this.getTenantId(req);
    return this.orchestrator.initiateWithdrawal({ ...dto, tenantId });
  }

  @Get('deposit-methods')
  @ApiOperation({ summary: 'Get available deposit methods for player' })
  @ApiResponse({
    status: 200,
    description: 'Available deposit methods',
  })
  async getDepositMethods(
    @Req() req: Request,
    @Query('playerId') playerId: string,
    @Query('amount') amount?: number,
    @Query('currency') currency?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.orchestrator.getAvailableDepositMethods(
      playerId,
      tenantId,
      amount,
      currency,
    );
  }

  @Get('withdrawal-methods')
  @ApiOperation({ summary: 'Get available withdrawal methods for player' })
  @ApiResponse({
    status: 200,
    description: 'Available withdrawal methods',
  })
  async getWithdrawalMethods(
    @Query('playerId') playerId: string,
    @Query('amount') amount: number,
    @Query('currency') currency: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.orchestrator.getAvailableWithdrawalMethods(
      playerId,
      tenantId,
      amount,
      currency,
    );
  }

  @Post('select-provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview provider selection without executing transaction' })
  @ApiResponse({
    status: 200,
    description: 'Provider selection preview',
  })
  async selectProvider(@Body() dto: SelectProviderDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.orchestrator.selectProvider(
      dto.method,
      dto.amount,
      dto.currency,
      dto.country,
      tenantId,
    );
  }

  @Get('provider-health/:providerId')
  @ApiOperation({ summary: 'Get provider health status' })
  @ApiResponse({
    status: 200,
    description: 'Provider health status',
    type: ProviderHealthResponseDto,
  })
  async getProviderHealth(
    @Param('providerId') providerId: string,
  ): Promise<ProviderHealthResponseDto> {
    return this.orchestrator.getProviderHealth(providerId);
  }

  @Post('withdrawal/:withdrawalId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel pending withdrawal' })
  @ApiResponse({
    status: 200,
    description: 'Withdrawal cancelled',
  })
  async cancelWithdrawal(
    @Param('withdrawalId') withdrawalId: string,
    @Query('playerId') playerId: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.orchestrator.cancelWithdrawal(
      withdrawalId,
      playerId,
      tenantId,
    );
  }
}
