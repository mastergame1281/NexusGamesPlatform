import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  DEFAULT_QUIET_HOURS,
  JURISDICTION_QUIET_HOURS,
  QuietHoursConfig,
} from './quiet-hours.config';

// Player quiet hours preference entity
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('player_quiet_hours')
export class PlayerQuietHours {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index({ unique: true })
  playerId: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 0 })
  startHour: number;

  @Column({ type: 'int', default: 8 })
  endHour: number;

  @Column({ length: 50, default: 'UTC' })
  timezone: string;

  @Column({ length: 10, nullable: true })
  jurisdiction: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Injectable()
export class QuietHoursService {
  private readonly logger = new Logger(QuietHoursService.name);
  private readonly defaultQuietHours: QuietHoursConfig;

  constructor(
    @InjectRepository(PlayerQuietHours)
    private readonly quietHoursRepo: Repository<PlayerQuietHours>,
    private readonly configService: ConfigService,
  ) {
    this.defaultQuietHours = {
      startHour: this.configService.get<number>('quietHours.defaultStart', 0),
      endHour: this.configService.get<number>('quietHours.defaultEnd', 8),
      enabled: this.configService.get<boolean>('quietHours.enabled', true),
    };
  }

  /**
   * Check if current time is within quiet hours for a player
   * GLI-19 requires marketing communications to be blocked during these hours
   */
  async isQuietHours(playerId: string): Promise<boolean> {
    if (!this.defaultQuietHours.enabled) {
      return false;
    }

    const preferences = await this.getPlayerPreferences(playerId);

    if (!preferences.enabled) {
      return false;
    }

    const now = this.getCurrentTimeInTimezone(preferences.timezone);
    const currentHour = now.getHours();

    return this.isWithinQuietHours(
      currentHour,
      preferences.startHour,
      preferences.endHour,
    );
  }

  /**
   * Get when quiet hours end for a player
   * Used to defer notifications until quiet hours are over
   */
  async getQuietHoursEnd(playerId: string): Promise<Date> {
    const preferences = await this.getPlayerPreferences(playerId);
    const now = this.getCurrentTimeInTimezone(preferences.timezone);

    const endDate = new Date(now);
    endDate.setHours(preferences.endHour, 0, 0, 0);

    // If end time is before current time, it's the next day
    if (endDate <= now) {
      endDate.setDate(endDate.getDate() + 1);
    }

    return endDate;
  }

  /**
   * Get player quiet hours preferences
   */
  async getPlayerPreferences(playerId: string): Promise<{
    enabled: boolean;
    startHour: number;
    endHour: number;
    timezone: string;
    jurisdiction: string | null;
  }> {
    const preference = await this.quietHoursRepo.findOne({
      where: { playerId },
    });

    if (preference) {
      return {
        enabled: preference.enabled,
        startHour: preference.startHour,
        endHour: preference.endHour,
        timezone: preference.timezone,
        jurisdiction: preference.jurisdiction,
      };
    }

    // Return defaults
    return {
      enabled: this.defaultQuietHours.enabled,
      startHour: this.defaultQuietHours.startHour,
      endHour: this.defaultQuietHours.endHour,
      timezone: 'UTC',
      jurisdiction: null,
    };
  }

  /**
   * Set player quiet hours preferences
   */
  async setPlayerPreferences(
    playerId: string,
    options: {
      enabled?: boolean;
      startHour?: number;
      endHour?: number;
      timezone?: string;
      jurisdiction?: string;
    },
  ): Promise<PlayerQuietHours> {
    let preference = await this.quietHoursRepo.findOne({
      where: { playerId },
    });

    if (preference) {
      Object.assign(preference, options);
    } else {
      // Apply jurisdiction defaults if applicable
      const jurisdictionConfig = options.jurisdiction
        ? JURISDICTION_QUIET_HOURS[options.jurisdiction] ||
          JURISDICTION_QUIET_HOURS.DEFAULT
        : JURISDICTION_QUIET_HOURS.DEFAULT;

      preference = this.quietHoursRepo.create({
        playerId,
        enabled: options.enabled ?? jurisdictionConfig.enabled,
        startHour: options.startHour ?? jurisdictionConfig.startHour,
        endHour: options.endHour ?? jurisdictionConfig.endHour,
        timezone: options.timezone || 'UTC',
        jurisdiction: options.jurisdiction,
      });
    }

    const saved = await this.quietHoursRepo.save(preference);
    this.logger.debug(
      `Updated quiet hours for player ${playerId}: ${saved.startHour}:00 - ${saved.endHour}:00 (${saved.timezone})`,
    );

    return saved;
  }

  /**
   * Apply jurisdiction-specific quiet hours for a player
   */
  async applyJurisdictionDefaults(
    playerId: string,
    jurisdiction: string,
  ): Promise<PlayerQuietHours> {
    const config =
      JURISDICTION_QUIET_HOURS[jurisdiction] || JURISDICTION_QUIET_HOURS.DEFAULT;

    return this.setPlayerPreferences(playerId, {
      startHour: config.startHour,
      endHour: config.endHour,
      enabled: config.enabled,
      jurisdiction,
    });
  }

  /**
   * Check if a specific hour is within quiet hours range
   */
  private isWithinQuietHours(
    currentHour: number,
    startHour: number,
    endHour: number,
  ): boolean {
    // Handle overnight quiet hours (e.g., 23:00 - 07:00)
    if (startHour > endHour) {
      return currentHour >= startHour || currentHour < endHour;
    }

    // Standard quiet hours (e.g., 00:00 - 08:00)
    return currentHour >= startHour && currentHour < endHour;
  }

  /**
   * Get current time in player's timezone
   */
  private getCurrentTimeInTimezone(timezone: string): Date {
    try {
      const now = new Date();
      const options: Intl.DateTimeFormatOptions = {
        timeZone: timezone,
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
      };

      const formatter = new Intl.DateTimeFormat('en-US', options);
      const parts = formatter.formatToParts(now);

      const hour = parseInt(
        parts.find((p) => p.type === 'hour')?.value || '0',
        10,
      );
      const minute = parseInt(
        parts.find((p) => p.type === 'minute')?.value || '0',
        10,
      );

      const result = new Date(now);
      result.setHours(hour, minute, 0, 0);
      return result;
    } catch {
      this.logger.warn(`Invalid timezone ${timezone}, using UTC`);
      return new Date();
    }
  }
}
