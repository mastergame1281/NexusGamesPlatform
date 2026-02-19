import { Controller, Get, Patch, Delete, Param, BadRequestException, Req, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { NotificationService } from './notification.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
export class NotificationController {
  constructor(private notificationService: NotificationService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }
    return tenantId;
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get all notifications for a player' })
  @ApiResponse({ status: 200, description: 'Notifications retrieved' })
  async getPlayerNotifications(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    if (!playerId) {
      throw new BadRequestException('Player ID is required');
    }
    const tenantId = this.getTenantId(req);
    const notifications = await this.notificationService.getPlayerNotifications(playerId, tenantId);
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
  async markAsRead(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    if (!id) {
      throw new BadRequestException('Notification ID is required');
    }
    const tenantId = this.getTenantId(req);
    await this.notificationService.markAsRead(id, tenantId);
    return { success: true };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete notification' })
  @ApiResponse({ status: 200, description: 'Notification deleted' })
  async deleteNotification(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    if (!id) {
      throw new BadRequestException('Notification ID is required');
    }
    const tenantId = this.getTenantId(req);
    await this.notificationService.deleteNotification(id, tenantId);
    return { success: true };
  }
}
