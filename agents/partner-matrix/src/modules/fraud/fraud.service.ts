import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FraudService {
  constructor(private prisma: PrismaService) {}

  async logFraud(data: {
    type: string;
    severity: string;
    affiliateId?: string;
    playerId?: string;
    ipAddress: string;
    description: string;
    data: any;
    actionTaken?: string;
  }) {
    return this.prisma.fraudLog.create({ data });
  }

  async getFraudLogs(filters?: {
    affiliateId?: string;
    type?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    return this.prisma.fraudLog.findMany({
      where: {
        affiliateId: filters?.affiliateId,
        type: filters?.type,
        createdAt: {
          gte: filters?.startDate,
          lte: filters?.endDate,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
