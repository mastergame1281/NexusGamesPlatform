import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';

import {
  Notification,
  NotificationType,
  NotificationCategory,
} from './entities/notification.entity';
import { NotificationPreference } from './entities/notification-preference.entity';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { JwtPayload } from '../common/guards/ws-jwt.guard';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    @InjectRepository(NotificationPreference)
    private readonly preferenceRepo: Repository<NotificationPreference>,
    private readonly configService: ConfigService,
  ) {}

  async validateToken(token: string): Promise<JwtPayload> {
    const secret = this.configService.get<string>('jwt.secret');
    return jwt.verify(token, secret!) as JwtPayload;
  }

  async create(dto: CreateNotificationDto): Promise<Notification> {
    const notification = this.notificationRepo.create({
      id: uuidv4(),
      playerId: dto.playerId,
      type: dto.type,
      category: dto.category || this.getCategoryForType(dto.type),
      title: dto.title,
      message: dto.message,
      data: dto.data || {},
      isRead: false,
    });

    const saved = await this.notificationRepo.save(notification);
    this.logger.debug(
      `Created notification ${saved.id} for player ${dto.playerId}`,
    );
    return saved;
  }

  async getByPlayerId(
    playerId: string,
    limit = 50,
    offset = 0,
  ): Promise<Notification[]> {
    return this.notificationRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
  }

  async getUnreadCount(playerId: string): Promise<number> {
    return this.notificationRepo.count({
      where: { playerId, isRead: false },
    });
  }

  async markAsRead(id: string, playerId: string): Promise<boolean> {
    const result = await this.notificationRepo.update(
      { id, playerId },
      { isRead: true, readAt: new Date() },
    );
    return (result.affected ?? 0) > 0;
  }

  async markAllAsRead(playerId: string): Promise<number> {
    const result = await this.notificationRepo.update(
      { playerId, isRead: false },
      { isRead: true, readAt: new Date() },
    );
    return result.affected ?? 0;
  }

  async delete(id: string, playerId: string): Promise<boolean> {
    const result = await this.notificationRepo.delete({ id, playerId });
    return (result.affected ?? 0) > 0;
  }

  async getPreferences(playerId: string): Promise<NotificationPreference[]> {
    return this.preferenceRepo.find({ where: { playerId } });
  }

  async updatePreference(
    playerId: string,
    category: NotificationCategory,
    channel: 'push' | 'email' | 'sms',
    enabled: boolean,
  ): Promise<NotificationPreference> {
    let preference = await this.preferenceRepo.findOne({
      where: { playerId, category, channel },
    });

    if (preference) {
      preference.enabled = enabled;
    } else {
      preference = this.preferenceRepo.create({
        playerId,
        category,
        channel,
        enabled,
      });
    }

    return this.preferenceRepo.save(preference);
  }

  async isPreferenceEnabled(
    playerId: string,
    category: NotificationCategory,
    channel: 'push' | 'email' | 'sms' = 'push',
  ): Promise<boolean> {
    const preference = await this.preferenceRepo.findOne({
      where: { playerId, category, channel },
    });

    // Default to enabled if no preference exists
    // Except for marketing - default to disabled (GDPR)
    if (!preference) {
      return category !== NotificationCategory.MARKETING;
    }

    return preference.enabled;
  }

  async deferNotification(
    id: string,
    playerId: string,
    deferUntil: Date,
  ): Promise<boolean> {
    const result = await this.notificationRepo.update(
      { id, playerId },
      { isDeferred: true, deferredUntil: deferUntil },
    );
    return (result.affected ?? 0) > 0;
  }

  async getDeferredNotifications(playerId: string): Promise<Notification[]> {
    return this.notificationRepo
      .createQueryBuilder('n')
      .where('n.playerId = :playerId', { playerId })
      .andWhere('n.isDeferred = true')
      .andWhere('n.deferredUntil <= :now', { now: new Date() })
      .getMany();
  }

  private getCategoryForType(type: NotificationType): NotificationCategory {
    const rgTypes = [
      NotificationType.SESSION_REMINDER,
      NotificationType.DEPOSIT_LIMIT_WARNING,
      NotificationType.LOSS_LIMIT_WARNING,
      NotificationType.SELF_EXCLUSION_NOTICE,
      NotificationType.REALITY_CHECK,
    ];

    const systemTypes = [NotificationType.SYSTEM_ANNOUNCEMENT];

    if (rgTypes.includes(type)) {
      return NotificationCategory.RESPONSIBLE_GAMING;
    }

    if (systemTypes.includes(type)) {
      return NotificationCategory.SYSTEM;
    }

    return NotificationCategory.TRANSACTIONAL;
  }
}
