import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MessageService {
  constructor(private prisma: PrismaService) {}

  async send(tenantId: string, data: {
    senderId?: string;
    recipientId: string;
    subject: string;
    body: string;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.message.create({
      data: {
        tenantId,
        ...data,
      }
    });
  }

  async getMessages(tenantId: string, affiliateId: string, unreadOnly = false) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.message.findMany({
      where: {
        tenantId,
        recipientId: affiliateId,
        ...(unreadOnly && { isRead: false }),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markAsRead(tenantId: string, messageId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify message belongs to tenant
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, tenantId },
    });

    if (!message) {
      throw new BadRequestException('Message not found');
    }

    return this.prisma.message.update({
      where: { id: messageId },
      data: { isRead: true, readAt: new Date() },
    });
  }
}
