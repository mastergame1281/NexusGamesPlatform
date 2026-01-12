/**
 * Jurisdiction-specific compliance configurations
 * Based on UKGC, MGA, GLI-19, and EU AMLD requirements
 */

export interface JurisdictionConfig {
  code: string;
  name: string;
  regulator: string;
  currency: string;
  aml: {
    reportingThreshold: number;
    currency: string;
    sofThreshold: number;
    pepScreeningRequired: boolean;
    sanctionsScreeningRequired: boolean;
    enhancedDueDiligenceThreshold: number;
    transactionMonitoringRequired: boolean;
  };
  responsibleGaming: {
    gamstopRequired: boolean;
    realityChecksInterval: number; // minutes
    depositLimitsRequired: boolean;
    lossLimitsRequired: boolean;
    sessionLimitsAvailable: boolean;
    coolingOffMinHours: number;
    coolingOffMaxHours: number;
    selfExclusionMinDays: number;
    selfExclusionMaxDays: number;
    breakInPlayRequired: boolean;
  };
  kyc: {
    verificationRequired: boolean;
    verificationDeadlineHours: number;
    documentsRequired: string[];
    ageVerificationRequired: boolean;
    addressVerificationRequired: boolean;
    enhancedDueDiligenceThreshold: number;
  };
  dataRetention: {
    playerDataYears: number;
    transactionDataYears: number;
    amlDataYears: number;
  };
}

export const jurisdictions: Record<string, JurisdictionConfig> = {
  UK: {
    code: 'UK',
    name: 'United Kingdom',
    regulator: 'UKGC',
    currency: 'GBP',
    aml: {
      reportingThreshold: 2000,
      currency: 'GBP',
      sofThreshold: 2000, // Source of funds trigger
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
      enhancedDueDiligenceThreshold: 5000,
      transactionMonitoringRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: true, // LCCP 3.5.3
      realityChecksInterval: 60, // LCCP mandatory
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      sessionLimitsAvailable: true,
      coolingOffMinHours: 24,
      coolingOffMaxHours: 168, // 7 days
      selfExclusionMinDays: 180, // 6 months minimum
      selfExclusionMaxDays: 1825, // 5 years max
      breakInPlayRequired: true,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineHours: 72, // Must verify within 72 hours
      documentsRequired: ['id', 'address_proof'],
      ageVerificationRequired: true,
      addressVerificationRequired: true,
      enhancedDueDiligenceThreshold: 2000,
    },
    dataRetention: {
      playerDataYears: 5,
      transactionDataYears: 5,
      amlDataYears: 7,
    },
  },

  MT: {
    code: 'MT',
    name: 'Malta',
    regulator: 'MGA',
    currency: 'EUR',
    aml: {
      reportingThreshold: 2000,
      currency: 'EUR',
      sofThreshold: 2000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
      enhancedDueDiligenceThreshold: 5000,
      transactionMonitoringRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: false,
      realityChecksInterval: 60,
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      sessionLimitsAvailable: true,
      coolingOffMinHours: 24,
      coolingOffMaxHours: 168,
      selfExclusionMinDays: 90,
      selfExclusionMaxDays: 1825,
      breakInPlayRequired: false,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineHours: 720, // 30 days
      documentsRequired: ['id', 'address_proof'],
      ageVerificationRequired: true,
      addressVerificationRequired: true,
      enhancedDueDiligenceThreshold: 2000,
    },
    dataRetention: {
      playerDataYears: 5,
      transactionDataYears: 5,
      amlDataYears: 5,
    },
  },

  GI: {
    code: 'GI',
    name: 'Gibraltar',
    regulator: 'GRA',
    currency: 'GBP',
    aml: {
      reportingThreshold: 2000,
      currency: 'GBP',
      sofThreshold: 2000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
      enhancedDueDiligenceThreshold: 5000,
      transactionMonitoringRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: false,
      realityChecksInterval: 60,
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      sessionLimitsAvailable: true,
      coolingOffMinHours: 24,
      coolingOffMaxHours: 168,
      selfExclusionMinDays: 180,
      selfExclusionMaxDays: 1825,
      breakInPlayRequired: false,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineHours: 72,
      documentsRequired: ['id', 'address_proof'],
      ageVerificationRequired: true,
      addressVerificationRequired: true,
      enhancedDueDiligenceThreshold: 2000,
    },
    dataRetention: {
      playerDataYears: 5,
      transactionDataYears: 5,
      amlDataYears: 7,
    },
  },

  CW: {
    code: 'CW',
    name: 'Curacao',
    regulator: 'Curacao eGaming',
    currency: 'USD',
    aml: {
      reportingThreshold: 3000,
      currency: 'USD',
      sofThreshold: 3000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
      enhancedDueDiligenceThreshold: 10000,
      transactionMonitoringRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: false,
      realityChecksInterval: 120,
      depositLimitsRequired: false,
      lossLimitsRequired: false,
      sessionLimitsAvailable: true,
      coolingOffMinHours: 24,
      coolingOffMaxHours: 720, // 30 days
      selfExclusionMinDays: 30,
      selfExclusionMaxDays: 1825,
      breakInPlayRequired: false,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineHours: 168, // 7 days
      documentsRequired: ['id'],
      ageVerificationRequired: true,
      addressVerificationRequired: false,
      enhancedDueDiligenceThreshold: 3000,
    },
    dataRetention: {
      playerDataYears: 5,
      transactionDataYears: 5,
      amlDataYears: 5,
    },
  },

  SE: {
    code: 'SE',
    name: 'Sweden',
    regulator: 'Spelinspektionen',
    currency: 'SEK',
    aml: {
      reportingThreshold: 20000,
      currency: 'SEK',
      sofThreshold: 20000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
      enhancedDueDiligenceThreshold: 50000,
      transactionMonitoringRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: false, // Uses Spelpaus
      realityChecksInterval: 60,
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      sessionLimitsAvailable: true,
      coolingOffMinHours: 24,
      coolingOffMaxHours: 168,
      selfExclusionMinDays: 30,
      selfExclusionMaxDays: 1825,
      breakInPlayRequired: true,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineHours: 24, // Strict - BankID typically
      documentsRequired: ['id'],
      ageVerificationRequired: true,
      addressVerificationRequired: false,
      enhancedDueDiligenceThreshold: 20000,
    },
    dataRetention: {
      playerDataYears: 5,
      transactionDataYears: 5,
      amlDataYears: 5,
    },
  },

  DEFAULT: {
    code: 'DEFAULT',
    name: 'Default/International',
    regulator: 'N/A',
    currency: 'EUR',
    aml: {
      reportingThreshold: 2000,
      currency: 'EUR',
      sofThreshold: 2000,
      pepScreeningRequired: true,
      sanctionsScreeningRequired: true,
      enhancedDueDiligenceThreshold: 5000,
      transactionMonitoringRequired: true,
    },
    responsibleGaming: {
      gamstopRequired: false,
      realityChecksInterval: 60,
      depositLimitsRequired: true,
      lossLimitsRequired: true,
      sessionLimitsAvailable: true,
      coolingOffMinHours: 24,
      coolingOffMaxHours: 168,
      selfExclusionMinDays: 30,
      selfExclusionMaxDays: 1825,
      breakInPlayRequired: false,
    },
    kyc: {
      verificationRequired: true,
      verificationDeadlineHours: 168,
      documentsRequired: ['id'],
      ageVerificationRequired: true,
      addressVerificationRequired: false,
      enhancedDueDiligenceThreshold: 2000,
    },
    dataRetention: {
      playerDataYears: 5,
      transactionDataYears: 5,
      amlDataYears: 5,
    },
  },
};

/**
 * Get jurisdiction configuration with fallback to DEFAULT
 */
export function getJurisdictionConfig(code: string): JurisdictionConfig {
  return jurisdictions[code.toUpperCase()] || jurisdictions.DEFAULT;
}

/**
 * Check if a jurisdiction requires Gamstop integration
 */
export function requiresGamstop(jurisdiction: string): boolean {
  const config = getJurisdictionConfig(jurisdiction);
  return config.responsibleGaming.gamstopRequired;
}

/**
 * Get SOF threshold for a jurisdiction
 */
export function getSofThreshold(jurisdiction: string): { amount: number; currency: string } {
  const config = getJurisdictionConfig(jurisdiction);
  return {
    amount: config.aml.sofThreshold,
    currency: config.aml.currency,
  };
}
