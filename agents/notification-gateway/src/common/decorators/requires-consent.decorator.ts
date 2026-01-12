import { SetMetadata } from '@nestjs/common';

export type ConsentType = 'marketing' | 'transactional' | 'rg_communications';

export const CONSENT_TYPE_KEY = 'consent_type';
export const RequiresConsent = (type: ConsentType) =>
  SetMetadata(CONSENT_TYPE_KEY, type);
