import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Knock from '@knocklabs/node';

export interface KnockUser {
  id: string;
  email?: string;
  phone?: string;
  name?: string;
  avatar?: string;
  timezone?: string;
  locale?: string;
  properties?: Record<string, unknown>;
}

export interface KnockTriggerResult {
  workflowRunId: string;
}

@Injectable()
export class KnockService implements OnModuleInit {
  private readonly logger = new Logger(KnockService.name);
  private client: Knock;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const apiKey = this.config.get<string>('knock.apiKey');
    if (!apiKey) {
      this.logger.warn('Knock API key not configured - notifications will be disabled');
      return;
    }

    this.client = new Knock({ apiKey });
    this.logger.log('Knock client initialized');
  }

  getClient(): Knock {
    return this.client;
  }

  isEnabled(): boolean {
    return !!this.client;
  }

  /**
   * Identify/upsert a user in Knock
   */
  async identifyUser(user: KnockUser): Promise<void> {
    if (!this.isEnabled()) {
      this.logger.warn('Knock not enabled, skipping user identification');
      return;
    }

    try {
      await this.client.users.identify(user.id, {
        email: user.email,
        phone_number: user.phone,
        name: user.name,
        avatar: user.avatar,
        timezone: user.timezone,
        locale: user.locale,
        ...user.properties,
      });
      this.logger.debug(`Identified user ${user.id} in Knock`);
    } catch (error) {
      this.logger.error(`Failed to identify user ${user.id}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Delete a user from Knock
   */
  async deleteUser(userId: string): Promise<void> {
    if (!this.isEnabled()) return;

    try {
      await this.client.users.delete(userId);
      this.logger.debug(`Deleted user ${userId} from Knock`);
    } catch (error) {
      this.logger.error(`Failed to delete user ${userId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Trigger a workflow for recipients
   */
  async triggerWorkflow(
    workflowKey: string,
    recipients: string[],
    data: Record<string, unknown>,
    options?: {
      actor?: string;
      tenant?: string;
      cancellationKey?: string;
    },
  ): Promise<KnockTriggerResult> {
    if (!this.isEnabled()) {
      this.logger.warn(`Knock not enabled, skipping workflow ${workflowKey}`);
      return { workflowRunId: 'disabled' };
    }

    try {
      const result = await this.client.workflows.trigger(workflowKey, {
        recipients,
        data,
        actor: options?.actor,
        tenant: options?.tenant,
        cancellation_key: options?.cancellationKey,
      });

      this.logger.debug(
        `Triggered workflow ${workflowKey} for ${recipients.length} recipients`,
      );

      return { workflowRunId: result.workflow_run_id };
    } catch (error) {
      this.logger.error(
        `Failed to trigger workflow ${workflowKey}: ${error.message}`,
      );
      throw error;
    }
  }

  /**
   * Cancel a workflow by cancellation key
   */
  async cancelWorkflow(
    workflowKey: string,
    cancellationKey: string,
    recipients: string[],
  ): Promise<void> {
    if (!this.isEnabled()) return;

    try {
      await this.client.workflows.cancel(workflowKey, {
        cancellation_key: cancellationKey,
        recipients,
      });
      this.logger.debug(`Cancelled workflow ${workflowKey} with key ${cancellationKey}`);
    } catch (error) {
      this.logger.error(`Failed to cancel workflow: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get user's in-app feed messages
   */
  async getFeedMessages(
    userId: string,
    feedId: string,
    options?: {
      pageSize?: number;
      after?: string;
      before?: string;
      status?: 'unread' | 'read' | 'unseen' | 'seen' | 'all';
    },
  ): Promise<unknown> {
    if (!this.isEnabled()) return { entries: [] };

    try {
      const result = await this.client.users.feeds.listItems(userId, feedId, {
        page_size: options?.pageSize || 50,
        after: options?.after,
        before: options?.before,
        status: options?.status,
      });

      return result;
    } catch (error) {
      this.logger.error(`Failed to get feed messages: ${error.message}`);
      throw error;
    }
  }

  /**
   * Mark feed items as read/seen
   */
  async markFeedItemsRead(
    userId: string,
    feedId: string,
    itemIds: string[],
  ): Promise<void> {
    if (!this.isEnabled()) return;

    try {
      await this.client.users.feeds.update(userId, feedId, {
        message_ids: itemIds,
        status: 'read',
      });
    } catch (error) {
      this.logger.error(`Failed to mark items as read: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get unread count for user's feed
   */
  async getUnreadCount(userId: string, feedId: string): Promise<number> {
    if (!this.isEnabled()) return 0;

    try {
      const result = await this.client.users.feeds.getCounts(userId, feedId);
      return result.unread_count || 0;
    } catch (error) {
      this.logger.error(`Failed to get unread count: ${error.message}`);
      return 0;
    }
  }

  /**
   * Generate a user token for client-side SDK
   */
  generateUserToken(userId: string, expiresInSeconds = 3600): string {
    if (!this.isEnabled()) return '';

    const signingKey = this.config.get<string>('knock.signingKey');
    if (!signingKey) {
      this.logger.warn('Knock signing key not configured');
      return '';
    }

    // Note: In production, use @knocklabs/node signUserToken
    // This is a placeholder - actual implementation depends on Knock SDK version
    return this.client.signUserToken(userId, { expiresInSeconds });
  }
}
