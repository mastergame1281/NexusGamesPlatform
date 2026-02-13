import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { DisputeService } from '../services/dispute.service';
import { EvidenceService } from '../services/evidence.service';
import { CommentService } from '../services/comment.service';
import { SlaMonitorService } from '../services/sla-monitor.service';
import {
  CreateDisputeDto,
  UpdateStatusDto,
  AssignDisputeDto,
  EscalateDisputeDto,
  ResolveDisputeDto,
  DisputeFilterDto,
  AddEvidenceDto,
  VerifyEvidenceDto,
  AddCommentDto,
  UpdateCommentDto,
  SendPlayerMessageDto,
  AddProviderCommunicationDto,
  DisputeStatsDto,
  SlaMetricsDto,
} from '../dto';

@ApiTags('Disputes')
@Controller('disputes')
export class DisputeController {
  constructor(
    private readonly disputeService: DisputeService,
    private readonly evidenceService: EvidenceService,
    private readonly commentService: CommentService,
    private readonly slaMonitorService: SlaMonitorService,
  ) {}

  // =====================
  // Core Dispute Endpoints
  // =====================

  @Post()
  @ApiOperation({ summary: 'Create a new dispute' })
  @ApiResponse({ status: 201, description: 'Dispute created successfully' })
  async createDispute(@Body() dto: CreateDisputeDto) {
    return this.disputeService.createDispute(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get disputes with filters' })
  async getDisputes(@Query() filter: DisputeFilterDto) {
    return this.disputeService.getDisputes(filter);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get dispute statistics' })
  @ApiResponse({ status: 200, type: DisputeStatsDto })
  async getStats(): Promise<DisputeStatsDto> {
    return this.disputeService.getStatistics();
  }

  @Get('sla-metrics')
  @ApiOperation({ summary: 'Get SLA compliance metrics' })
  @ApiResponse({ status: 200, type: SlaMetricsDto })
  async getSlaMetrics(): Promise<SlaMetricsDto> {
    return this.slaMonitorService.getSlaMetrics();
  }

  @Get('reference/:reference')
  @ApiOperation({ summary: 'Get dispute by reference' })
  @ApiParam({ name: 'reference', description: 'Dispute reference (DSP-XXXXXXXX)' })
  async getDisputeByReference(@Param('reference') reference: string) {
    return this.disputeService.getDisputeByReference(reference);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get dispute by ID' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getDispute(@Param('id', ParseUUIDPipe) id: string) {
    return this.disputeService.getDispute(id);
  }

  // =====================
  // Status Management
  // =====================

  @Put(':id/status')
  @ApiOperation({ summary: 'Update dispute status' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusDto,
    @Req() req: any,
  ) {
    const userId = req.user?.sub || 'system';
    return this.disputeService.updateStatus(id, dto.status, userId, dto.reason);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Assign dispute to staff member' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async assignDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignDisputeDto,
    @Req() req: any,
  ) {
    const assignedBy = req.user?.sub || 'system';
    return this.disputeService.assignDispute(id, dto.assignedTo, assignedBy);
  }

  @Post(':id/escalate')
  @ApiOperation({ summary: 'Escalate dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async escalateDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EscalateDisputeDto,
    @Req() req: any,
  ) {
    const escalatedBy = req.user?.sub || 'system';
    return this.disputeService.escalateDispute(id, dto.escalatedTo, escalatedBy, dto.reason);
  }

  @Post(':id/resolve')
  @ApiOperation({ summary: 'Resolve dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async resolveDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDisputeDto,
    @Req() req: any,
  ) {
    const resolvedBy = req.user?.sub || 'system';
    return this.disputeService.resolveDispute(
      id,
      resolvedBy,
      dto.outcome,
      dto.resolutionNotes,
      dto.refundAmount,
    );
  }

  @Post(':id/close')
  @ApiOperation({ summary: 'Close resolved dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async closeDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
  ) {
    const closedBy = req.user?.sub || 'system';
    return this.disputeService.closeDispute(id, closedBy);
  }

  // =====================
  // Timeline
  // =====================

  @Get(':id/timeline')
  @ApiOperation({ summary: 'Get dispute timeline' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getTimeline(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('playerView') playerView?: string,
  ) {
    return this.disputeService.getTimeline(id, playerView === 'true');
  }

  // =====================
  // Evidence Endpoints
  // =====================

  @Get(':id/evidence')
  @ApiOperation({ summary: 'Get all evidence for a dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getEvidence(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('includeConfidential') includeConfidential?: string,
  ) {
    return this.evidenceService.getDisputeEvidence(id, includeConfidential === 'true');
  }

  @Get(':id/evidence/stats')
  @ApiOperation({ summary: 'Get evidence statistics for dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getEvidenceStats(@Param('id', ParseUUIDPipe) id: string) {
    return this.evidenceService.getEvidenceStats(id);
  }

  @Post(':id/evidence')
  @ApiOperation({ summary: 'Add evidence to dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async addEvidence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddEvidenceDto,
    @Req() req: any,
  ) {
    const uploadedBy = req.user?.sub || 'unknown';
    return this.evidenceService.addEvidence(id, {
      ...dto,
      uploadedBy,
    });
  }

  @Get(':id/evidence/:evidenceId')
  @ApiOperation({ summary: 'Get specific evidence' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'evidenceId', description: 'Evidence UUID' })
  async getEvidenceById(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
  ) {
    return this.evidenceService.getEvidence(evidenceId);
  }

  @Put(':id/evidence/:evidenceId/verify')
  @ApiOperation({ summary: 'Verify evidence' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'evidenceId', description: 'Evidence UUID' })
  async verifyEvidence(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Body() dto: VerifyEvidenceDto,
    @Req() req: any,
  ) {
    const verifiedBy = req.user?.sub || 'system';
    return this.evidenceService.verifyEvidence(evidenceId, {
      ...dto,
      verifiedBy,
    });
  }

  @Delete(':id/evidence/:evidenceId')
  @ApiOperation({ summary: 'Delete evidence' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'evidenceId', description: 'Evidence UUID' })
  async deleteEvidence(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Req() req: any,
  ) {
    const deletedBy = req.user?.sub || 'system';
    await this.evidenceService.deleteEvidence(evidenceId, deletedBy);
    return { success: true };
  }

  // =====================
  // Comment Endpoints
  // =====================

  @Get(':id/comments')
  @ApiOperation({ summary: 'Get all comments for a dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getComments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('playerView') playerView?: string,
  ) {
    return this.commentService.getComments(id, playerView === 'true');
  }

  @Get(':id/comments/stats')
  @ApiOperation({ summary: 'Get comment statistics for dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getCommentStats(@Param('id', ParseUUIDPipe) id: string) {
    return this.commentService.getCommentCounts(id);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add comment to dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddCommentDto,
    @Req() req: any,
  ) {
    const authorId = req.user?.sub || 'unknown';
    const authorName = req.user?.name || req.user?.email || 'Unknown';
    const authorEmail = req.user?.email;

    return this.commentService.addComment(id, {
      ...dto,
      authorId,
      authorName,
      authorEmail,
    });
  }

  @Post(':id/comments/player-message')
  @ApiOperation({ summary: 'Send message to player' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async sendPlayerMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendPlayerMessageDto,
    @Req() req: any,
  ) {
    const authorId = req.user?.sub || 'unknown';
    const authorName = req.user?.name || req.user?.email || 'Support';
    return this.commentService.sendPlayerMessage(id, dto.content, authorId, authorName);
  }

  @Post(':id/comments/provider')
  @ApiOperation({ summary: 'Add provider communication' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async addProviderCommunication(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddProviderCommunicationDto,
    @Req() req: any,
  ) {
    const authorId = req.user?.sub || 'unknown';
    const authorName = req.user?.name || req.user?.email || 'Unknown';
    return this.commentService.addProviderCommunication(
      id,
      dto.content,
      dto.direction,
      authorId,
      authorName,
    );
  }

  @Put(':id/comments/:commentId')
  @ApiOperation({ summary: 'Update comment' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'commentId', description: 'Comment UUID' })
  async updateComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: UpdateCommentDto,
    @Req() req: any,
  ) {
    const userId = req.user?.sub || 'unknown';
    return this.commentService.updateComment(commentId, dto.content, userId);
  }

  @Delete(':id/comments/:commentId')
  @ApiOperation({ summary: 'Delete comment' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'commentId', description: 'Comment UUID' })
  async deleteComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Req() req: any,
  ) {
    const userId = req.user?.sub || 'unknown';
    await this.commentService.deleteComment(commentId, userId);
    return { success: true };
  }
}
