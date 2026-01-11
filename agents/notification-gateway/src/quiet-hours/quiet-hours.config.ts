/**
 * GLI-19 Quiet Hours Configuration
 *
 * According to GLI-19 Interactive Gaming Requirements:
 * - Marketing communications should not be sent during quiet hours
 * - Default quiet hours: 00:00 - 08:00 in player's local timezone
 * - Responsible gaming messages are exempt from quiet hours
 * - Transactional notifications (deposits, withdrawals) are exempt
 */

export interface QuietHoursConfig {
  /** Hour when quiet hours start (0-23) */
  startHour: number;
  /** Hour when quiet hours end (0-23) */
  endHour: number;
  /** Whether quiet hours are enabled */
  enabled: boolean;
}

export const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
  startHour: 0, // 00:00 (midnight)
  endHour: 8, // 08:00
  enabled: true,
};

/**
 * Jurisdictions with specific quiet hour requirements
 */
export const JURISDICTION_QUIET_HOURS: Record<string, QuietHoursConfig> = {
  // UK Gambling Commission
  UK: {
    startHour: 23,
    endHour: 7,
    enabled: true,
  },
  // Malta Gaming Authority
  MT: {
    startHour: 0,
    endHour: 8,
    enabled: true,
  },
  // Sweden
  SE: {
    startHour: 22,
    endHour: 6,
    enabled: true,
  },
  // Default (most jurisdictions)
  DEFAULT: DEFAULT_QUIET_HOURS,
};
