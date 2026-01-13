import { Injectable, Logger } from '@nestjs/common';
import { KycProvider } from './provider.interface';
import { DocumentType } from '../entities/kyc-verification.entity';

/**
 * Mock KYC Provider for development and testing
 */
@Injectable()
export class MockKycProvider implements KycProvider {
  private readonly logger = new Logger(MockKycProvider.name);
  readonly name = 'mock';

  private verifications = new Map<string, any>();

  async initializeVerification(
    playerId: string,
    playerData: {
      firstName: string;
      lastName: string;
      email?: string;
      dateOfBirth?: Date;
      nationality?: string;
      address?: any;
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
  }> {
    const referenceId = `MOCK-KYC-${Date.now()}-${Math.random().toString(36).substring(7)}`;

    this.verifications.set(referenceId, {
      playerId,
      playerData,
      options,
      status: 'PENDING',
      documents: [],
      createdAt: new Date(),
    });

    this.logger.log(`Mock KYC verification initialized: ${referenceId}`);

    return {
      referenceId,
      redirectUrl: `https://mock-kyc.example.com/verify/${referenceId}`,
      sdkToken: `mock-sdk-token-${referenceId}`,
      status: 'PENDING',
    };
  }

  async uploadDocument(
    referenceId: string,
    document: {
      type: DocumentType;
      content: Buffer | string;
      mimeType: string;
      fileName: string;
    },
  ): Promise<{
    documentId: string;
    status: string;
  }> {
    const verification = this.verifications.get(referenceId);
    if (!verification) {
      throw new Error(`Verification ${referenceId} not found`);
    }

    const documentId = `DOC-${Date.now()}-${Math.random().toString(36).substring(7)}`;

    verification.documents.push({
      documentId,
      type: document.type,
      fileName: document.fileName,
      status: 'PROCESSING',
      uploadedAt: new Date(),
    });

    // Simulate processing delay
    setTimeout(() => {
      const doc = verification.documents.find((d: any) => d.documentId === documentId);
      if (doc) {
        // Auto-approve for testing (reject if filename contains 'reject')
        doc.status = document.fileName.toLowerCase().includes('reject')
          ? 'REJECTED'
          : 'APPROVED';
        doc.processedAt = new Date();
      }
    }, 1000);

    this.logger.log(`Mock document uploaded: ${documentId} for ${referenceId}`);

    return {
      documentId,
      status: 'PROCESSING',
    };
  }

  async getVerificationStatus(referenceId: string): Promise<{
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
  }> {
    const verification = this.verifications.get(referenceId);
    if (!verification) {
      throw new Error(`Verification ${referenceId} not found`);
    }

    const documents = verification.documents || [];
    const allApproved = documents.length > 0 &&
      documents.every((d: any) => d.status === 'APPROVED');
    const anyRejected = documents.some((d: any) => d.status === 'REJECTED');

    let status = verification.status;
    if (anyRejected) {
      status = 'REJECTED';
    } else if (allApproved && documents.length >= 1) {
      status = 'VERIFIED';
    } else if (documents.length > 0) {
      status = 'IN_PROGRESS';
    }

    verification.status = status;

    // Simulate extracted data
    const extractedData = status === 'VERIFIED' ? {
      firstName: verification.playerData.firstName,
      lastName: verification.playerData.lastName,
      dateOfBirth: verification.playerData.dateOfBirth?.toISOString().split('T')[0],
      documentNumber: 'MOCK123456',
      nationality: verification.playerData.nationality || 'GB',
    } : undefined;

    return {
      status,
      identityVerified: status === 'VERIFIED',
      ageVerified: status === 'VERIFIED',
      addressVerified: status === 'VERIFIED',
      documentResults: documents.map((d: any) => ({
        documentId: d.documentId,
        type: d.type,
        status: d.status,
        extractedData: d.status === 'APPROVED' ? extractedData : undefined,
        rejectionReason: d.status === 'REJECTED' ? 'Document quality insufficient' : undefined,
      })),
      riskScore: status === 'VERIFIED' ? 10 : 50,
      rawResponse: { mockData: true, referenceId },
    };
  }

  async handleWebhook(
    payload: any,
    signature?: string,
  ): Promise<{
    referenceId: string;
    event: string;
    status: string;
    data: Record<string, any>;
  }> {
    // Mock webhook handling
    const { referenceId, event, status, data } = payload;

    if (referenceId && this.verifications.has(referenceId)) {
      const verification = this.verifications.get(referenceId);
      if (status) {
        verification.status = status;
      }
    }

    return {
      referenceId: referenceId || 'unknown',
      event: event || 'verification_update',
      status: status || 'unknown',
      data: data || {},
    };
  }

  verifyWebhookSignature(payload: any, signature: string): boolean {
    // Mock always returns true for testing
    return signature === 'mock-signature' || true;
  }

  async cancelVerification(referenceId: string): Promise<boolean> {
    const verification = this.verifications.get(referenceId);
    if (!verification) {
      return false;
    }

    verification.status = 'CANCELLED';
    this.logger.log(`Mock verification cancelled: ${referenceId}`);
    return true;
  }
}
