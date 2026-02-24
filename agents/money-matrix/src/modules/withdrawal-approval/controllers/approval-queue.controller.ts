import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { Request } from 'express';
import { ApprovalQueueService } from '../services/approval-queue.service';
import {
  ApproveWithdrawalDto,
  RejectWithdrawalDto,
  EscalateWithdrawalDto,
  AssignWithdrawalDto,
  AddCommentDto,
  ApprovalQueueFilterDto,
  WithdrawalApprovalResponseDto,
  ApprovalQueueStatsDto,
  PaginatedApprovalsDto,
} from '../dto/withdrawal-approval.dto';
import { ApprovalStatus, ApprovalTier } from '../entities/withdrawal-approval.entity';

@ApiTags('Withdrawal Approval Queue')
@Controller('approval-queue')
@ApiBearerAuth()
export class ApprovalQueueController {
  constructor(private readonly queueService: ApprovalQueueService) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  @Get()
  @ApiOperation({ summary: 'Get withdrawal approval queue' })
  @ApiResponse({ status: 200, description: 'Queue retrieved', type: PaginatedApprovalsDto })
  async getQueue(
    @Query() filters: ApprovalQueueFilterDto,
    @Req() req: Request,
  ): Promise<PaginatedApprovalsDto> {
    const tenantId = this.getTenantId(req);
    const { page = 1, limit = 20, ...filterParams } = filters;
    const pageNum = Math.max(1, Number(page));
    return this.queueService.getQueue(
      { ...filterParams, tenantId },
      pageNum - 1,
      limit,
    );
  }

  // Static routes MUST come before :id parameterized routes

  @Get('stats')
  @ApiOperation({ summary: 'Get queue statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved', type: ApprovalQueueStatsDto })
  async getStats(
    @Req() req: Request,
  ): Promise<ApprovalQueueStatsDto> {
    const tenantId = this.getTenantId(req);
    return this.queueService.getQueueStats(tenantId);
  }

  @Get('pending')
  @ApiOperation({ summary: 'Get pending approvals for review' })
  @ApiResponse({ status: 200, description: 'Pending approvals retrieved', type: PaginatedApprovalsDto })
  async getPendingApprovals(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Req() req: Request,
  ): Promise<PaginatedApprovalsDto> {
    const tenantId = this.getTenantId(req);
    const pageNum = Math.max(1, Number(page));
    return this.queueService.getQueue(
      {
        status: [
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ],
        tenantId,
      },
      pageNum - 1,
      limit,
    );
  }

  @Get('overdue')
  @ApiOperation({ summary: 'Get overdue SLA approvals' })
  @ApiResponse({ status: 200, description: 'Overdue approvals retrieved', type: PaginatedApprovalsDto })
  async getOverdueApprovals(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Req() req: Request,
  ): Promise<PaginatedApprovalsDto> {
    const tenantId = this.getTenantId(req);
    const pageNum = Math.max(1, Number(page));
    return this.queueService.getQueue(
      {
        overdueSla: true,
        tenantId,
      },
      pageNum - 1,
      limit,
    );
  }

  @Get('my-assignments')
  @ApiOperation({ summary: 'Get approvals assigned to current user' })
  @ApiResponse({ status: 200, description: 'Assigned approvals retrieved', type: PaginatedApprovalsDto })
  async getMyAssignments(
    @Query('assignedTo') assignedTo: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Req() req: Request,
  ): Promise<PaginatedApprovalsDto> {
    const tenantId = this.getTenantId(req);
    const pageNum = Math.max(1, Number(page));
    return this.queueService.getQueue(
      {
        assignedTo,
        tenantId,
        status: [
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ],
      },
      pageNum - 1,
      limit,
    );
  }

  @Get('user/:userId')
  @ApiOperation({ summary: 'Get approvals for a specific user/player' })
  @ApiParam({ name: 'userId', description: 'User/Player ID' })
  @ApiResponse({ status: 200, description: 'User approvals retrieved', type: [WithdrawalApprovalResponseDto] })
  async getUserApprovals(
    @Param('userId') userId: string,
    @Query('status') status: ApprovalStatus[] | undefined,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto[]> {
    const tenantId = this.getTenantId(req);
    return this.queueService.getApprovalsByUser(userId, tenantId, status);
  }

  @Get(':id/sla')
  @ApiOperation({ summary: 'Get SLA details for a withdrawal approval' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'SLA details retrieved' })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async getApprovalSla(
    @Param('id') id: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const approval = await this.queueService.getApprovalById(id, tenantId);
    const now = new Date();
    const slaDeadline = approval.slaDeadline ? new Date(approval.slaDeadline) : null;
    const timeRemainingMs = slaDeadline ? slaDeadline.getTime() - now.getTime() : null;
    const isOverdue = slaDeadline ? now > slaDeadline : false;

    let escalationLevel = 0;
    if (approval.status === ApprovalStatus.ESCALATED) escalationLevel = 2;
    else if (approval.status === ApprovalStatus.AWAITING_SENIOR_APPROVAL) escalationLevel = 1;
    if (isOverdue && escalationLevel < 2) escalationLevel = Math.max(escalationLevel, 1);

    return {
      approvalId: approval.id,
      slaDeadline: slaDeadline?.toISOString() || null,
      timeRemaining: timeRemainingMs !== null ? Math.max(0, Math.floor(timeRemainingMs / 1000)) : null,
      timeRemainingFormatted: timeRemainingMs !== null
        ? (timeRemainingMs > 0
          ? `${Math.floor(timeRemainingMs / 3600000)}h ${Math.floor((timeRemainingMs % 3600000) / 60000)}m`
          : 'Overdue')
        : 'No SLA set',
      isOverdue,
      escalationLevel,
      status: approval.status,
      escalatedAt: approval.escalatedAt || null,
      escalatedTo: approval.escalatedTo || null,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get approval by ID' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Approval retrieved', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async getApprovalById(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    return this.queueService.getApprovalById(id, tenantId);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a withdrawal' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Withdrawal approved', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async approveWithdrawal(
    @Param('id') id: string,
    @Body() dto: ApproveWithdrawalDto,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    await this.queueService.getApprovalById(id, tenantId);
    return this.queueService.approveWithdrawal({
      approvalId: id,
      ...dto,
    });
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a withdrawal' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Withdrawal rejected', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async rejectWithdrawal(
    @Param('id') id: string,
    @Body() dto: RejectWithdrawalDto,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    await this.queueService.getApprovalById(id, tenantId);
    return this.queueService.rejectWithdrawal({
      approvalId: id,
      ...dto,
    });
  }

  @Post(':id/escalate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Escalate a withdrawal' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Withdrawal escalated', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status transition' })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async escalateWithdrawal(
    @Param('id') id: string,
    @Body() dto: EscalateWithdrawalDto,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    await this.queueService.getApprovalById(id, tenantId);
    return this.queueService.escalateWithdrawal({
      approvalId: id,
      ...dto,
    });
  }

  @Post(':id/assign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign withdrawal to a reviewer' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Withdrawal assigned', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status' })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async assignWithdrawal(
    @Param('id') id: string,
    @Body() dto: AssignWithdrawalDto,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    await this.queueService.getApprovalById(id, tenantId);
    return this.queueService.assignWithdrawal({
      approvalId: id,
      ...dto,
    });
  }

  @Post(':id/comment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add comment to approval' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Comment added', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async addComment(
    @Param('id') id: string,
    @Body() dto: AddCommentDto,
    @Query('userId') userId: string,
    @Query('userName') userName: string,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    await this.queueService.getApprovalById(id, tenantId);
    return this.queueService.addComment(
      id,
      userId,
      userName,
      dto.comment,
      dto.isInternal ?? true,
    );
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a pending approval' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Approval cancelled', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status' })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async cancelApproval(
    @Param('id') id: string,
    @Query('cancelledBy') cancelledBy: string,
    @Body('reason') reason: string,
    @Req() req: Request,
  ): Promise<WithdrawalApprovalResponseDto> {
    const tenantId = this.getTenantId(req);
    await this.queueService.getApprovalById(id, tenantId);
    return this.queueService.cancelApproval(id, cancelledBy, reason);
  }

  @Post('check-sla')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check and escalate overdue approvals' })
  @ApiResponse({ status: 200, description: 'SLA check completed' })
  async checkSla(): Promise<{ escalatedCount: number }> {
    const escalatedCount = await this.queueService.checkAndEscalateOverdue();
    return { escalatedCount };
  }
}
