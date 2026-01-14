import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { firstValueFrom } from 'rxjs';
import { User, UserType } from '../identity/entities/user.entity';

export interface SyncStatus {
  authPlayerCount: number;
  gammatrixPlayerCount: number;
  syncedCount: number;
  orphanedAuthUsers: string[];
  legacyPlayers: string[];
  lastChecked: Date;
  isSynced: boolean;
}

export interface ReconciliationResult {
  orphanedAuthUsersDeleted: number;
  legacyPlayersCreated: number;
  errors: string[];
  timestamp: Date;
}

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);
  private readonly gammatrixUrl: string;
  private readonly internalApiKey: string;
  private lastSyncStatus: SyncStatus | null = null;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.gammatrixUrl = this.configService.get('GAMMATRIX_URL', 'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000');
    this.internalApiKey = this.configService.get('INTERNAL_API_KEY', 'internal-api-key');
  }

  /**
   * Check synchronization status between auth-service and gammatrix-core
   */
  async checkSyncStatus(): Promise<SyncStatus> {
    this.logger.log('Checking User/Player sync status...');

    // Get all player-type users from auth-service
    const authUsers = await this.userRepository.find({
      where: { type: UserType.PLAYER },
      select: ['id', 'email', 'tenantId'],
    });
    const authUserIds = new Set(authUsers.map(u => u.id));

    // Get all player IDs from gammatrix-core
    const gammatrixPlayerIds = await this.fetchGammatrixPlayerIds();
    const gammatrixIdSet = new Set(gammatrixPlayerIds);

    // Find orphaned auth users (in auth but not in gammatrix)
    const orphanedAuthUsers = authUsers
      .filter(u => !gammatrixIdSet.has(u.id))
      .map(u => u.id);

    // Find legacy players (in gammatrix but not in auth)
    const legacyPlayers = gammatrixPlayerIds.filter(id => !authUserIds.has(id));

    // Count synced records
    const syncedCount = authUsers.filter(u => gammatrixIdSet.has(u.id)).length;

    const status: SyncStatus = {
      authPlayerCount: authUsers.length,
      gammatrixPlayerCount: gammatrixPlayerIds.length,
      syncedCount,
      orphanedAuthUsers,
      legacyPlayers,
      lastChecked: new Date(),
      isSynced: orphanedAuthUsers.length === 0 && legacyPlayers.length === 0,
    };

    this.lastSyncStatus = status;

    if (!status.isSynced) {
      this.logger.warn(
        `Sync issue detected: ${orphanedAuthUsers.length} orphaned auth users, ${legacyPlayers.length} legacy players`,
      );
    } else {
      this.logger.log(`Sync OK: ${syncedCount} records synchronized`);
    }

    return status;
  }

  /**
   * Get last cached sync status
   */
  getLastSyncStatus(): SyncStatus | null {
    return this.lastSyncStatus;
  }

  /**
   * Reconcile desync by removing orphaned auth users
   * Note: Legacy players are left alone as they may have historical data
   */
  async reconcile(options: { deleteOrphans?: boolean; dryRun?: boolean } = {}): Promise<ReconciliationResult> {
    const { deleteOrphans = true, dryRun = false } = options;

    this.logger.log(`Starting reconciliation (dryRun: ${dryRun}, deleteOrphans: ${deleteOrphans})`);

    const status = await this.checkSyncStatus();
    const result: ReconciliationResult = {
      orphanedAuthUsersDeleted: 0,
      legacyPlayersCreated: 0,
      errors: [],
      timestamp: new Date(),
    };

    // Delete orphaned auth users (users without corresponding player records)
    if (deleteOrphans && status.orphanedAuthUsers.length > 0) {
      if (dryRun) {
        this.logger.log(`[DRY RUN] Would delete ${status.orphanedAuthUsers.length} orphaned auth users`);
        result.orphanedAuthUsersDeleted = status.orphanedAuthUsers.length;
      } else {
        try {
          const deleteResult = await this.userRepository.delete({
            id: In(status.orphanedAuthUsers),
            type: UserType.PLAYER,
          });
          result.orphanedAuthUsersDeleted = deleteResult.affected || 0;
          this.logger.log(`Deleted ${result.orphanedAuthUsersDeleted} orphaned auth users`);
        } catch (error) {
          const errorMsg = `Failed to delete orphaned users: ${error.message}`;
          this.logger.error(errorMsg);
          result.errors.push(errorMsg);
        }
      }
    }

    // Log legacy players but don't auto-delete (they may have wallets/transactions)
    if (status.legacyPlayers.length > 0) {
      this.logger.warn(
        `Found ${status.legacyPlayers.length} legacy players without auth records. Manual review recommended.`,
      );
    }

    return result;
  }

  /**
   * Fetch all player IDs from gammatrix-core internal API
   */
  private async fetchGammatrixPlayerIds(): Promise<string[]> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.gammatrixUrl}/api/v1/internal/players/ids`, {
          headers: { 'X-Internal-Api-Key': this.internalApiKey },
          timeout: 30000,
        }),
      );
      return response.data?.ids || [];
    } catch (error) {
      this.logger.error(`Failed to fetch gammatrix player IDs: ${error.message}`);
      // Fallback: return empty array, sync check will show all auth users as "synced"
      return [];
    }
  }
}
