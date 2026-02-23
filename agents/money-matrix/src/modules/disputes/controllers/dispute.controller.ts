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
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { Request } from 'express';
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

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  // =====================
  // Core Dispute Endpoints
  // =====================

  @Post()
  @ApiOperation({ summary: 'Create a new dispute' })
  @ApiResponse({ status: 201, description: 'Dispute created successfully' })
  async createDispute(@Body() dto: CreateDisputeDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.disputeService.createDispute(dto, tenantId);
  }

  @Get()
  @ApiOperation({ summary: 'Get disputes with filters' })
  async getDisputes(@Query() filter: DisputeFilterDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.disputeService.getDisputes(filter, tenantId);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get dispute statistics' })
  @ApiResponse({ status: 200, type: DisputeStatsDto })
  async getStats(@Req() req: Request): Promise<DisputeStatsDto> {
    const tenantId = this.getTenantId(req);
    return this.disputeService.getStatistics(tenantId);
  }

  @Get('sla-metrics')
  @ApiOperation({ summary: 'Get SLA compliance metrics' })
  @ApiResponse({ status: 200, type: SlaMetricsDto })
  async getSlaMetrics(@Req() req: Request): Promise<SlaMetricsDto> {
    const tenantId = this.getTenantId(req);
    return this.slaMonitorService.getSlaMetrics(undefined, undefined, tenantId);
  }

  @Get('reference/:reference')
  @ApiOperation({ summary: 'Get dispute by reference' })
  @ApiParam({ name: 'reference', description: 'Dispute reference (DSP-XXXXXXXX)' })
  async getDisputeByReference(@Param('reference') reference: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.disputeService.getDisputeByReference(reference, tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get dispute by ID' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getDispute(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.disputeService.getDispute(id, tenantId);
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
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const userId = (req as any).user?.sub || 'system';
    return this.disputeService.updateStatus(id, dto.status, userId, dto.reason, tenantId);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Assign dispute to staff member' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async assignDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignDisputeDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const assignedBy = (req as any).user?.sub || 'system';
    return this.disputeService.assignDispute(id, dto.assignedTo, assignedBy, tenantId);
  }

  @Post(':id/escalate')
  @ApiOperation({ summary: 'Escalate dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async escalateDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EscalateDisputeDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const escalatedBy = (req as any).user?.sub || 'system';
    return this.disputeService.escalateDispute(id, dto.escalatedTo, escalatedBy, dto.reason, tenantId);
  }

  @Post(':id/resolve')
  @ApiOperation({ summary: 'Resolve dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async resolveDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResolveDisputeDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const resolvedBy = (req as any).user?.sub || 'system';
    return this.disputeService.resolveDispute(
      id,
      resolvedBy,
      dto.outcome,
      dto.resolutionNotes,
      dto.refundAmount,
      tenantId,
    );
  }

  @Post(':id/close')
  @ApiOperation({ summary: 'Close resolved dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async closeDispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const closedBy = (req as any).user?.sub || 'system';
    return this.disputeService.closeDispute(id, closedBy, tenantId);
  }

  // =====================
  // Timeline
  // =====================

  @Get(':id/timeline')
  @ApiOperation({ summary: 'Get dispute timeline' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getTimeline(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('playerView') playerView: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.disputeService.getTimeline(id, playerView === 'true', tenantId);
  }

  // =====================
  // Evidence Endpoints
  // =====================

  @Get(':id/evidence')
  @ApiOperation({ summary: 'Get all evidence for a dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getEvidence(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('includeConfidential') includeConfidential: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.evidenceService.getDisputeEvidence(id, includeConfidential === 'true', tenantId);
  }

  @Get(':id/evidence/stats')
  @ApiOperation({ summary: 'Get evidence statistics for dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getEvidenceStats(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.evidenceService.getEvidenceStats(id, tenantId);
  }

  @Post(':id/evidence')
  @ApiOperation({ summary: 'Add evidence to dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async addEvidence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddEvidenceDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const uploadedBy = (req as any).user?.sub || 'unknown';
    return this.evidenceService.addEvidence(id, {
      ...dto,
      uploadedBy,
    }, tenantId);
  }

  @Get(':id/evidence/:evidenceId')
  @ApiOperation({ summary: 'Get specific evidence' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'evidenceId', description: 'Evidence UUID' })
  async getEvidenceById(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.evidenceService.getEvidence(evidenceId, tenantId);
  }

  @Put(':id/evidence/:evidenceId/verify')
  @ApiOperation({ summary: 'Verify evidence' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'evidenceId', description: 'Evidence UUID' })
  async verifyEvidence(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Body() dto: VerifyEvidenceDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const verifiedBy = (req as any).user?.sub || 'system';
    return this.evidenceService.verifyEvidence(evidenceId, {
      ...dto,
      verifiedBy,
    }, tenantId);
  }

  @Delete(':id/evidence/:evidenceId')
  @ApiOperation({ summary: 'Delete evidence' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'evidenceId', description: 'Evidence UUID' })
  async deleteEvidence(
    @Param('evidenceId', ParseUUIDPipe) evidenceId: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const deletedBy = (req as any).user?.sub || 'system';
    await this.evidenceService.deleteEvidence(evidenceId, deletedBy, tenantId);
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
    @Query('playerView') playerView: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    return this.commentService.getComments(id, playerView === 'true', tenantId);
  }

  @Get(':id/comments/stats')
  @ApiOperation({ summary: 'Get comment statistics for dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async getCommentStats(@Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.commentService.getCommentCounts(id, tenantId);
  }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Add comment to dispute' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddCommentDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const authorId = (req as any).user?.sub || 'unknown';
    const authorName = (req as any).user?.name || (req as any).user?.email || 'Unknown';
    const authorEmail = (req as any).user?.email;

    return this.commentService.addComment(id, {
      ...dto,
      authorId,
      authorName,
      authorEmail,
    }, tenantId);
  }

  @Post(':id/comments/player-message')
  @ApiOperation({ summary: 'Send message to player' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async sendPlayerMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendPlayerMessageDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const authorId = (req as any).user?.sub || 'unknown';
    const authorName = (req as any).user?.name || (req as any).user?.email || 'Support';
    return this.commentService.sendPlayerMessage(id, dto.content, authorId, authorName, tenantId);
  }

  @Post(':id/comments/provider')
  @ApiOperation({ summary: 'Add provider communication' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  async addProviderCommunication(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddProviderCommunicationDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const authorId = (req as any).user?.sub || 'unknown';
    const authorName = (req as any).user?.name || (req as any).user?.email || 'Unknown';
    return this.commentService.addProviderCommunication(
      id,
      dto.content,
      dto.direction,
      authorId,
      authorName,
      tenantId,
    );
  }

  @Put(':id/comments/:commentId')
  @ApiOperation({ summary: 'Update comment' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'commentId', description: 'Comment UUID' })
  async updateComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Body() dto: UpdateCommentDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const userId = (req as any).user?.sub || 'unknown';
    return this.commentService.updateComment(commentId, dto.content, userId, tenantId);
  }

  @Delete(':id/comments/:commentId')
  @ApiOperation({ summary: 'Delete comment' })
  @ApiParam({ name: 'id', description: 'Dispute UUID' })
  @ApiParam({ name: 'commentId', description: 'Comment UUID' })
  async deleteComment(
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const userId = (req as any).user?.sub || 'unknown';
    await this.commentService.deleteComment(commentId, userId, tenantId);
    return { success: true };
  }
}
