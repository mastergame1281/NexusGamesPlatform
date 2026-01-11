import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import {
  ScreeningResult,
  ScreeningType,
  ScreeningStatus,
  ScreeningMatch,
} from '../entities/screening-result.entity';
import { AuditService } from '../../audit/audit.service';
import { ComplianceAuditAction } from '../../audit/entities/audit-log.entity';

export interface PlayerScreeningData {
  firstName: string;
  lastName: string;
  dateOfBirth?: Date;
  nationality?: string;
  countryOfResidence?: string;
}

/**
 * PEP (Politically Exposed Person) Screening Service
 * Compliant with EU AMLD, UKGC, MGA requirements
 */
@Injectable()
export class PEPScreeningService {
  private readonly logger = new Logger(PEPScreeningService.name);
  private readonly provider: string;
  private readonly matchThreshold: number;

  constructor(
    @InjectRepository(ScreeningResult)
    private readonly screeningRepo: Repository<ScreeningResult>,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
  ) {
    this.provider = this.configService.get('compliance.screening.pepProvider', 'mock');
    this.matchThreshold = this.configService.get('compliance.screening.matchScoreThreshold', 0.85);
  }

  /**
   * Screen a player against PEP databases
   */
  async screenPlayer(
    tenantId: string,
    playerId: string,
    playerData: PlayerScreeningData,
  ): Promise<ScreeningResult> {
    this.logger.log(`PEP screening for player ${playerId}`);

    const searchCriteria = {
      firstName: playerData.firstName,
      lastName: playerData.lastName,
      dateOfBirth: playerData.dateOfBirth?.toISOString().split('T')[0],
      nationality: playerData.nationality,
      countryOfResidence: playerData.countryOfResidence,
    };

    let matches: ScreeningMatch[] = [];
    let providerResponse: any = null;
    let providerReferenceId: string | undefined;

    try {
      // Call screening provider
      if (this.provider === 'mock') {
        const mockResult = await this.mockPepScreening(playerData);
        matches = mockResult.matches;
        providerResponse = mockResult;
        providerReferenceId = mockResult.referenceId;
      } else if (this.provider === 'world-check') {
        const result = await this.worldCheckScreening(playerData);
        matches = result.matches;
        providerResponse = result.rawResponse;
        providerReferenceId = result.referenceId;
      } else if (this.provider === 'dow-jones') {
        const result = await this.dowJonesScreening(playerData);
        matches = result.matches;
        providerResponse = result.rawResponse;
        providerReferenceId = result.referenceId;
      }

      const highestScore = matches.length > 0
        ? Math.max(...matches.map((m) => m.matchScore))
        : 0;

      // Determine status based on matches
      let status: ScreeningStatus;
      if (matches.length === 0) {
        status = ScreeningStatus.CLEAR;
      } else if (highestScore >= this.matchThreshold) {
        status = ScreeningStatus.POTENTIAL_MATCH;
      } else {
        status = ScreeningStatus.CLEAR;
      }

      // Create screening result
      const screening = this.screeningRepo.create({
        tenantId,
        playerId,
        screeningType: ScreeningType.PEP,
        status,
        searchCriteria,
        matches,
        highestMatchScore: highestScore,
        provider: this.provider,
        providerReferenceId,
        providerResponse,
        expiresAt: this.calculateExpiryDate(),
      });

      const saved = await this.screeningRepo.save(screening);

      // Audit log
      await this.auditService.logScreeningEvent(
        tenantId,
        matches.length > 0
          ? ComplianceAuditAction.PEP_MATCH_FOUND
          : ComplianceAuditAction.PEP_SCREENING_PERFORMED,
        {
          playerId,
          screeningId: saved.id,
          screeningType: 'PEP',
          matchFound: matches.length > 0,
          matchScore: highestScore,
          metadata: { matchCount: matches.length, provider: this.provider },
        },
      );

      return saved;
    } catch (error) {
      this.logger.error(`PEP screening failed: ${error.message}`, error.stack);

      // Save failed screening attempt
      const screening = this.screeningRepo.create({
        tenantId,
        playerId,
        screeningType: ScreeningType.PEP,
        status: ScreeningStatus.PENDING_REVIEW,
        searchCriteria,
        matches: [],
        highestMatchScore: 0,
        provider: this.provider,
        metadata: { error: error.message },
      });

      return this.screeningRepo.save(screening);
    }
  }

  /**
   * Get latest screening result for a player
   */
  async getLatestScreening(
    tenantId: string,
    playerId: string,
  ): Promise<ScreeningResult | null> {
    return this.screeningRepo.findOne({
      where: {
        tenantId,
        playerId,
        screeningType: ScreeningType.PEP,
      },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check if re-screening is required
   */
  async isRescreeningRequired(
    tenantId: string,
    playerId: string,
  ): Promise<boolean> {
    const latest = await this.getLatestScreening(tenantId, playerId);

    if (!latest) return true;
    if (!latest.expiresAt) return false;

    return new Date() >= latest.expiresAt;
  }

  /**
   * Update screening status after manual review
   */
  async updateStatus(
    screeningId: string,
    status: ScreeningStatus,
    reviewedBy: string,
    notes?: string,
  ): Promise<ScreeningResult> {
    const screening = await this.screeningRepo.findOneOrFail({
      where: { id: screeningId },
    });

    screening.status = status;
    screening.reviewedBy = reviewedBy;
    screening.reviewedAt = new Date();
    screening.reviewNotes = notes || null;

    return this.screeningRepo.save(screening);
  }

  /**
   * Mock PEP screening for development/testing
   */
  private async mockPepScreening(playerData: PlayerScreeningData): Promise<{
    matches: ScreeningMatch[];
    referenceId: string;
  }> {
    // Simulate API delay
    await new Promise((resolve) => setTimeout(resolve, 100));

    const referenceId = `MOCK-PEP-${Date.now()}`;

    // Return empty for most names, simulate match for specific test names
    const testPepNames = ['john politician', 'jane minister', 'test pep'];
    const fullName = `${playerData.firstName} ${playerData.lastName}`.toLowerCase();

    if (testPepNames.some((name) => fullName.includes(name))) {
      return {
        referenceId,
        matches: [
          {
            matchId: `MOCK-MATCH-${Date.now()}`,
            matchScore: 0.92,
            matchedName: `${playerData.firstName} ${playerData.lastName}`,
            categories: ['PEP', 'Government Official'],
            sources: ['Mock PEP Database'],
            countries: [playerData.nationality || 'Unknown'],
            pepLevel: 'Tier 1',
            positions: ['Minister of Finance'],
          },
        ],
      };
    }

    return { matches: [], referenceId };
  }

  /**
   * World-Check screening integration
   */
  private async worldCheckScreening(playerData: PlayerScreeningData): Promise<{
    matches: ScreeningMatch[];
    rawResponse: any;
    referenceId: string;
  }> {
    const apiUrl = this.configService.get('compliance.screening.worldCheck.apiUrl');
    const apiKey = this.configService.get('compliance.screening.worldCheck.apiKey');

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${apiUrl}/v1/cases/screeningRequest`,
          {
            groupId: 'default',
            entityType: 'INDIVIDUAL',
            nameTransposition: true,
            name: `${playerData.firstName} ${playerData.lastName}`,
            dateOfBirth: playerData.dateOfBirth?.toISOString().split('T')[0],
            countryOfResidence: playerData.countryOfResidence,
          },
          {
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
          },
        ),
      );

      const matches: ScreeningMatch[] = (response.data.results || []).map((result: any) => ({
        matchId: result.matchId,
        matchScore: result.matchStrength / 100,
        matchedName: result.primaryName,
        categories: result.categories || [],
        sources: result.sources || [],
        countries: result.countryLinks || [],
        pepLevel: result.pepLevel,
        positions: result.positions || [],
      }));

      return {
        matches,
        rawResponse: response.data,
        referenceId: response.data.caseId,
      };
    } catch (error) {
      this.logger.error(`World-Check API error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Dow Jones screening integration
   */
  private async dowJonesScreening(playerData: PlayerScreeningData): Promise<{
    matches: ScreeningMatch[];
    rawResponse: any;
    referenceId: string;
  }> {
    const apiUrl = this.configService.get('compliance.screening.dowJones.apiUrl');
    const apiKey = this.configService.get('compliance.screening.dowJones.apiKey');

    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${apiUrl}/screening/persons`,
          {
            firstName: playerData.firstName,
            lastName: playerData.lastName,
            dateOfBirth: playerData.dateOfBirth?.toISOString().split('T')[0],
            nationality: playerData.nationality,
          },
          {
            headers: {
              'X-API-Key': apiKey,
              'Content-Type': 'application/json',
            },
          },
        ),
      );

      const matches: ScreeningMatch[] = (response.data.matches || []).map((match: any) => ({
        matchId: match.id,
        matchScore: match.score,
        matchedName: match.name,
        categories: match.categories || [],
        sources: ['Dow Jones'],
        countries: match.countries || [],
        pepLevel: match.pepTier,
        positions: match.titles || [],
      }));

      return {
        matches,
        rawResponse: response.data,
        referenceId: response.data.searchId,
      };
    } catch (error) {
      this.logger.error(`Dow Jones API error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Calculate screening expiry date (typically 12 months)
   */
  private calculateExpiryDate(): Date {
    const expiry = new Date();
    expiry.setFullYear(expiry.getFullYear() + 1);
    return expiry;
  }
}
