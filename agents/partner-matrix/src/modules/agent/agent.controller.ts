import { Controller, Get, Post, Body, Param, Query, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AgentService } from './agent.service';
import { AgentCreditService } from './agent-credit.service';

@ApiTags('agents')
@Controller('agents')
export class AgentController {
  constructor(
    private readonly agentService: AgentService,
    private readonly creditService: AgentCreditService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create new agent' })
  create(@Body() data: any) {
    return this.agentService.createAgent(data);
  }

  @Get()
  @ApiOperation({ summary: 'Get all agents' })
  findAll(@Query('status') status?: string, @Query('parentId') parentId?: string) {
    return this.agentService.getAgents({ status, parentId });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get agent by ID' })
  findOne(@Param('id') id: string) {
    return this.agentService.getAgent(id);
  }

  @Get(':id/hierarchy')
  @ApiOperation({ summary: 'Get agent hierarchy' })
  getHierarchy(@Param('id') id: string) {
    return this.agentService.getAgentHierarchy(id);
  }

  @Get(':id/performance/:period')
  @ApiOperation({ summary: 'Get agent performance' })
  getPerformance(@Param('id') id: string, @Param('period') period: string) {
    return this.agentService.getAgentPerformance(id, period);
  }

  // Credit management endpoints
  @Post(':id/credit/allocate')
  @ApiOperation({ summary: 'Allocate credit to agent' })
  allocateCredit(
    @Param('id') id: string,
    @Body('amount') amount: number,
    @Body('currency') currency: string,
  ) {
    return this.creditService.allocateCredit(id, amount, currency);
  }

  @Post(':id/credit/release')
  @ApiOperation({ summary: 'Release credit from agent' })
  releaseCredit(@Param('id') id: string, @Body('amount') amount: number) {
    return this.creditService.releaseCredit(id, amount);
  }

  @Patch(':id/credit/limit')
  @ApiOperation({ summary: 'Update credit limit' })
  updateCreditLimit(@Param('id') id: string, @Body('limit') limit: number) {
    return this.creditService.updateCreditLimit(id, limit);
  }

  @Post(':id/credit/cascade')
  @ApiOperation({ summary: 'Cascade credits to sub-agents' })
  cascadeCredits(@Param('id') id: string, @Body('distributions') distributions: any[]) {
    return this.creditService.cascadeCredits(id, distributions);
  }

  @Post('credit/transfer')
  @ApiOperation({ summary: 'Transfer credit between agents' })
  transferCredit(
    @Body('fromAgentId') fromAgentId: string,
    @Body('toAgentId') toAgentId: string,
    @Body('amount') amount: number,
  ) {
    return this.creditService.transferCredit(fromAgentId, toAgentId, amount);
  }

  @Get(':id/credit/summary')
  @ApiOperation({ summary: 'Get credit summary' })
  getCreditSummary(@Param('id') id: string) {
    return this.creditService.getCreditSummary(id);
  }

  @Post(':id/credit/settlement')
  @ApiOperation({ summary: 'Reset credit after settlement' })
  settlementReset(@Param('id') id: string) {
    return this.creditService.settlementReset(id);
  }
}
