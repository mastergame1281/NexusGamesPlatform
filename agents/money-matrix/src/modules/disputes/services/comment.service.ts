import { Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DisputeComment, CommentType } from '../entities/dispute-comment.entity';
import { Dispute } from '../entities/dispute.entity';
import { DisputeService } from './dispute.service';
import { TimelineEventType } from '../entities/dispute-timeline.entity';

export interface AddCommentDto {
  type: CommentType;
  content: string;
  authorId: string;
  authorName: string;
  authorEmail?: string;
  authorRole?: string;
  isVisibleToPlayer?: boolean;
  parentCommentId?: string;
  attachments?: string[];
  metadata?: Record<string, any>;
}

@Injectable()
export class CommentService {
  private readonly logger = new Logger(CommentService.name);

  constructor(
    @InjectRepository(DisputeComment)
    private readonly commentRepo: Repository<DisputeComment>,
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    private readonly disputeService: DisputeService,
  ) {}

  /**
   * Add comment to a dispute
   */
  async addComment(disputeId: string, dto: AddCommentDto, tenantId?: string): Promise<DisputeComment> {
    // Verify dispute exists (and belongs to tenant if tenantId provided)
    if (tenantId) {
      await this.disputeService.getDispute(disputeId, tenantId);
    }
    const dispute = await this.disputeRepo.findOne({ where: { id: disputeId } });
    if (!dispute) {
      throw new NotFoundException(`Dispute ${disputeId} not found`);
    }

    // Verify parent comment if provided
    if (dto.parentCommentId) {
      const parentComment = await this.commentRepo.findOne({
        where: { id: dto.parentCommentId, disputeId },
      });
      if (!parentComment) {
        throw new NotFoundException(`Parent comment ${dto.parentCommentId} not found`);
      }
    }

    const comment = this.commentRepo.create({
      disputeId,
      type: dto.type,
      content: dto.content,
      authorId: dto.authorId,
      authorName: dto.authorName,
      authorEmail: dto.authorEmail,
      authorRole: dto.authorRole,
      isVisibleToPlayer: dto.isVisibleToPlayer ?? (dto.type === CommentType.PLAYER_COMMUNICATION),
      parentCommentId: dto.parentCommentId,
      attachments: dto.attachments,
      metadata: dto.metadata,
    });

    const saved = await this.commentRepo.save(comment);

    // Add timeline event for non-internal comments
    if (dto.type !== CommentType.NOTE) {
      await this.disputeService.addTimelineEvent(disputeId, {
        eventType: TimelineEventType.COMMENT_ADDED,
        title: this.getCommentTimelineTitle(dto.type),
        description: dto.content.substring(0, 100) + (dto.content.length > 100 ? '...' : ''),
        actorId: dto.authorId,
        actorName: dto.authorName,
        actorType: dto.type === CommentType.PLAYER_COMMUNICATION ? 'PLAYER' : 'STAFF',
        isVisibleToPlayer: dto.isVisibleToPlayer ?? false,
      });
    }

    this.logger.log(`Added ${dto.type} comment to dispute ${disputeId}`);

    return saved;
  }

  /**
   * Get comments for a dispute
   */
  async getComments(
    disputeId: string,
    playerView = false,
    tenantId?: string,
  ): Promise<DisputeComment[]> {
    if (tenantId) {
      await this.disputeService.getDispute(disputeId, tenantId);
    }

    const where: any = { disputeId };
    if (playerView) {
      where.isVisibleToPlayer = true;
    }

    return this.commentRepo.find({
      where,
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Get comment by ID
   */
  async getComment(commentId: string): Promise<DisputeComment> {
    const comment = await this.commentRepo.findOne({ where: { id: commentId } });

    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }

    return comment;
  }

  /**
   * Update comment
   */
  async updateComment(
    commentId: string,
    content: string,
    userId: string,
    tenantId?: string,
  ): Promise<DisputeComment> {
    const comment = await this.getComment(commentId);

    if (tenantId) {
      await this.disputeService.getDispute(comment.disputeId, tenantId);
    }

    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    comment.content = content;
    comment.isEdited = true;
    comment.editedAt = new Date();

    return this.commentRepo.save(comment);
  }

  /**
   * Delete comment
   */
  async deleteComment(commentId: string, userId: string, tenantId?: string): Promise<void> {
    const comment = await this.getComment(commentId);

    if (tenantId) {
      await this.disputeService.getDispute(comment.disputeId, tenantId);
    }

    // Only author or admin can delete
    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.commentRepo.remove(comment);
  }

  /**
   * Add internal note
   */
  async addInternalNote(
    disputeId: string,
    content: string,
    authorId: string,
    authorName: string,
  ): Promise<DisputeComment> {
    return this.addComment(disputeId, {
      type: CommentType.NOTE,
      content,
      authorId,
      authorName,
      isVisibleToPlayer: false,
    });
  }

  /**
   * Send message to player
   */
  async sendPlayerMessage(
    disputeId: string,
    content: string,
    authorId: string,
    authorName: string,
    tenantId?: string,
  ): Promise<DisputeComment> {
    const comment = await this.addComment(disputeId, {
      type: CommentType.PLAYER_COMMUNICATION,
      content,
      authorId,
      authorName,
      isVisibleToPlayer: true,
    }, tenantId);

    // Update timeline with player contact event
    await this.disputeService.addTimelineEvent(disputeId, {
      eventType: TimelineEventType.PLAYER_CONTACTED,
      title: 'Player Contacted',
      description: 'Message sent to player',
      actorId: authorId,
      actorName: authorName,
      actorType: 'STAFF',
      isVisibleToPlayer: true,
    });

    return comment;
  }

  /**
   * Add provider communication
   */
  async addProviderCommunication(
    disputeId: string,
    content: string,
    direction: 'sent' | 'received',
    authorId: string,
    authorName: string,
    tenantId?: string,
  ): Promise<DisputeComment> {
    const comment = await this.addComment(disputeId, {
      type: CommentType.PROVIDER_COMMUNICATION,
      content,
      authorId,
      authorName,
      isVisibleToPlayer: false,
      metadata: { direction },
    }, tenantId);

    await this.disputeService.addTimelineEvent(disputeId, {
      eventType: direction === 'sent' ? TimelineEventType.PROVIDER_CONTACTED : TimelineEventType.PROVIDER_RESPONDED,
      title: direction === 'sent' ? 'Provider Contacted' : 'Provider Responded',
      description: content.substring(0, 100),
      actorId: authorId,
      actorName: authorName,
      actorType: direction === 'sent' ? 'STAFF' : 'PROVIDER',
      isVisibleToPlayer: false,
    });

    return comment;
  }

  /**
   * Get comment counts
   */
  async getCommentCounts(disputeId: string, tenantId?: string): Promise<{
    total: number;
    internal: number;
    playerVisible: number;
    byType: Record<CommentType, number>;
  }> {
    if (tenantId) {
      await this.disputeService.getDispute(disputeId, tenantId);
    }
    const comments = await this.commentRepo.find({ where: { disputeId } });

    const byType = Object.values(CommentType).reduce((acc, type) => {
      acc[type] = comments.filter(c => c.type === type).length;
      return acc;
    }, {} as Record<CommentType, number>);

    return {
      total: comments.length,
      internal: comments.filter(c => !c.isVisibleToPlayer).length,
      playerVisible: comments.filter(c => c.isVisibleToPlayer).length,
      byType,
    };
  }

  private getCommentTimelineTitle(type: CommentType): string {
    switch (type) {
      case CommentType.INTERNAL:
        return 'Internal Comment Added';
      case CommentType.PLAYER_COMMUNICATION:
        return 'Player Message';
      case CommentType.PROVIDER_COMMUNICATION:
        return 'Provider Communication';
      case CommentType.SYSTEM:
        return 'System Message';
      default:
        return 'Note Added';
    }
  }
}
