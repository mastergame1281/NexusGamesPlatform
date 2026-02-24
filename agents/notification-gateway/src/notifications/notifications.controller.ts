import {
  Controller,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  ForbiddenException,
  NotFoundException,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationsService } from './notifications.service';
import { KnockService } from '../knock/knock.service';

@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly knockService: KnockService,
    private readonly configService: ConfigService,
  ) {}

  @Get('player/:playerId')
  async getPlayerNotifications(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Query('limit') limit = 50,
    @Query('offset') offset = 0,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    const [notifications, unreadCount] = await Promise.all([
      this.notificationsService.getByPlayerId(playerId, limit, offset),
      this.notificationsService.getUnreadCount(playerId),
    ]);

    return {
      notifications,
      unreadCount,
    };
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  async markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    const updated = await this.notificationsService.markAsRead(id, user.sub);
    if (!updated) {
      throw new NotFoundException('Notification not found');
    }

    return { success: true };
  }

  @Patch('player/:playerId/read-all')
  @HttpCode(HttpStatus.OK)
  async markAllAsRead(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    const count = await this.notificationsService.markAllAsRead(playerId);
    return { markedAsRead: count };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteNotification(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    const deleted = await this.notificationsService.delete(id, user.sub);
    if (!deleted) {
      throw new NotFoundException('Notification not found');
    }

    return { deleted: true };
  }

  @Get('knock/token')
  async getKnockToken(
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    const token = await this.knockService.generateUserToken(user.sub);
    if (!token) {
      throw new NotFoundException('Knock service not available');
    }

    const feedId = this.configService.get<string>('knock.feedId') || 'in-app-feed';

    return {
      token,
      feedId,
      expiresIn: 3600,
    };
  }

  @Get('player/:playerId/preferences')
  async getPreferences(
    @Param('playerId', ParseUUIDPipe) playerId: string,
    @Headers('authorization') authHeader: string,
  ) {
    const user = await this.validateAndGetUser(authHeader);

    if (user.sub !== playerId) {
      throw new ForbiddenException('Access denied');
    }

    const preferences =
      await this.notificationsService.getPreferences(playerId);
    return { preferences };
  }

  private async validateAndGetUser(authHeader: string) {
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Valid token required');
    }

    const token = authHeader.slice(7);
    try {
      return await this.notificationsService.validateToken(token);
    } catch {
      throw new UnauthorizedException('Invalid token');
    }
  }
}
