import { Injectable, Logger } from '@nestjs/common';
import {
  IKycProvider,
  KycProviderResponse,
  DocumentSubmissionResponse,
  VerificationStatusResponse,
  PepScreeningResult,
  SanctionsScreeningResult,
  LivenessCheckResult,
  InitiateVerificationParams,
  SubmitDocumentParams,
  WebhookVerificationParams,
} from '../interfaces/kyc-provider.interface';
import { KycVerificationStatus } from '../entities/kyc-verification.entity';
import * as crypto from 'crypto';

/**
 * Mock KYC Provider for Testing and Development
 * Simulates KYC provider behavior without external API calls
 */
@Injectable()
export class MockKycProvider implements IKycProvider {
  private readonly logger = new Logger(MockKycProvider.name);
  readonly providerName = 'mock';
  private verifications: Map<string, any> = new Map();

  isConfigured(): boolean {
    return true; // Mock provider is always configured
  }

  /**
   * Initiate mock verification
   */
  async initiateVerification(params: InitiateVerificationParams): Promise<KycProviderResponse> {
    this.logger.log(
      `[MOCK] Initiating verification for player ${params.playerId} (${params.verificationType})`,
    );

    const verificationId = `mock_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;

    const verification = {
      verificationId,
      playerId: params.playerId,
      tenantId: params.tenantId,
      verificationType: params.verificationType,
      status: KycVerificationStatus.PENDING,
      createdAt: new Date(),
    };

    this.verifications.set(verificationId, verification);

    return {
      success: true,
      verificationId,
      transactionId: verificationId,
      status: KycVerificationStatus.PENDING,
      data: {
        redirectUrl: `https://mock-kyc.nexusgames.dev/verify/${verificationId}`,
        message: 'Mock verification initiated successfully',
      },
    };
  }

  /**
   * Submit mock document
   */
  async submitDocument(params: SubmitDocumentParams): Promise<DocumentSubmissionResponse> {
    this.logger.log(`[MOCK] Submitting document for verification ${params.verificationId}`);

    const documentId = `doc_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    // Auto-approve in mock mode
    const verification = this.verifications.get(params.verificationId);
    if (verification) {
      verification.status = KycVerificationStatus.SUBMITTED;
      verification.submittedAt = new Date();
    }

    // Simulate document extraction
    const extractedData = this.generateMockExtractedData(params.documentType);

    return {
      success: true,
      documentId,
      status: 'SUBMITTED',
      extractedData,
      verificationResults: {
        isAuthentic: true,
        isReadable: true,
        qualityScore: 95,
        fraudCheck: 'PASSED',
      },
    };
  }

  /**
   * Get mock verification status
   */
  async getVerificationStatus(verificationId: string): Promise<VerificationStatusResponse> {
    this.logger.log(`[MOCK] Getting verification status for ${verificationId}`);

    const verification = this.verifications.get(verificationId);

    if (!verification) {
      throw new Error(`Verification ${verificationId} not found`);
    }

    // Auto-approve after 5 seconds (simulate processing time)
    const processingTime = Date.now() - verification.createdAt.getTime();
    if (processingTime > 5000 && verification.status === KycVerificationStatus.SUBMITTED) {
      verification.status = KycVerificationStatus.APPROVED;
      verification.completedAt = new Date();
    }

    return {
      verificationId,
      status: verification.status,
      riskScore: 10, // Low risk in mock
      isPep: false,
      isSanctioned: false,
      completedAt: verification.completedAt,
      data: verification,
    };
  }

  /**
   * Perform mock PEP screening
   */
  async performPepScreening(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth?: Date;
      country?: string;
    },
  ): Promise<PepScreeningResult> {
    this.logger.log(`[MOCK] PEP screening for player ${playerId}`);

    // Simulate PEP match for testing (if name contains "PEP")
    const isPep = playerData.firstName.toUpperCase().includes('PEP') ||
                  playerData.lastName.toUpperCase().includes('PEP');

    return {
      isPep,
      pepCategory: isPep ? 'DOMESTIC' : undefined,
      pepLevel: isPep ? 'LOW' : undefined,
      matches: isPep
        ? [
            {
              name: `${playerData.firstName} ${playerData.lastName}`,
              position: 'Mock Government Official',
              country: playerData.country || 'USA',
              category: 'DOMESTIC',
              score: 85,
            },
          ]
        : [],
    };
  }

  /**
   * Perform mock sanctions screening
   */
  async performSanctionsScreening(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      dateOfBirth?: Date;
      country?: string;
    },
  ): Promise<SanctionsScreeningResult> {
    this.logger.log(`[MOCK] Sanctions screening for player ${playerId}`);

    // Simulate sanctions match for testing (if name contains "SANCTION")
    const isSanctioned = playerData.firstName.toUpperCase().includes('SANCTION') ||
                         playerData.lastName.toUpperCase().includes('SANCTION');

    return {
      isSanctioned,
      sanctionLists: isSanctioned ? ['OFAC', 'UN'] : [],
      matches: isSanctioned
        ? [
            {
              name: `${playerData.firstName} ${playerData.lastName}`,
              listName: 'OFAC SDN List',
              country: playerData.country || 'Unknown',
              reason: 'Mock sanctions match',
              score: 90,
            },
          ]
        : [],
    };
  }

  /**
   * Perform mock liveness check
   */
  async performLivenessCheck(verificationId: string, selfieData: any): Promise<LivenessCheckResult> {
    this.logger.log(`[MOCK] Liveness check for verification ${verificationId}`);

    return {
      isLive: true,
      confidence: 98.5,
      livenessScore: 95,
      faceMatch: true,
      faceMatchScore: 92,
    };
  }

  /**
   * Verify mock webhook (always returns true)
   */
  async verifyWebhook(params: WebhookVerificationParams): Promise<boolean> {
    this.logger.log('[MOCK] Webhook verification (auto-approved)');
    return true;
  }

  /**
   * Parse mock webhook payload
   */
  async parseWebhookPayload(payload: any): Promise<{
    verificationId: string;
    status: KycVerificationStatus;
    data: Record<string, any>;
  }> {
    return {
      verificationId: payload.verificationId || payload.transactionReference,
      status: payload.status || KycVerificationStatus.APPROVED,
      data: payload,
    };
  }

  /**
   * Cancel mock verification
   */
  async cancelVerification(verificationId: string): Promise<boolean> {
    this.logger.log(`[MOCK] Cancelling verification ${verificationId}`);

    const verification = this.verifications.get(verificationId);
    if (verification) {
      verification.status = KycVerificationStatus.CANCELLED;
      return true;
    }

    return false;
  }

  /**
   * Generate mock extracted data based on document type
   */
  private generateMockExtractedData(documentType: string): Record<string, any> {
    const baseData = {
      documentNumber: `MOCK${Math.random().toString(36).substring(7).toUpperCase()}`,
      issuingCountry: 'USA',
      issueDate: new Date(2020, 0, 1),
      expiryDate: new Date(2030, 0, 1),
      documentHolderName: 'John Doe',
      documentHolderDob: new Date(1990, 5, 15),
    };

    switch (documentType) {
      case 'PASSPORT':
        return {
          ...baseData,
          passportType: 'P',
          nationality: 'USA',
          placeOfBirth: 'New York, USA',
        };
      case 'DRIVERS_LICENSE':
        return {
          ...baseData,
          licenseClass: 'D',
          address: '123 Mock Street, Mock City, MS 12345',
          restrictions: 'None',
        };
      case 'NATIONAL_ID':
        return {
          ...baseData,
          idType: 'National ID Card',
          address: '123 Mock Street, Mock City, MS 12345',
        };
      case 'UTILITY_BILL':
        return {
          provider: 'Mock Utilities',
          accountNumber: 'UTIL123456',
          billDate: new Date(),
          address: '123 Mock Street, Mock City, MS 12345',
          amount: 125.50,
        };
      case 'BANK_STATEMENT':
        return {
          bankName: 'Mock Bank',
          accountNumber: '****1234',
          statementDate: new Date(),
          address: '123 Mock Street, Mock City, MS 12345',
        };
      default:
        return baseData;
    }
  }

  /**
   * Trigger mock webhook for testing
   * This is a helper method for testing purposes
   */
  async triggerMockWebhook(verificationId: string, status: KycVerificationStatus): Promise<any> {
    this.logger.log(`[MOCK] Triggering webhook for ${verificationId} with status ${status}`);

    const verification = this.verifications.get(verificationId);
    if (verification) {
      verification.status = status;
      if (status === KycVerificationStatus.APPROVED || status === KycVerificationStatus.REJECTED) {
        verification.completedAt = new Date();
      }
    }

    return {
      verificationId,
      status,
      timestamp: new Date().toISOString(),
      riskScore: status === KycVerificationStatus.APPROVED ? 10 : 75,
    };
  }
}
