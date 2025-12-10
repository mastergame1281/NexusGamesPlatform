import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class NotificationService {
  constructor(private prisma: PrismaService) {}

  async send(tenantId: string, data: {
    affiliateId: string;
    type: string;
    title: string;
    message: string;
    data?: any;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.notification.create({
      data: {
        tenantId,
        ...data,
      }
    });
  }

  async getNotifications(tenantId: string, affiliateId: string, unreadOnly = false) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.notification.findMany({
      where: {
        tenantId,
        affiliateId,
        ...(unreadOnly && { isRead: false }),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markAsRead(tenantId: string, notificationId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify notification belongs to tenant
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, tenantId },
    });

    if (!notification) {
      throw new BadRequestException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: new Date() },
    });
  }

  async markAllAsRead(tenantId: string, affiliateId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.notification.updateMany({
      where: { tenantId, affiliateId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  }
}
