import { Controller, Get, Post, Body, Param, Query, Patch, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AgentService } from './agent.service';
import { AgentCreditService } from './agent-credit.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('agents')
@Controller('agents')
@UseGuards(JwtAuthGuard)
export class AgentController {
  constructor(
    private readonly agentService: AgentService,
    private readonly creditService: AgentCreditService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Post()
  @ApiOperation({ summary: 'Create new agent' })
  create(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.agentService.createAgent(tenantId, data);
  }

  @Get()
  @ApiOperation({ summary: 'Get all agents' })
  findAll(@Req() req: AuthenticatedRequest, @Query('status') status?: string, @Query('parentId') parentId?: string) {
    const tenantId = this.getTenantId(req);
    return this.agentService.getAgents(tenantId, { status, parentId });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get agent by ID' })
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.agentService.getAgent(tenantId, id);
  }

  @Get(':id/hierarchy')
  @ApiOperation({ summary: 'Get agent hierarchy' })
  getHierarchy(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.agentService.getAgentHierarchy(tenantId, id);
  }

  @Get(':id/performance/:period')
  @ApiOperation({ summary: 'Get agent performance' })
  getPerformance(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Param('period') period: string) {
    const tenantId = this.getTenantId(req);
    return this.agentService.getAgentPerformance(tenantId, id, period);
  }

  // Credit management endpoints
  @Post(':id/credit/allocate')
  @ApiOperation({ summary: 'Allocate credit to agent' })
  allocateCredit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body('amount') amount: number,
    @Body('currency') currency: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.creditService.allocateCredit(tenantId, id, amount, currency);
  }

  @Post(':id/credit/release')
  @ApiOperation({ summary: 'Release credit from agent' })
  releaseCredit(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body('amount') amount: number) {
    const tenantId = this.getTenantId(req);
    return this.creditService.releaseCredit(tenantId, id, amount);
  }

  @Patch(':id/credit/limit')
  @ApiOperation({ summary: 'Update credit limit' })
  updateCreditLimit(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body('limit') limit: number) {
    const tenantId = this.getTenantId(req);
    return this.creditService.updateCreditLimit(tenantId, id, limit);
  }

  @Post(':id/credit/cascade')
  @ApiOperation({ summary: 'Cascade credits to sub-agents' })
  cascadeCredits(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body('distributions') distributions: any[]) {
    const tenantId = this.getTenantId(req);
    return this.creditService.cascadeCredits(tenantId, id, distributions);
  }

  @Post('credit/transfer')
  @ApiOperation({ summary: 'Transfer credit between agents' })
  transferCredit(
    @Req() req: AuthenticatedRequest,
    @Body('fromAgentId') fromAgentId: string,
    @Body('toAgentId') toAgentId: string,
    @Body('amount') amount: number,
  ) {
    const tenantId = this.getTenantId(req);
    return this.creditService.transferCredit(tenantId, fromAgentId, toAgentId, amount);
  }

  @Get(':id/credit/summary')
  @ApiOperation({ summary: 'Get credit summary' })
  getCreditSummary(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.creditService.getCreditSummary(tenantId, id);
  }

  @Post(':id/credit/settlement')
  @ApiOperation({ summary: 'Reset credit after settlement' })
  settlementReset(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.creditService.settlementReset(tenantId, id);
  }
}
