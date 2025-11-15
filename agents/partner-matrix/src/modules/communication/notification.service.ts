import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationService {
  constructor(private prisma: PrismaService) {}

  async send(data: {
    affiliateId: string;
    type: string;
    title: string;
    message: string;
    data?: any;
  }) {
    return this.prisma.notification.create({ data });
  }

  async getNotifications(affiliateId: string, unreadOnly = false) {
    return this.prisma.notification.findMany({
      where: {
        affiliateId,
        ...(unreadOnly && { isRead: false }),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(notificationId: string) {
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllAsRead(affiliateId: string) {
    return this.prisma.notification.updateMany({
      where: { affiliateId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  }
}
