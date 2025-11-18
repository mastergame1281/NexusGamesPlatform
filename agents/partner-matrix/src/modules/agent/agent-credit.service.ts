import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface CreditAllocation {
  id: string;
  agentId: string;
  amount: number;
  currency: string;
  timestamp: Date;
}

export interface CreditDistribution {
  subAgentId: string;
  amount: number;
}

@Injectable()
export class AgentCreditService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async allocateCredit(
    agentId: string,
    amount: number,
    currency: string,
  ): Promise<CreditAllocation> {
    const agent = await this.prisma.affiliate.findUnique({
      where: { id: agentId },
      include: { agentCredit: true },
    });

    if (!agent || !['AGENT', 'MASTER_AGENT'].includes(agent.type)) {
      throw new BadRequestException('Invalid agent');
    }

    // Check credit limits
    const currentExposure = await this.calculateExposure(agentId);
    const creditLimit = parseFloat(agent.agentCredit?.creditLimit?.toString() || '0');

    if (currentExposure + amount > creditLimit) {
      throw new BadRequestException(
        `Credit limit exceeded. Current: ${currentExposure}, Requested: ${amount}, Limit: ${creditLimit}`,
      );
    }

    // Update credit
    const updated = await this.prisma.agentCredit.update({
      where: { agentId },
      data: {
        usedCredit: { increment: amount },
        availableCredit: { decrement: amount },
      },
    });

    const allocation: CreditAllocation = {
      id: updated.id,
      agentId,
      amount,
      currency,
      timestamp: new Date(),
    };

    await this.eventEmitter.emitAsync('agent.credit.allocated', allocation);

    return allocation;
  }

  async releaseCredit(agentId: string, amount: number) {
    return this.prisma.agentCredit.update({
      where: { agentId },
      data: {
        usedCredit: { decrement: amount },
        availableCredit: { increment: amount },
      },
    });
  }

  async updateCreditLimit(agentId: string, newLimit: number) {
    const current = await this.prisma.agentCredit.findUnique({
      where: { agentId },
    });

    if (!current) {
      throw new BadRequestException('Agent credit not found');
    }

    const usedCredit = parseFloat(current.usedCredit.toString());
    const difference = newLimit - parseFloat(current.creditLimit.toString());

    return this.prisma.agentCredit.update({
      where: { agentId },
      data: {
        creditLimit: newLimit,
        availableCredit: usedCredit + difference,
      },
    });
  }

  async cascadeCredits(
    masterAgentId: string,
    distributions: CreditDistribution[],
  ): Promise<void> {
    const masterCredit = await this.getAvailableCredit(masterAgentId);

    const totalRequested = distributions.reduce((sum, d) => sum + d.amount, 0);

    if (totalRequested > masterCredit) {
      throw new BadRequestException(
        `Insufficient credit. Available: ${masterCredit}, Requested: ${totalRequested}`,
      );
    }

    // Transfer credits in a transaction
    await this.prisma.$transaction(async (tx: any) => {
      // Deduct from master agent
      await tx.agentCredit.update({
        where: { agentId: masterAgentId },
        data: {
          usedCredit: { increment: totalRequested },
          availableCredit: { decrement: totalRequested },
        },
      });

      // Allocate to sub-agents
      for (const dist of distributions) {
        await tx.agentCredit.update({
          where: { agentId: dist.subAgentId },
          data: {
            creditLimit: { increment: dist.amount },
            availableCredit: { increment: dist.amount },
          },
        });
      }
    });

    await this.eventEmitter.emitAsync('agent.credit.cascaded', {
      masterAgentId,
      distributions,
      totalAmount: totalRequested,
    });
  }

  async transferCredit(
    fromAgentId: string,
    toAgentId: string,
    amount: number,
  ) {
    const available = await this.getAvailableCredit(fromAgentId);

    if (amount > available) {
      throw new BadRequestException('Insufficient credit for transfer');
    }

    await this.prisma.$transaction(async (tx: any) => {
      // Deduct from source
      await tx.agentCredit.update({
        where: { agentId: fromAgentId },
        data: {
          usedCredit: { increment: amount },
          availableCredit: { decrement: amount },
        },
      });

      // Add to destination
      await tx.agentCredit.update({
        where: { agentId: toAgentId },
        data: {
          creditLimit: { increment: amount },
          availableCredit: { increment: amount },
        },
      });
    });

    await this.eventEmitter.emitAsync('agent.credit.transferred', {
      fromAgentId,
      toAgentId,
      amount,
    });
  }

  async getAvailableCredit(agentId: string): Promise<number> {
    const credit = await this.prisma.agentCredit.findUnique({
      where: { agentId },
    });

    return parseFloat(credit?.availableCredit?.toString() || '0');
  }

  async calculateExposure(agentId: string): Promise<number> {
    const credit = await this.prisma.agentCredit.findUnique({
      where: { agentId },
    });

    return parseFloat(credit?.usedCredit?.toString() || '0');
  }

  async getCreditSummary(agentId: string) {
    const credit = await this.prisma.agentCredit.findUnique({
      where: { agentId },
    });

    if (!credit) {
      throw new BadRequestException('Agent credit not found');
    }

    const utilizationRate =
      (parseFloat(credit.usedCredit.toString()) /
        parseFloat(credit.creditLimit.toString())) *
      100;

    return {
      creditLimit: parseFloat(credit.creditLimit.toString()),
      usedCredit: parseFloat(credit.usedCredit.toString()),
      availableCredit: parseFloat(credit.availableCredit.toString()),
      utilizationRate,
      currency: credit.currency,
      lastSettlement: credit.lastSettlement,
    };
  }

  async settlementReset(agentId: string) {
    // Reset used credit after settlement
    const credit = await this.prisma.agentCredit.findUnique({
      where: { agentId },
    });

    if (!credit) {
      throw new BadRequestException('Agent credit not found');
    }

    return this.prisma.agentCredit.update({
      where: { agentId },
      data: {
        usedCredit: 0,
        availableCredit: credit.creditLimit,
        lastSettlement: new Date(),
      },
    });
  }
}
