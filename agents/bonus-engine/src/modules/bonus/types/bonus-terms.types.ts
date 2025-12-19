/**
 * Terms and Conditions structure for Bonus entity
 * Stored in the termsAndConditions JSONB field
 */
export interface BonusTermsAndConditions {
  // Abuse Prevention Fields
  maxBetWhileWagering?: number; // Maximum bet amount while wagering this bonus
  excludedGames?: string[]; // List of game IDs that cannot be played with this bonus
  eligibleGames?: string[]; // Whitelist of game IDs eligible for this bonus (if set, only these games allowed)

  // General Terms
  minOdds?: number; // Minimum odds for sports betting bonuses
  maxWinnings?: number; // Maximum winnings from the bonus
  countries?: {
    allowed?: string[]; // List of allowed country codes
    restricted?: string[]; // List of restricted country codes
  };

  // Wagering Requirements
  wageringDeadline?: number; // Days to complete wagering (overrides validityDays)
  maxConversion?: number; // Maximum amount that can be converted from bonus to real money

  // Additional restrictions
  vipLevels?: string[]; // VIP levels eligible for this bonus
  paymentMethods?: {
    allowed?: string[]; // Payment methods eligible
    excluded?: string[]; // Payment methods that make player ineligible
  };

  // Custom rules
  customRules?: string; // Free text for additional T&Cs

  [key: string]: any; // Allow additional custom fields
}

/**
 * Helper function to get default terms
 */
export function getDefaultBonusTerms(): BonusTermsAndConditions {
  return {
    maxBetWhileWagering: undefined,
    excludedGames: [],
    eligibleGames: undefined,
    minOdds: undefined,
    maxWinnings: undefined,
    countries: {
      allowed: undefined,
      restricted: [],
    },
    wageringDeadline: undefined,
    maxConversion: undefined,
    vipLevels: undefined,
    paymentMethods: {
      allowed: undefined,
      excluded: [],
    },
    customRules: undefined,
  };
}
