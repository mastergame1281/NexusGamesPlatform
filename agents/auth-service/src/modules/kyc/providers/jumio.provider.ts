import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import axios, { AxiosInstance } from 'axios';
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

/**
 * Jumio KYC Provider Implementation
 * Documentation: https://www.jumio.com/api-documentation/
 */
@Injectable()
export class JumioProvider implements IKycProvider {
  private readonly logger = new Logger(JumioProvider.name);
  readonly providerName = 'jumio';
  private client: AxiosInstance;
  private apiToken: string;
  private apiSecret: string;
  private baseUrl: string;
  private webhookSecret: string;

  constructor(private configService: ConfigService) {
    this.apiToken = this.configService.get<string>('JUMIO_API_TOKEN');
    this.apiSecret = this.configService.get<string>('JUMIO_API_SECRET');
    this.baseUrl = this.configService.get<string>('JUMIO_BASE_URL', 'https://api.jumio.com');
    this.webhookSecret = this.configService.get<string>('JUMIO_WEBHOOK_SECRET');

    this.client = axios.create({
      baseURL: this.baseUrl,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'NexusGames/1.0',
      },
      auth: {
        username: this.apiToken,
        password: this.apiSecret,
      },
    });
  }

  isConfigured(): boolean {
    return !!(this.apiToken && this.apiSecret);
  }

  /**
   * Initiate verification with Jumio
   */
  async initiateVerification(params: InitiateVerificationParams): Promise<KycProviderResponse> {
    try {
      this.logger.log(
        `Initiating Jumio verification for player ${params.playerId} (${params.verificationType})`,
      );

      const payload = {
        customerInternalReference: params.playerId,
        userReference: `${params.tenantId}_${params.playerId}`,
        callbackUrl: params.callbackUrl,
        successUrl: params.successUrl,
        errorUrl: params.errorUrl,
        workflowDefinitionId: this.getWorkflowIdForType(params.verificationType),
        locale: 'en',
      };

      const response = await this.client.post('/api/v4/initiate', payload);

      return {
        success: true,
        verificationId: response.data.transactionReference,
        transactionId: response.data.transactionReference,
        status: KycVerificationStatus.PENDING,
        data: {
          redirectUrl: response.data.redirectUrl,
          workflowExecutionId: response.data.workflowExecutionId,
        },
      };
    } catch (error) {
      this.logger.error(`Jumio initiation failed: ${error.message}`, error.stack);
      return {
        success: false,
        verificationId: null,
        status: KycVerificationStatus.PENDING,
        error: error.message,
      };
    }
  }

  /**
   * Submit document to Jumio
   */
  async submitDocument(params: SubmitDocumentParams): Promise<DocumentSubmissionResponse> {
    try {
      this.logger.log(`Submitting document to Jumio for verification ${params.verificationId}`);

      // Jumio handles document submission through their web SDK
      // This would be called if using server-to-server integration
      const payload = {
        transactionReference: params.verificationId,
        documentType: this.mapDocumentType(params.documentType),
        country: params.metadata?.country || 'USA',
      };

      const response = await this.client.post('/api/v4/acquisitions', payload);

      return {
        success: true,
        documentId: response.data.scanReference,
        status: 'SUBMITTED',
        extractedData: response.data.extractedData || {},
      };
    } catch (error) {
      this.logger.error(`Jumio document submission failed: ${error.message}`, error.stack);
      return {
        success: false,
        documentId: null,
        status: 'ERROR',
        error: error.message,
      };
    }
  }

  /**
   * Get verification status from Jumio
   */
  async getVerificationStatus(verificationId: string): Promise<VerificationStatusResponse> {
    try {
      const response = await this.client.get(`/api/v4/accounts/${verificationId}`);

      return {
        verificationId,
        status: this.mapJumioStatus(response.data.status),
        riskScore: this.calculateRiskScore(response.data),
        isPep: response.data.isPep || false,
        isSanctioned: response.data.sanctionMatch || false,
        completedAt: response.data.completedAt ? new Date(response.data.completedAt) : null,
        data: response.data,
      };
    } catch (error) {
      this.logger.error(`Failed to get Jumio verification status: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Perform PEP screening with Jumio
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
    try {
      const response = await this.client.post('/api/v4/screenings/pep', {
        firstName: playerData.firstName,
        lastName: playerData.lastName,
        dateOfBirth: playerData.dateOfBirth,
        country: playerData.country,
      });

      return {
        isPep: response.data.isPep || false,
        pepCategory: response.data.pepCategory,
        pepLevel: response.data.riskLevel,
        matches: response.data.matches || [],
      };
    } catch (error) {
      this.logger.error(`Jumio PEP screening failed: ${error.message}`, error.stack);
      return {
        isPep: false,
        matches: [],
      };
    }
  }

  /**
   * Perform sanctions screening with Jumio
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
    try {
      const response = await this.client.post('/api/v4/screenings/sanctions', {
        firstName: playerData.firstName,
        lastName: playerData.lastName,
        dateOfBirth: playerData.dateOfBirth,
        country: playerData.country,
      });

      return {
        isSanctioned: response.data.isSanctioned || false,
        sanctionLists: response.data.sanctionLists || [],
        matches: response.data.matches || [],
      };
    } catch (error) {
      this.logger.error(`Jumio sanctions screening failed: ${error.message}`, error.stack);
      return {
        isSanctioned: false,
        sanctionLists: [],
        matches: [],
      };
    }
  }

  /**
   * Perform liveness check with Jumio
   */
  async performLivenessCheck(verificationId: string, selfieData: any): Promise<LivenessCheckResult> {
    try {
      const response = await this.client.post('/api/v4/liveness', {
        transactionReference: verificationId,
        image: selfieData,
      });

      return {
        isLive: response.data.livenessResult === 'PASSED',
        confidence: response.data.livenessConfidence || 0,
        livenessScore: response.data.livenessScore,
        faceMatch: response.data.faceMatch === 'MATCH',
        faceMatchScore: response.data.faceMatchScore,
      };
    } catch (error) {
      this.logger.error(`Jumio liveness check failed: ${error.message}`, error.stack);
      return {
        isLive: false,
        confidence: 0,
      };
    }
  }

  /**
   * Verify webhook signature from Jumio
   */
  async verifyWebhook(params: WebhookVerificationParams): Promise<boolean> {
    try {
      const signature = params.signature;
      const payload = typeof params.payload === 'string' ? params.payload : JSON.stringify(params.payload);

      const expectedSignature = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(payload)
        .digest('hex');

      return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
    } catch (error) {
      this.logger.error(`Jumio webhook verification failed: ${error.message}`, error.stack);
      return false;
    }
  }

  /**
   * Parse Jumio webhook payload
   */
  async parseWebhookPayload(payload: any): Promise<{
    verificationId: string;
    status: KycVerificationStatus;
    data: Record<string, any>;
  }> {
    return {
      verificationId: payload.transactionReference || payload.scanReference,
      status: this.mapJumioStatus(payload.verificationStatus || payload.status),
      data: payload,
    };
  }

  /**
   * Cancel verification with Jumio
   */
  async cancelVerification(verificationId: string): Promise<boolean> {
    try {
      await this.client.delete(`/api/v4/accounts/${verificationId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to cancel Jumio verification: ${error.message}`, error.stack);
      return false;
    }
  }

  /**
   * Map KYC verification type to Jumio workflow ID
   */
  private getWorkflowIdForType(verificationType: string): string {
    const workflowMap = {
      IDENTITY: this.configService.get<string>('JUMIO_WORKFLOW_IDENTITY', 'default_identity'),
      ADDRESS: this.configService.get<string>('JUMIO_WORKFLOW_ADDRESS', 'default_address'),
      ENHANCED_DUE_DILIGENCE: this.configService.get<string>('JUMIO_WORKFLOW_EDD', 'default_edd'),
    };
    return workflowMap[verificationType] || 'default_identity';
  }

  /**
   * Map document type to Jumio format
   */
  private mapDocumentType(documentType: string): string {
    const typeMap = {
      PASSPORT: 'PASSPORT',
      DRIVERS_LICENSE: 'DRIVING_LICENSE',
      NATIONAL_ID: 'ID_CARD',
    };
    return typeMap[documentType] || 'ID_CARD';
  }

  /**
   * Map Jumio status to internal status
   */
  private mapJumioStatus(jumioStatus: string): KycVerificationStatus {
    const statusMap = {
      INITIATED: KycVerificationStatus.PENDING,
      PENDING: KycVerificationStatus.IN_PROGRESS,
      DONE: KycVerificationStatus.SUBMITTED,
      APPROVED_VERIFIED: KycVerificationStatus.APPROVED,
      DENIED_FRAUD: KycVerificationStatus.REJECTED,
      DENIED_UNSUPPORTED_ID_TYPE: KycVerificationStatus.REJECTED,
      ERROR: KycVerificationStatus.REJECTED,
      EXPIRED: KycVerificationStatus.EXPIRED,
    };
    return statusMap[jumioStatus] || KycVerificationStatus.PENDING;
  }

  /**
   * Calculate risk score from Jumio response
   */
  private calculateRiskScore(data: any): number {
    // Jumio provides various risk indicators
    let score = 0;

    if (data.identityVerification?.validity === false) score += 30;
    if (data.document?.extractedData?.fraudCheck === 'FAIL') score += 40;
    if (data.sanctionMatch) score += 50;
    if (data.isPep) score += 20;

    return Math.min(score, 100);
  }
}
