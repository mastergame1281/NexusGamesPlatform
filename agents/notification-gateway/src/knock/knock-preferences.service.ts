import { Injectable, Logger } from '@nestjs/common';
import { KnockService } from './knock.service';

export interface ChannelPreference {
  email: boolean;
  sms: boolean;
  push: boolean;
  inApp: boolean;
}

export interface CategoryPreferences {
  transactional: ChannelPreference;
  promotional: ChannelPreference;
  account: ChannelPreference;
  system: ChannelPreference;
  // Responsible gaming cannot be disabled
}

const DEFAULT_PREFERENCES: CategoryPreferences = {
  transactional: { email: true, sms: false, push: true, inApp: true },
  promotional: { email: false, sms: false, push: false, inApp: true },
  account: { email: true, sms: true, push: true, inApp: true },
  system: { email: true, sms: false, push: true, inApp: true },
};

@Injectable()
export class KnockPreferencesService {
  private readonly logger = new Logger(KnockPreferencesService.name);

  constructor(private readonly knock: KnockService) {}

  /**
   * Get user notification preferences from Knock
   */
  async getPreferences(userId: string): Promise<CategoryPreferences> {
    if (!this.knock.isEnabled()) {
      return DEFAULT_PREFERENCES;
    }

    try {
      const client = this.knock.getClient();
      if (!client) return DEFAULT_PREFERENCES;

      const prefs = await client.users.getPreferences(userId);

      // Map Knock preferences to our category structure
      return this.mapKnockPreferences(prefs);
    } catch (error) {
      this.logger.error(`Failed to get preferences for ${userId}: ${error.message}`);
      return DEFAULT_PREFERENCES;
    }
  }

  /**
   * Update user notification preferences in Knock
   */
  async updatePreferences(
    userId: string,
    preferences: Partial<CategoryPreferences>,
  ): Promise<void> {
    if (!this.knock.isEnabled()) {
      this.logger.warn('Knock not enabled, cannot update preferences');
      return;
    }

    try {
      const client = this.knock.getClient();
      if (!client) return;

      // Map our preferences to Knock format
      const knockPrefs = this.mapToKnockFormat(preferences);

      await client.users.setPreferences(userId, knockPrefs);

      this.logger.debug(`Updated preferences for user ${userId}`);
    } catch (error) {
      this.logger.error(`Failed to update preferences: ${error.message}`);
      throw error;
    }
  }

  /**
   * Update a single channel preference for a category
   */
  async updateChannelPreference(
    userId: string,
    category: keyof CategoryPreferences,
    channel: keyof ChannelPreference,
    enabled: boolean,
  ): Promise<void> {
    const current = await this.getPreferences(userId);

    if (current[category]) {
      current[category][channel] = enabled;
      await this.updatePreferences(userId, { [category]: current[category] });
    }
  }

  /**
   * Check if a specific notification category/channel is enabled
   */
  async isEnabled(
    userId: string,
    category: keyof CategoryPreferences | 'responsibleGaming',
    channel: keyof ChannelPreference = 'push',
  ): Promise<boolean> {
    // Responsible gaming notifications are always enabled and cannot be disabled
    if (category === 'responsibleGaming') {
      return true;
    }

    const prefs = await this.getPreferences(userId);
    return prefs[category]?.[channel] ?? false;
  }

  /**
   * Set all preferences for a category at once
   */
  async setCategoryPreferences(
    userId: string,
    category: keyof CategoryPreferences,
    enabled: boolean,
  ): Promise<void> {
    const channelPrefs: ChannelPreference = {
      email: enabled,
      sms: enabled,
      push: enabled,
      inApp: true, // In-app always stays on
    };

    await this.updatePreferences(userId, { [category]: channelPrefs });
  }

  /**
   * Opt out of all promotional communications (GDPR compliance)
   */
  async optOutPromotional(userId: string): Promise<void> {
    await this.setCategoryPreferences(userId, 'promotional', false);
    this.logger.log(`User ${userId} opted out of promotional communications`);
  }

  /**
   * Get a user token for Knock client-side SDK
   */
  async getUserToken(userId: string): Promise<string> {
    return this.knock.generateUserToken(userId);
  }

  private mapKnockPreferences(knockPrefs: unknown): CategoryPreferences {
    // Map Knock preference object to our structure
    // This depends on how preferences are structured in Knock dashboard
    const prefs = knockPrefs as Record<string, unknown>;

    return {
      transactional: this.extractChannelPrefs(prefs, 'transactional'),
      promotional: this.extractChannelPrefs(prefs, 'promotional'),
      account: this.extractChannelPrefs(prefs, 'account'),
      system: this.extractChannelPrefs(prefs, 'system'),
    };
  }

  private extractChannelPrefs(
    prefs: Record<string, unknown>,
    category: string,
  ): ChannelPreference {
    const catPrefs = prefs[category] as Record<string, boolean> | undefined;

    if (!catPrefs) {
      return DEFAULT_PREFERENCES[category as keyof CategoryPreferences];
    }

    return {
      email: catPrefs.email ?? DEFAULT_PREFERENCES[category as keyof CategoryPreferences].email,
      sms: catPrefs.sms ?? DEFAULT_PREFERENCES[category as keyof CategoryPreferences].sms,
      push: catPrefs.push ?? DEFAULT_PREFERENCES[category as keyof CategoryPreferences].push,
      inApp: catPrefs.in_app ?? DEFAULT_PREFERENCES[category as keyof CategoryPreferences].inApp,
    };
  }

  private mapToKnockFormat(prefs: Partial<CategoryPreferences>): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    for (const [category, channels] of Object.entries(prefs)) {
      if (channels) {
        result[category] = {
          email: channels.email,
          sms: channels.sms,
          push: channels.push,
          in_app: channels.inApp,
        };
      }
    }

    return result;
  }
}
