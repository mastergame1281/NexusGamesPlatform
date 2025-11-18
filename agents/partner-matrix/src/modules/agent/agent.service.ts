import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class AgentService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async createAgent(data: {
    companyName: string;
    contactEmail: string;
    parentId?: string;
    creditLimit: number;
    currency: string;
  }) {
    // Create affiliate with AGENT type
    const affiliate = await this.prisma.affiliate.create({
      data: {
        code: await this.generateAgentCode(),
        companyName: data.companyName,
        contactEmail: data.contactEmail,
        type: data.parentId ? 'AGENT' : 'MASTER_AGENT',
        parentId: data.parentId,
        status: 'PENDING',
        kycStatus: 'NOT_STARTED',
        tierLevel: data.parentId ? await this.calculateTierLevel(data.parentId) : 1,
      },
    });

    // Create agent credit
    const credit = await this.prisma.agentCredit.create({
      data: {
        agentId: affiliate.id,
        creditLimit: data.creditLimit,
        usedCredit: 0,
        availableCredit: data.creditLimit,
        currency: data.currency,
      },
    });

    await this.eventEmitter.emitAsync('agent.created', { affiliate, credit });

    return { ...affiliate, credit };
  }

  async getAgents(filters?: { status?: string; parentId?: string }) {
    return this.prisma.affiliate.findMany({
      where: {
        type: { in: ['AGENT', 'MASTER_AGENT'] },
        status: filters?.status as any,
        parentId: filters?.parentId,
      },
      include: {
        agentCredit: true,
        parent: {
          select: {
            id: true,
            code: true,
            companyName: true,
          },
        },
        _count: {
          select: {
            children: true,
            attributions: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getAgent(id: string) {
    const agent = await this.prisma.affiliate.findUnique({
      where: { id },
      include: {
        agentCredit: true,
        parent: true,
        children: {
          include: {
            agentCredit: true,
          },
        },
        attributions: {
          take: 10,
          orderBy: { registrationDate: 'desc' },
        },
      },
    });

    if (!agent || !['AGENT', 'MASTER_AGENT'].includes(agent.type)) {
      throw new NotFoundException('Agent not found');
    }

    return agent;
  }

  async getAgentHierarchy(agentId: string) {
    const agent = await this.getAgent(agentId);

    // Get downline
    const downline = await this.getDownline(agentId);

    // Get upline
    const upline = await this.getUpline(agentId);

    return {
      agent,
      upline,
      downline,
      totalDownline: this.countDownline(downline),
    };
  }

  private async getDownline(agentId: string, depth: number = 5): Promise<any[]> {
    if (depth === 0) return [];

    const children = await this.prisma.affiliate.findMany({
      where: { parentId: agentId },
      include: {
        agentCredit: true,
        _count: {
          select: {
            children: true,
            attributions: true,
          },
        },
      },
    });

    const result = [];
    for (const child of children) {
      const subChildren = await this.getDownline(child.id, depth - 1);
      result.push({
        ...child,
        children: subChildren,
      });
    }

    return result;
  }

  private async getUpline(agentId: string): Promise<any[]> {
    const upline = [];
    let currentId: string | null = agentId;

    while (currentId) {
      const agent: any = await this.prisma.affiliate.findUnique({
        where: { id: currentId },
        include: {
          parent: true,
          agentCredit: true,
        },
      });

      if (!agent?.parent) break;

      upline.push({
        id: agent.parent.id,
        code: agent.parent.code,
        companyName: agent.parent.companyName,
        type: agent.parent.type,
        tierLevel: agent.parent.tierLevel,
      });

      currentId = agent.parent.id;
    }

    return upline;
  }

  private countDownline(downline: any[]): number {
    let count = downline.length;
    for (const node of downline) {
      if (node.children && node.children.length > 0) {
        count += this.countDownline(node.children);
      }
    }
    return count;
  }

  private async calculateTierLevel(parentId: string): Promise<number> {
    const parent = await this.prisma.affiliate.findUnique({
      where: { id: parentId },
    });
    return (parent?.tierLevel || 0) + 1;
  }

  private async generateAgentCode(): Promise<string> {
    let code: string;
    let exists = true;

    while (exists) {
      code = `AGT${Math.random().toString(36).substr(2, 8).toUpperCase()}`;
      const existing = await this.prisma.affiliate.findUnique({
        where: { code },
      });
      exists = !!existing;
    }

    return code!;
  }

  async getAgentPerformance(agentId: string, period: string) {
    // Get all players attributed to this agent
    const playerCount = await this.prisma.playerAttribution.count({
      where: { affiliateId: agentId },
    });

    // Get commissions for period
    const commissions = await this.prisma.commission.findMany({
      where: {
        affiliateId: agentId,
        period,
      },
    });

    const totalCommission = commissions.reduce(
      (sum: number, c: any) => sum + parseFloat(c.commissionAmount.toString()),
      0,
    );

    // Get downline performance
    const downline = await this.getDownline(agentId, 10);
    const downlineIds = this.extractDownlineIds(downline);

    const downlineCommissions = await this.prisma.commission.findMany({
      where: {
        affiliateId: { in: downlineIds },
        period,
      },
    });

    const totalDownlineCommission = downlineCommissions.reduce(
      (sum: number, c: any) => sum + parseFloat(c.commissionAmount.toString()),
      0,
    );

    return {
      playerCount,
      directCommission: totalCommission,
      downlineCommission: totalDownlineCommission,
      totalCommission: totalCommission + totalDownlineCommission,
      downlineAgents: downlineIds.length,
    };
  }

  private extractDownlineIds(downline: any[]): string[] {
    const ids: string[] = [];
    for (const node of downline) {
      ids.push(node.id);
      if (node.children && node.children.length > 0) {
        ids.push(...this.extractDownlineIds(node.children));
      }
    }
    return ids;
  }
}
