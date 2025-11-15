import { Controller, Get, Post, Body, Param, Patch, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { MessageService } from './message.service';
import { NotificationService } from './notification.service';

@ApiTags('communication')
@Controller('communication')
export class CommunicationController {
  constructor(
    private readonly messageService: MessageService,
    private readonly notificationService: NotificationService,
  ) {}

  @Post('messages')
  @ApiOperation({ summary: 'Send message' })
  sendMessage(@Body() data: any) {
    return this.messageService.send(data);
  }

  @Get('messages/:affiliateId')
  @ApiOperation({ summary: 'Get messages' })
  getMessages(
    @Param('affiliateId') affiliateId: string,
    @Query('unreadOnly') unreadOnly?: boolean,
  ) {
    return this.messageService.getMessages(affiliateId, unreadOnly);
  }

  @Patch('messages/:id/read')
  @ApiOperation({ summary: 'Mark message as read' })
  markMessageAsRead(@Param('id') id: string) {
    return this.messageService.markAsRead(id);
  }

  @Post('notifications')
  @ApiOperation({ summary: 'Send notification' })
  sendNotification(@Body() data: any) {
    return this.notificationService.send(data);
  }

  @Get('notifications/:affiliateId')
  @ApiOperation({ summary: 'Get notifications' })
  getNotifications(
    @Param('affiliateId') affiliateId: string,
    @Query('unreadOnly') unreadOnly?: boolean,
  ) {
    return this.notificationService.getNotifications(affiliateId, unreadOnly);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  markNotificationAsRead(@Param('id') id: string) {
    return this.notificationService.markAsRead(id);
  }

  @Patch('notifications/:affiliateId/read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllAsRead(@Param('affiliateId') affiliateId: string) {
    return this.notificationService.markAllAsRead(affiliateId);
  }
}
