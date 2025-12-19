import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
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

  @Get()
  @ApiOperation({ summary: 'Get withdrawal approval queue' })
  @ApiResponse({ status: 200, description: 'Queue retrieved', type: PaginatedApprovalsDto })
  async getQueue(
    @Query() filters: ApprovalQueueFilterDto,
  ): Promise<PaginatedApprovalsDto> {
    const { page = 1, limit = 20, ...filterParams } = filters;
    return this.queueService.getQueue(filterParams, page, limit);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get queue statistics' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved', type: ApprovalQueueStatsDto })
  @ApiQuery({ name: 'tenantId', required: false })
  async getStats(
    @Query('tenantId') tenantId?: string,
  ): Promise<ApprovalQueueStatsDto> {
    return this.queueService.getQueueStats(tenantId);
  }

  @Get('pending')
  @ApiOperation({ summary: 'Get pending approvals for review' })
  @ApiResponse({ status: 200, description: 'Pending approvals retrieved', type: PaginatedApprovalsDto })
  async getPendingApprovals(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('tenantId') tenantId?: string,
  ): Promise<PaginatedApprovalsDto> {
    return this.queueService.getQueue(
      {
        status: [
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ],
        tenantId,
      },
      page,
      limit,
    );
  }

  @Get('overdue')
  @ApiOperation({ summary: 'Get overdue SLA approvals' })
  @ApiResponse({ status: 200, description: 'Overdue approvals retrieved', type: PaginatedApprovalsDto })
  async getOverdueApprovals(
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('tenantId') tenantId?: string,
  ): Promise<PaginatedApprovalsDto> {
    return this.queueService.getQueue(
      {
        overdueSla: true,
        tenantId,
      },
      page,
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
  ): Promise<PaginatedApprovalsDto> {
    return this.queueService.getQueue(
      {
        assignedTo,
        status: [
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ],
      },
      page,
      limit,
    );
  }

  @Get('user/:userId')
  @ApiOperation({ summary: 'Get approvals for a specific user/player' })
  @ApiParam({ name: 'userId', description: 'User/Player ID' })
  @ApiResponse({ status: 200, description: 'User approvals retrieved', type: [WithdrawalApprovalResponseDto] })
  async getUserApprovals(
    @Param('userId') userId: string,
    @Query('status') status?: ApprovalStatus[],
  ): Promise<WithdrawalApprovalResponseDto[]> {
    return this.queueService.getApprovalsByUser(userId, status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get approval by ID' })
  @ApiParam({ name: 'id', description: 'Approval ID' })
  @ApiResponse({ status: 200, description: 'Approval retrieved', type: WithdrawalApprovalResponseDto })
  @ApiResponse({ status: 404, description: 'Approval not found' })
  async getApprovalById(
    @Param('id') id: string,
  ): Promise<WithdrawalApprovalResponseDto> {
    return this.queueService.getApprovalById(id);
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
  ): Promise<WithdrawalApprovalResponseDto> {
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
  ): Promise<WithdrawalApprovalResponseDto> {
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
  ): Promise<WithdrawalApprovalResponseDto> {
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
  ): Promise<WithdrawalApprovalResponseDto> {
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
  ): Promise<WithdrawalApprovalResponseDto> {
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
  ): Promise<WithdrawalApprovalResponseDto> {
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
