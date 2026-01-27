/**
 * MFS (Mobile Financial Services) Validation Rules
 * Supports Bangladesh mobile money providers: bKash, Nagad, Rocket, Upay
 */
export const MFS_VALIDATION_RULES = {
  BKASH: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'AGENT', 'MERCHANT'],
  },
  NAGAD: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'MERCHANT'],
  },
  ROCKET: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL', 'AGENT'],
  },
  UPAY: {
    pattern: /^01[3-9]\d{8}$/,
    length: 11,
    accountTypes: ['PERSONAL'],
  },
};

export type MFSProviderKey = keyof typeof MFS_VALIDATION_RULES;

export interface MFSValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates an MFS account against provider-specific rules
 * @param provider - MFS provider (BKASH, NAGAD, ROCKET, UPAY)
 * @param accountNumber - Bangladesh mobile number (11 digits starting with 01)
 * @param accountType - Account type (PERSONAL, AGENT, MERCHANT)
 * @returns Validation result with error message if invalid
 */
export function validateMFSAccount(
  provider: string,
  accountNumber: string,
  accountType: string,
): MFSValidationResult {
  const rules = MFS_VALIDATION_RULES[provider as MFSProviderKey];

  if (!rules) {
    return {
      valid: false,
      error: `Invalid MFS provider: ${provider}. Supported providers: ${Object.keys(MFS_VALIDATION_RULES).join(', ')}`
    };
  }

  if (accountNumber.length !== rules.length) {
    return {
      valid: false,
      error: `Account number must be exactly ${rules.length} digits for ${provider}`
    };
  }

  if (!rules.pattern.test(accountNumber)) {
    return {
      valid: false,
      error: 'Invalid Bangladesh mobile number format (must be 11 digits starting with 01[3-9])'
    };
  }

  if (!rules.accountTypes.includes(accountType)) {
    return {
      valid: false,
      error: `${accountType} account type not supported for ${provider}. Supported types: ${rules.accountTypes.join(', ')}`
    };
  }

  return { valid: true };
}

/**
 * Get supported account types for a provider
 */
export function getSupportedAccountTypes(provider: string): string[] {
  const rules = MFS_VALIDATION_RULES[provider as MFSProviderKey];
  return rules?.accountTypes || [];
}

/**
 * Check if a provider is supported
 */
export function isSupportedProvider(provider: string): boolean {
  return provider in MFS_VALIDATION_RULES;
}
