import { Controller, Get, Patch, Delete, Param, BadRequestException, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { NotificationService } from './notification.service';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

@ApiTags('notifications')
@Controller('notifications')
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
export class NotificationController {
  constructor(private notificationService: NotificationService) {}

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get all notifications for a player' })
  @ApiResponse({ status: 200, description: 'Notifications retrieved' })
  async getPlayerNotifications(@Param('playerId') playerId: string) {
    if (!playerId) {
      throw new BadRequestException('Player ID is required');
    }
    const notifications = await this.notificationService.getPlayerNotifications(playerId);
    return {
      success: true,
      data: {
        notifications,
        unreadCount: notifications.filter(n => !n.isRead).length,
      },
    };
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  @ApiResponse({ status: 200, description: 'Notification marked as read' })
  async markAsRead(@Param('id') id: string) {
    if (!id) {
      throw new BadRequestException('Notification ID is required');
    }
    await this.notificationService.markAsRead(id);
    return { success: true };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete notification' })
  @ApiResponse({ status: 200, description: 'Notification deleted' })
  async deleteNotification(@Param('id') id: string) {
    if (!id) {
      throw new BadRequestException('Notification ID is required');
    }
    await this.notificationService.deleteNotification(id);
    return { success: true };
  }
}
