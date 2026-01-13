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
import { PlayerScreeningData } from './pep-screening.service';

/**
 * Sanctions Screening Service
 * Screens against OFAC, EU, UN, UK sanctions lists
 */
@Injectable()
export class SanctionsScreeningService {
  private readonly logger = new Logger(SanctionsScreeningService.name);
  private readonly provider: string;
  private readonly matchThreshold: number;

  constructor(
    @InjectRepository(ScreeningResult)
    private readonly screeningRepo: Repository<ScreeningResult>,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
  ) {
    this.provider = this.configService.get('compliance.screening.sanctionsProvider', 'mock');
    this.matchThreshold = this.configService.get('compliance.screening.matchScoreThreshold', 0.85);
  }

  /**
   * Screen a player against sanctions lists
   */
  async screenPlayer(
    tenantId: string,
    playerId: string,
    playerData: PlayerScreeningData,
  ): Promise<ScreeningResult> {
    this.logger.log(`Sanctions screening for player ${playerId}`);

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
        const mockResult = await this.mockSanctionsScreening(playerData);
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

      // Determine status - sanctions matches are more serious
      let status: ScreeningStatus;
      if (matches.length === 0) {
        status = ScreeningStatus.CLEAR;
      } else if (highestScore >= this.matchThreshold) {
        // Sanctions matches require immediate review
        status = ScreeningStatus.POTENTIAL_MATCH;
      } else if (highestScore >= 0.7) {
        status = ScreeningStatus.PENDING_REVIEW;
      } else {
        status = ScreeningStatus.CLEAR;
      }

      // Create screening result
      const screening = this.screeningRepo.create({
        tenantId,
        playerId,
        screeningType: ScreeningType.SANCTIONS,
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
          ? ComplianceAuditAction.SANCTIONS_MATCH_FOUND
          : ComplianceAuditAction.SANCTIONS_SCREENING_PERFORMED,
        {
          playerId,
          screeningId: saved.id,
          screeningType: 'SANCTIONS',
          matchFound: matches.length > 0,
          matchScore: highestScore,
          metadata: {
            matchCount: matches.length,
            provider: this.provider,
            sanctionLists: matches.flatMap((m) => m.sanctionLists || []),
          },
        },
      );

      return saved;
    } catch (error) {
      this.logger.error(`Sanctions screening failed: ${error.message}`, error.stack);

      // CRITICAL: Fail closed for sanctions screening
      // If screening fails, mark as pending review - DO NOT clear
      const screening = this.screeningRepo.create({
        tenantId,
        playerId,
        screeningType: ScreeningType.SANCTIONS,
        status: ScreeningStatus.PENDING_REVIEW,
        searchCriteria,
        matches: [],
        highestMatchScore: 0,
        provider: this.provider,
        metadata: { error: error.message, failedClosed: true },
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
        screeningType: ScreeningType.SANCTIONS,
      },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check if player is blocked due to sanctions
   */
  async isBlocked(tenantId: string, playerId: string): Promise<boolean> {
    const latest = await this.getLatestScreening(tenantId, playerId);

    if (!latest) return false;

    return (
      latest.status === ScreeningStatus.CONFIRMED_MATCH ||
      latest.status === ScreeningStatus.POTENTIAL_MATCH
    );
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
   * Mock sanctions screening for development/testing
   */
  private async mockSanctionsScreening(playerData: PlayerScreeningData): Promise<{
    matches: ScreeningMatch[];
    referenceId: string;
  }> {
    await new Promise((resolve) => setTimeout(resolve, 100));

    const referenceId = `MOCK-SANC-${Date.now()}`;

    // Test names that trigger sanctions matches
    const sanctionedNames = ['test sanctioned', 'blocked person', 'sanctioned test'];
    const fullName = `${playerData.firstName} ${playerData.lastName}`.toLowerCase();

    if (sanctionedNames.some((name) => fullName.includes(name))) {
      return {
        referenceId,
        matches: [
          {
            matchId: `MOCK-SANC-MATCH-${Date.now()}`,
            matchScore: 0.95,
            matchedName: `${playerData.firstName} ${playerData.lastName}`,
            categories: ['Sanctions'],
            sources: ['Mock Sanctions Database'],
            countries: [playerData.nationality || 'Unknown'],
            sanctionLists: ['OFAC SDN', 'EU Sanctions'],
            lastUpdated: new Date(),
          },
        ],
      };
    }

    return { matches: [], referenceId };
  }

  /**
   * World-Check sanctions screening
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
            groupId: 'sanctions',
            entityType: 'INDIVIDUAL',
            nameTransposition: true,
            name: `${playerData.firstName} ${playerData.lastName}`,
            dateOfBirth: playerData.dateOfBirth?.toISOString().split('T')[0],
            countryOfResidence: playerData.countryOfResidence,
            categoryFilter: ['SANCTIONS'],
          },
          {
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
          },
        ),
      );

      const matches: ScreeningMatch[] = (response.data.results || [])
        .filter((r: any) => r.categories?.includes('SANCTIONS'))
        .map((result: any) => ({
          matchId: result.matchId,
          matchScore: result.matchStrength / 100,
          matchedName: result.primaryName,
          categories: result.categories || [],
          sources: result.sources || [],
          countries: result.countryLinks || [],
          sanctionLists: result.sanctionsLists || [],
          lastUpdated: result.lastUpdated ? new Date(result.lastUpdated) : undefined,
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
   * Dow Jones sanctions screening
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
            listTypes: ['SANCTIONS'],
          },
          {
            headers: {
              'X-API-Key': apiKey,
              'Content-Type': 'application/json',
            },
          },
        ),
      );

      const matches: ScreeningMatch[] = (response.data.matches || [])
        .filter((m: any) => m.categories?.includes('SANCTIONS'))
        .map((match: any) => ({
          matchId: match.id,
          matchScore: match.score,
          matchedName: match.name,
          categories: match.categories || [],
          sources: ['Dow Jones'],
          countries: match.countries || [],
          sanctionLists: match.sanctionPrograms || [],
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
   * Calculate screening expiry date
   * Sanctions screening should be more frequent (6 months)
   */
  private calculateExpiryDate(): Date {
    const expiry = new Date();
    expiry.setMonth(expiry.getMonth() + 6);
    return expiry;
  }
}
