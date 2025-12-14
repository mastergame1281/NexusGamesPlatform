import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { v4 as uuidv4 } from 'uuid';
import { firstValueFrom, timeout, catchError } from 'rxjs';
import {
  NationalRegistryProvider,
  PlayerRegistryData,
  RegistryCheckResult,
  ExclusionReportData,
  RegistryReportResult,
} from '../interfaces/national-registry.interface';

/**
 * GAMSTOP API Provider
 * Real integration with GAMSTOP API
 *
 * IMPORTANT: This is a placeholder implementation.
 * Real GAMSTOP API integration requires:
 * 1. GAMSTOP operator account and credentials
 * 2. API documentation from GAMSTOP
 * 3. Certification process
 * 4. Production API endpoints
 *
 * GLI-19 §2.6 National Self-Exclusion Registry Integration
 */
@Injectable()
export class GamstopApiProvider implements NationalRegistryProvider {
  private readonly logger = new Logger(GamstopApiProvider.name);
  readonly name = 'GAMSTOP';
  readonly country = 'GB';

  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly apiTimeout: number;

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
  ) {
    this.apiUrl = this.configService.get<string>(
      'GAMSTOP_API_URL',
      'https://api.gamstop.co.uk/v1',
    );
    this.apiKey = this.configService.get<string>('GAMSTOP_API_KEY', '');
    this.apiTimeout = this.configService.get<number>('GAMSTOP_TIMEOUT', 5000);
  }

  async checkExclusion(
    playerData: PlayerRegistryData,
  ): Promise<RegistryCheckResult> {
    this.logger.log(
      `Checking GAMSTOP exclusion for ${playerData.email} (${playerData.firstName} ${playerData.lastName})`,
    );

    try {
      // Prepare request payload according to GAMSTOP API spec
      const requestPayload = {
        first_name: playerData.firstName,
        last_name: playerData.lastName,
        date_of_birth: this.formatDate(playerData.dateOfBirth),
        postcode: playerData.postcode,
        email: playerData.email,
      };

      // Make API request
      const response = await firstValueFrom(
        this.httpService
          .post(`${this.apiUrl}/check`, requestPayload, {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
          })
          .pipe(
            timeout(this.apiTimeout),
            catchError((error) => {
              this.logger.error(
                `GAMSTOP API error: ${error.message}`,
                error.stack,
              );
              throw error;
            }),
          ),
      );

      // Parse response according to GAMSTOP API spec
      const apiResult = response.data;

      const result: RegistryCheckResult = {
        registry: this.name,
        isExcluded: apiResult.excluded === true,
        exclusionEndDate: apiResult.exclusion_end_date
          ? new Date(apiResult.exclusion_end_date)
          : null,
        checkedAt: new Date(),
        checkId: apiResult.check_id || uuidv4(),
        matchConfidence: apiResult.match_confidence || 100,
      };

      if (result.isExcluded) {
        this.logger.warn(
          `Player ${playerData.email} is EXCLUDED from GAMSTOP`,
        );
      } else {
        this.logger.log(
          `Player ${playerData.email} is NOT excluded from GAMSTOP`,
        );
      }

      return result;
    } catch (error) {
      this.logger.error(
        `Failed to check GAMSTOP exclusion for ${playerData.email}`,
        error.stack,
      );

      // Return error result
      return {
        registry: this.name,
        isExcluded: false,
        checkedAt: new Date(),
        checkId: `error-${uuidv4()}`,
        errorMessage: error.message || 'GAMSTOP API error',
      };
    }
  }

  async reportExclusion(
    playerData: PlayerRegistryData,
    exclusionData: ExclusionReportData,
  ): Promise<RegistryReportResult> {
    this.logger.log(
      `Reporting self-exclusion to GAMSTOP for ${playerData.email}`,
    );

    try {
      // Prepare request payload
      const requestPayload = {
        first_name: playerData.firstName,
        last_name: playerData.lastName,
        date_of_birth: this.formatDate(playerData.dateOfBirth),
        postcode: playerData.postcode,
        email: playerData.email,
        exclusion_duration: exclusionData.duration,
        start_date: this.formatDate(exclusionData.startDate),
        end_date: exclusionData.endDate
          ? this.formatDate(exclusionData.endDate)
          : null,
        reason: exclusionData.reason || 'SELF_EXCLUSION',
      };

      // Make API request
      const response = await firstValueFrom(
        this.httpService
          .post(`${this.apiUrl}/report`, requestPayload, {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
          })
          .pipe(
            timeout(this.apiTimeout),
            catchError((error) => {
              this.logger.error(
                `GAMSTOP report API error: ${error.message}`,
                error.stack,
              );
              throw error;
            }),
          ),
      );

      const apiResult = response.data;

      return {
        success: apiResult.success === true,
        reportId: apiResult.report_id,
        reportedAt: new Date(),
      };
    } catch (error) {
      this.logger.error(
        `Failed to report exclusion to GAMSTOP for ${playerData.email}`,
        error.stack,
      );

      return {
        success: false,
        errorMessage: error.message || 'GAMSTOP report API error',
      };
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get(`${this.apiUrl}/health`, {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
            },
          })
          .pipe(
            timeout(this.apiTimeout),
            catchError((error) => {
              this.logger.error(`GAMSTOP health check failed: ${error.message}`);
              throw error;
            }),
          ),
      );

      return response.status === 200;
    } catch (error) {
      this.logger.error('GAMSTOP health check failed', error.stack);
      return false;
    }
  }

  private formatDate(date: Date): string {
    // Format date as YYYY-MM-DD (ISO 8601)
    return date.toISOString().split('T')[0];
  }
}
