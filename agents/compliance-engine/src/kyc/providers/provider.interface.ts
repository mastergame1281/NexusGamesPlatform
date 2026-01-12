import { KycVerification, KycDocument, DocumentType } from '../entities/kyc-verification.entity';

/**
 * KYC Provider Interface
 * All KYC providers must implement this interface
 */
export interface KycProvider {
  /**
   * Provider identifier
   */
  readonly name: string;

  /**
   * Initialize a verification session
   */
  initializeVerification(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      email?: string;
      dateOfBirth?: Date;
      nationality?: string;
      address?: {
        street?: string;
        city?: string;
        postcode?: string;
        country?: string;
      };
    },
    options?: {
      jurisdiction?: string;
      level?: string;
      callbackUrl?: string;
    },
  ): Promise<{
    referenceId: string;
    redirectUrl?: string;
    sdkToken?: string;
    status: string;
  }>;

  /**
   * Upload a document for verification
   */
  uploadDocument(
    referenceId: string,
    document: {
      type: DocumentType;
      content: Buffer | string; // Base64 or binary
      mimeType: string;
      fileName: string;
    },
  ): Promise<{
    documentId: string;
    status: string;
  }>;

  /**
   * Get verification status
   */
  getVerificationStatus(referenceId: string): Promise<{
    status: string;
    identityVerified?: boolean;
    ageVerified?: boolean;
    addressVerified?: boolean;
    documentResults?: Array<{
      documentId: string;
      type: string;
      status: string;
      extractedData?: Record<string, any>;
      rejectionReason?: string;
    }>;
    riskScore?: number;
    rawResponse?: Record<string, any>;
  }>;

  /**
   * Handle webhook callback from provider
   */
  handleWebhook(
    payload: any,
    signature?: string,
  ): Promise<{
    referenceId: string;
    event: string;
    status: string;
    data: Record<string, any>;
  }>;

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(payload: any, signature: string): boolean;

  /**
   * Cancel an ongoing verification
   */
  cancelVerification?(referenceId: string): Promise<boolean>;
}

/**
 * Provider factory interface
 */
export interface KycProviderFactory {
  getProvider(name: string): KycProvider;
  getAvailableProviders(): string[];
}

/**
 * Verification result from provider
 */
export interface VerificationResult {
  success: boolean;
  status: string;
  provider: string;
  referenceId: string;
  identityVerified: boolean;
  ageVerified: boolean;
  addressVerified: boolean;
  riskScore?: number;
  extractedData?: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string;
    documentNumber?: string;
    documentType?: string;
    expiryDate?: string;
    nationality?: string;
    address?: {
      street?: string;
      city?: string;
      postcode?: string;
      country?: string;
    };
  };
  documentResults: Array<{
    documentId: string;
    type: string;
    status: string;
    authenticityScore?: number;
    matchScore?: number;
    extractedData?: Record<string, any>;
    rejectionReason?: string;
  }>;
  rawResponse?: Record<string, any>;
}
