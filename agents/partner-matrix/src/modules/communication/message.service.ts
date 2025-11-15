import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class MessageService {
  constructor(private prisma: PrismaService) {}

  async send(data: {
    senderId?: string;
    recipientId: string;
    subject: string;
    body: string;
  }) {
    return this.prisma.message.create({ data });
  }

  async getMessages(affiliateId: string, unreadOnly = false) {
    return this.prisma.message.findMany({
      where: {
        recipientId: affiliateId,
        ...(unreadOnly && { isRead: false }),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async markAsRead(messageId: string) {
    return this.prisma.message.update({
      where: { id: messageId },
      data: { isRead: true, readAt: new Date() },
    });
  }
}
