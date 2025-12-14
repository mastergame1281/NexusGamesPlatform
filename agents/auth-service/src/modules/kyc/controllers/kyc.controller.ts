import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { KycService } from '../services/kyc.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import {
  InitiateVerificationDto,
  SubmitDocumentDto,
  CheckVerificationLevelDto,
  PepScreeningDto,
  SanctionsScreeningDto,
  VerificationResponseDto,
  DocumentResponseDto,
  VerificationStatusResponseDto,
  PepScreeningResponseDto,
  SanctionsScreeningResponseDto,
} from '../dto/kyc.dto';

/**
 * KYC Controller
 * Player-facing endpoints for KYC verification
 */
@ApiTags('KYC')
@Controller('kyc')
@ApiBearerAuth()
export class KycController {
  private readonly logger = new Logger(KycController.name);

  constructor(private kycService: KycService) {}

  /**
   * Initiate KYC verification
   */
  @Post('verify/initiate')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Initiate KYC verification' })
  @ApiResponse({
    status: 201,
    description: 'Verification initiated successfully',
    type: VerificationResponseDto,
  })
  async initiateVerification(
    @Body() dto: InitiateVerificationDto,
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<VerificationResponseDto> {
    this.logger.log(`Player ${playerId} initiating ${dto.verificationType} verification`);

    const tenantId = req['tenantId'] || 'default';

    const verification = await this.kycService.initiateVerification(
      playerId,
      tenantId,
      dto.verificationType,
      dto.callbackUrl,
      dto.successUrl,
      dto.errorUrl,
      dto.metadata,
      req.ip,
      req.headers['user-agent'],
    );

    return this.mapVerificationToResponse(verification);
  }

  /**
   * Submit document for verification
   */
  @Post('documents/submit')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit document for verification' })
  @ApiResponse({
    status: 201,
    description: 'Document submitted successfully',
    type: DocumentResponseDto,
  })
  async submitDocument(
    @Body() dto: SubmitDocumentDto,
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<DocumentResponseDto> {
    this.logger.log(`Player ${playerId} submitting ${dto.documentType} document`);

    const tenantId = req['tenantId'] || 'default';

    const document = await this.kycService.submitDocument(
      playerId,
      tenantId,
      dto.verificationId,
      dto.documentType,
      dto.fileName || dto.fileUrl || dto.base64Data
        ? {
            fileName: dto.fileName,
            mimeType: dto.mimeType,
            size: dto.fileSize,
            url: dto.fileUrl,
            base64: dto.base64Data,
          }
        : undefined,
      dto.metadata,
    );

    return this.mapDocumentToResponse(document);
  }

  /**
   * Get verification status
   */
  @Get('verify/status')
  @ApiOperation({ summary: 'Get all verifications for current player' })
  @ApiResponse({
    status: 200,
    description: 'Verification statuses retrieved',
    type: [VerificationResponseDto],
  })
  async getVerificationStatus(
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<VerificationResponseDto[]> {
    const tenantId = req['tenantId'] || 'default';

    const verifications = await this.kycService.getVerificationStatus(playerId, tenantId);

    if (Array.isArray(verifications)) {
      return verifications.map((v) => this.mapVerificationToResponse(v));
    }

    return [this.mapVerificationToResponse(verifications)];
  }

  /**
   * Get specific verification status
   */
  @Get('verify/:verificationId')
  @ApiOperation({ summary: 'Get specific verification status' })
  @ApiResponse({
    status: 200,
    description: 'Verification status retrieved',
    type: VerificationResponseDto,
  })
  async getVerificationById(
    @Param('verificationId') verificationId: string,
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<VerificationResponseDto> {
    const tenantId = req['tenantId'] || 'default';

    const verification = await this.kycService.getVerificationStatus(
      playerId,
      tenantId,
      verificationId,
    );

    return this.mapVerificationToResponse(
      Array.isArray(verification) ? verification[0] : verification,
    );
  }

  /**
   * Check if player meets KYC level requirement
   */
  @Post('verify/check-level')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check if player meets KYC level requirement' })
  @ApiResponse({
    status: 200,
    description: 'Level check completed',
    type: VerificationStatusResponseDto,
  })
  async checkVerificationLevel(
    @Body() dto: CheckVerificationLevelDto,
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<VerificationStatusResponseDto> {
    const tenantId = req['tenantId'] || 'default';

    const isVerified = await this.kycService.isVerified(playerId, tenantId, dto.level);
    const currentLevel = await this.kycService.getCurrentLevel(playerId, tenantId);

    // Get latest verification
    const verifications = await this.kycService.getVerificationStatus(playerId, tenantId);
    const latestVerification = Array.isArray(verifications) ? verifications[0] : verifications;

    return {
      isVerified,
      currentLevel,
      requestedLevel: dto.level,
      latestVerification: latestVerification
        ? this.mapVerificationToResponse(latestVerification)
        : undefined,
    };
  }

  /**
   * Get current KYC level
   */
  @Get('level')
  @ApiOperation({ summary: 'Get current KYC level for player' })
  @ApiResponse({ status: 200, description: 'Current KYC level' })
  async getCurrentLevel(
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ) {
    const tenantId = req['tenantId'] || 'default';

    const currentLevel = await this.kycService.getCurrentLevel(playerId, tenantId);

    return {
      playerId,
      currentLevel,
    };
  }

  /**
   * Get player documents
   */
  @Get('documents')
  @ApiOperation({ summary: 'Get all documents for current player' })
  @ApiResponse({
    status: 200,
    description: 'Documents retrieved',
    type: [DocumentResponseDto],
  })
  async getPlayerDocuments(
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<DocumentResponseDto[]> {
    const tenantId = req['tenantId'] || 'default';

    const documents = await this.kycService.getPlayerDocuments(playerId, tenantId);

    return documents.map((d) => this.mapDocumentToResponse(d));
  }

  /**
   * Perform PEP screening
   */
  @Post('screening/pep')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Perform PEP screening' })
  @ApiResponse({
    status: 200,
    description: 'PEP screening completed',
    type: PepScreeningResponseDto,
  })
  async pepScreening(
    @Body() dto: PepScreeningDto,
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<PepScreeningResponseDto> {
    const tenantId = req['tenantId'] || 'default';

    return this.kycService.performPepScreening(playerId, tenantId, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      country: dto.country,
    });
  }

  /**
   * Perform sanctions screening
   */
  @Post('screening/sanctions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Perform sanctions screening' })
  @ApiResponse({
    status: 200,
    description: 'Sanctions screening completed',
    type: SanctionsScreeningResponseDto,
  })
  async sanctionsScreening(
    @Body() dto: SanctionsScreeningDto,
    @CurrentUser('sub') playerId: string,
    @Req() req: Request,
  ): Promise<SanctionsScreeningResponseDto> {
    const tenantId = req['tenantId'] || 'default';

    return this.kycService.performSanctionsScreening(playerId, tenantId, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
      country: dto.country,
    });
  }

  /**
   * Map verification entity to response DTO
   */
  private mapVerificationToResponse(verification: any): VerificationResponseDto {
    return {
      id: verification.id,
      playerId: verification.playerId,
      verificationType: verification.verificationType,
      status: verification.status,
      level: verification.level,
      provider: verification.provider,
      providerVerificationId: verification.providerVerificationId,
      riskScore: verification.riskScore,
      rejectionReason: verification.rejectionReason,
      redirectUrl: verification.providerResponse?.redirectUrl,
      createdAt: verification.createdAt,
      updatedAt: verification.updatedAt,
      completedAt: verification.completedAt,
      expiresAt: verification.expiresAt,
    };
  }

  /**
   * Map document entity to response DTO
   */
  private mapDocumentToResponse(document: any): DocumentResponseDto {
    return {
      id: document.id,
      verificationId: document.verificationId,
      documentType: document.documentType,
      status: document.status,
      providerDocumentId: document.providerDocumentId,
      documentNumber: document.documentNumber,
      issuingCountry: document.issuingCountry,
      expiryDate: document.expiryDate,
      qualityScore: document.qualityScore,
      createdAt: document.createdAt,
    };
  }
}
