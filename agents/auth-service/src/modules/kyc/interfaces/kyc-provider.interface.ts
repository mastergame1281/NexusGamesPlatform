import { KycVerificationType, KycVerificationStatus } from '../entities/kyc-verification.entity';
import { DocumentType } from '../entities/kyc-document.entity';

/**
 * KYC Provider Response Interface
 * Standardized response structure from any KYC provider
 */
export interface KycProviderResponse {
  success: boolean;
  verificationId: string;
  transactionId?: string;
  status: KycVerificationStatus;
  riskScore?: number;
  data?: Record<string, any>;
  error?: string;
}

/**
 * Document Submission Response
 */
export interface DocumentSubmissionResponse {
  success: boolean;
  documentId: string;
  status: string;
  extractedData?: Record<string, any>;
  verificationResults?: Record<string, any>;
  error?: string;
}

/**
 * Verification Status Response
 */
export interface VerificationStatusResponse {
  verificationId: string;
  status: KycVerificationStatus;
  riskScore?: number;
  isPep?: boolean;
  isSanctioned?: boolean;
  completedAt?: Date;
  data?: Record<string, any>;
}

/**
 * PEP Screening Result
 */
export interface PepScreeningResult {
  isPep: boolean;
  pepCategory?: 'FOREIGN' | 'DOMESTIC' | 'INTERNATIONAL_ORGANIZATION' | 'RELATIVE' | 'ASSOCIATE';
  pepLevel?: 'HIGH' | 'MEDIUM' | 'LOW';
  matches?: Array<{
    name: string;
    position: string;
    country: string;
    category: string;
    score: number;
  }>;
}

/**
 * Sanctions Screening Result
 */
export interface SanctionsScreeningResult {
  isSanctioned: boolean;
  sanctionLists?: string[];
  matches?: Array<{
    name: string;
    listName: string;
    country: string;
    reason: string;
    score: number;
  }>;
}

/**
 * Liveness Check Result
 */
export interface LivenessCheckResult {
  isLive: boolean;
  confidence: number;
  livenessScore?: number;
  faceMatch?: boolean;
  faceMatchScore?: number;
}

/**
 * Document Verification Initiation Parameters
 */
export interface InitiateVerificationParams {
  playerId: string;
  tenantId: string;
  verificationType: KycVerificationType;
  callbackUrl?: string;
  successUrl?: string;
  errorUrl?: string;
  metadata?: Record<string, any>;
}

/**
 * Document Submission Parameters
 */
export interface SubmitDocumentParams {
  verificationId: string;
  playerId: string;
  tenantId: string;
  documentType: DocumentType;
  fileData?: {
    fileName: string;
    mimeType: string;
    size: number;
    url?: string; // Pre-signed URL for provider to fetch
    base64?: string; // Base64 encoded file data
  };
  metadata?: Record<string, any>;
}

/**
 * Webhook Verification Parameters
 */
export interface WebhookVerificationParams {
  signature: string;
  payload: string | Record<string, any>;
  headers?: Record<string, string>;
}

/**
 * KYC Provider Interface
 * All KYC providers must implement this interface
 */
export interface IKycProvider {
  /**
   * Provider name
   */
  readonly providerName: string;

  /**
   * Initiate a KYC verification session
   */
  initiateVerification(params: InitiateVerificationParams): Promise<KycProviderResponse>;

  /**
   * Submit a document for verification
   */
  submitDocument(params: SubmitDocumentParams): Promise<DocumentSubmissionResponse>;

  /**
   * Get verification status
   */
  getVerificationStatus(verificationId: string): Promise<VerificationStatusResponse>;

  /**
   * Perform PEP screening
   */
  performPepScreening?(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth?: Date;
      country?: string;
    },
  ): Promise<PepScreeningResult>;

  /**
   * Perform sanctions screening
   */
  performSanctionsScreening?(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth?: Date;
      country?: string;
    },
  ): Promise<SanctionsScreeningResult>;

  /**
   * Perform liveness check
   */
  performLivenessCheck?(verificationId: string, selfieData: any): Promise<LivenessCheckResult>;

  /**
   * Verify webhook signature and authenticity
   */
  verifyWebhook(params: WebhookVerificationParams): Promise<boolean>;

  /**
   * Parse webhook payload into standardized format
   */
  parseWebhookPayload(payload: any): Promise<{
    verificationId: string;
    status: KycVerificationStatus;
    data: Record<string, any>;
  }>;

  /**
   * Cancel a verification session
   */
  cancelVerification?(verificationId: string): Promise<boolean>;

  /**
   * Get provider configuration status
   */
  isConfigured(): boolean;
}
