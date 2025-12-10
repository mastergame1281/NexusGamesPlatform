import { Controller, Get, Post, Body, Param, Patch, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MessageService } from './message.service';
import { NotificationService } from './notification.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('communication')
@Controller('communication')
@UseGuards(JwtAuthGuard)
export class CommunicationController {
  constructor(
    private readonly messageService: MessageService,
    private readonly notificationService: NotificationService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Post('messages')
  @ApiOperation({ summary: 'Send message' })
  sendMessage(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.messageService.send(tenantId, data);
  }

  @Get('messages/:affiliateId')
  @ApiOperation({ summary: 'Get messages' })
  getMessages(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('unreadOnly') unreadOnly?: boolean,
  ) {
    const tenantId = this.getTenantId(req);
    return this.messageService.getMessages(tenantId, affiliateId, unreadOnly);
  }

  @Patch('messages/:id/read')
  @ApiOperation({ summary: 'Mark message as read' })
  markMessageAsRead(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.messageService.markAsRead(tenantId, id);
  }

  @Post('notifications')
  @ApiOperation({ summary: 'Send notification' })
  sendNotification(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.notificationService.send(tenantId, data);
  }

  @Get('notifications/:affiliateId')
  @ApiOperation({ summary: 'Get notifications' })
  getNotifications(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('unreadOnly') unreadOnly?: boolean,
  ) {
    const tenantId = this.getTenantId(req);
    return this.notificationService.getNotifications(tenantId, affiliateId, unreadOnly);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  markNotificationAsRead(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.notificationService.markAsRead(tenantId, id);
  }

  @Patch('notifications/:affiliateId/read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllAsRead(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.notificationService.markAllAsRead(tenantId, affiliateId);
  }
}
