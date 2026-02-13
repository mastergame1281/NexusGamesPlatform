import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Odds, OddsStatus } from './entities/odds.entity';
import { OddsHistory } from './entities/odds-history.entity';
import { CreateOddsDto } from './dto/create-odds.dto';
import { UpdateOddsDto } from './dto/update-odds.dto';
import { BulkUpdateOddsDto, BulkOddsItem } from './dto/bulk-update-odds.dto';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';

export type OddsFormat = 'decimal' | 'fractional' | 'american';

export interface FormattedOdds {
  decimal: number;
  fractional: string;
  american: string;
  probability: number;
}

@Injectable()
export class OddsService {
  private readonly logger = new Logger(OddsService.name);
  private readonly maxPriceChangePercent: number;
  private readonly minOddsValue: number;
  private readonly maxOddsValue: number;

  constructor(
    @InjectRepository(Odds)
    private readonly oddsRepo: Repository<Odds>,
    @InjectRepository(OddsHistory)
    private readonly historyRepo: Repository<OddsHistory>,
    private readonly kafkaService: KafkaService,
    private readonly configService: ConfigService,
  ) {
    this.maxPriceChangePercent = parseFloat(
      this.configService.get('ODDS_MAX_PRICE_CHANGE', '50.0'),
    );
    this.minOddsValue = parseFloat(
      this.configService.get('ODDS_MIN_VALUE', '1.01'),
    );
    this.maxOddsValue = parseFloat(
      this.configService.get('ODDS_MAX_VALUE', '1000.0'),
    );
  }

  async create(tenantId: string, dto: CreateOddsDto): Promise<Odds> {
    this.validateOddsValue(dto.odds_value);

    const odds = this.oddsRepo.create({
      ...dto,
      tenant_id: tenantId,
      probability:
        dto.probability ?? this.calculateProbability(dto.odds_value),
    });

    const saved = await this.oddsRepo.save(odds);
    this.logger.log(
      `[${tenantId}] Created odds: ${saved.selection} @ ${saved.odds_value} (${saved.id})`,
    );
    return saved;
  }

  async findByMarket(tenantId: string, marketId: string): Promise<Odds[]> {
    return this.oddsRepo.find({
      where: { market_id: marketId, tenant_id: tenantId },
      order: { selection: 'ASC' },
    });
  }

  async findByEvent(tenantId: string, eventId: string): Promise<Odds[]> {
    return this.oddsRepo
      .createQueryBuilder('odds')
      .leftJoinAndSelect('odds.market', 'market')
      .where('market.event_id = :eventId', { eventId })
      .andWhere('odds.tenant_id = :tenantId', { tenantId })
      .orderBy('market.sort_order', 'ASC')
      .addOrderBy('odds.selection', 'ASC')
      .getMany();
  }

  async findOne(tenantId: string, id: string): Promise<Odds> {
    const odds = await this.oddsRepo.findOne({
      where: { id, tenant_id: tenantId },
      relations: ['market'],
    });
    if (!odds) {
      throw new NotFoundException(`Odds with id '${id}' not found`);
    }
    return odds;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateOddsDto,
    changedBy?: string,
  ): Promise<Odds> {
    const odds = await this.findOne(tenantId, id);

    if (dto.odds_value !== undefined) {
      this.validateOddsValue(dto.odds_value);

      // Check for large price movement
      const priceChange = this.calculatePriceChangePercent(
        Number(odds.odds_value),
        dto.odds_value,
      );

      if (priceChange > this.maxPriceChangePercent) {
        this.logger.warn(
          `[${tenantId}] Large price movement detected for odds ${id}: ${priceChange.toFixed(1)}% (${odds.odds_value} -> ${dto.odds_value})`,
        );
      }

      // Record history
      await this.recordHistory(
        odds.id,
        Number(odds.odds_value),
        dto.odds_value,
        dto.reason || 'Manual update',
        changedBy || 'system',
      );

      odds.previous_odds = odds.odds_value;
      odds.odds_value = dto.odds_value;
      odds.probability =
        dto.probability ?? this.calculateProbability(dto.odds_value);

      // Publish odds update event
      await this.kafkaService.publishOddsUpdated({
        marketId: odds.market_id,
        selection: odds.selection,
        oldOdds: Number(odds.previous_odds),
        newOdds: dto.odds_value,
        tenantId,
      });
    }

    if (dto.status !== undefined) {
      odds.status = dto.status;

      if (dto.status === OddsStatus.SUSPENDED) {
        await this.kafkaService.publishOddsSuspended({
          marketId: odds.market_id,
          reason: dto.reason || 'Odds suspended',
          tenantId,
        });
      }
    }

    const updated = await this.oddsRepo.save(odds);
    this.logger.log(
      `[${tenantId}] Updated odds: ${updated.selection} @ ${updated.odds_value} (${updated.id})`,
    );
    return updated;
  }

  async bulkUpdate(
    tenantId: string,
    dto: BulkUpdateOddsDto,
  ): Promise<{ updated: number; errors: string[] }> {
    let updated = 0;
    const errors: string[] = [];

    for (const item of dto.items) {
      try {
        await this.updateByOddsId(tenantId, item, dto.reason, dto.source);
        updated++;
      } catch (error) {
        const msg = `Failed to update odds ${item.odds_id}: ${(error as Error).message}`;
        errors.push(msg);
        this.logger.warn(`[${tenantId}] ${msg}`);
      }
    }

    if (updated > 0) {
      await this.kafkaService.publish(
        KafkaTopics.ODDS_BULK_UPDATED,
        {
          count: updated,
          source: dto.source || 'manual',
          tenantId,
        },
        tenantId,
      );
    }

    this.logger.log(
      `[${tenantId}] Bulk update completed: ${updated} updated, ${errors.length} errors`,
    );

    return { updated, errors };
  }

  private async updateByOddsId(
    tenantId: string,
    item: BulkOddsItem,
    reason?: string,
    source?: string,
  ): Promise<void> {
    const odds = await this.oddsRepo.findOne({
      where: { id: item.odds_id, tenant_id: tenantId },
    });

    if (!odds) {
      throw new NotFoundException(
        `Odds with id '${item.odds_id}' not found`,
      );
    }

    this.validateOddsValue(item.odds_value);

    await this.recordHistory(
      odds.id,
      Number(odds.odds_value),
      item.odds_value,
      reason || 'Bulk update',
      source || 'system',
    );

    odds.previous_odds = odds.odds_value;
    odds.odds_value = item.odds_value;
    odds.probability =
      item.probability ?? this.calculateProbability(item.odds_value);

    await this.oddsRepo.save(odds);
  }

  async getMovements(
    tenantId: string,
    marketId: string,
    limit = 50,
  ): Promise<OddsHistory[]> {
    // Verify market belongs to tenant via odds
    const odds = await this.oddsRepo.find({
      where: { market_id: marketId, tenant_id: tenantId },
      select: ['id'],
    });

    if (odds.length === 0) {
      throw new NotFoundException(
        `No odds found for market '${marketId}'`,
      );
    }

    const oddsIds = odds.map((o) => o.id);

    return this.historyRepo.find({
      where: { odds_id: In(oddsIds) },
      relations: ['odds'],
      order: { changed_at: 'DESC' },
      take: limit,
    });
  }

  async suspendByMarket(
    tenantId: string,
    marketId: string,
    reason: string,
  ): Promise<number> {
    const result = await this.oddsRepo.update(
      {
        market_id: marketId,
        tenant_id: tenantId,
        status: OddsStatus.ACTIVE,
      },
      { status: OddsStatus.SUSPENDED },
    );

    if (result.affected && result.affected > 0) {
      await this.kafkaService.publishOddsSuspended({
        marketId,
        reason,
        tenantId,
      });
    }

    this.logger.log(
      `[${tenantId}] Suspended ${result.affected} odds for market ${marketId}: ${reason}`,
    );
    return result.affected || 0;
  }

  async resumeByMarket(
    tenantId: string,
    marketId: string,
  ): Promise<number> {
    const result = await this.oddsRepo.update(
      {
        market_id: marketId,
        tenant_id: tenantId,
        status: OddsStatus.SUSPENDED,
      },
      { status: OddsStatus.ACTIVE },
    );

    this.logger.log(
      `[${tenantId}] Resumed ${result.affected} odds for market ${marketId}`,
    );
    return result.affected || 0;
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const odds = await this.findOne(tenantId, id);
    await this.oddsRepo.remove(odds);
    this.logger.log(`[${tenantId}] Deleted odds: ${id}`);
  }

  // --- Odds Format Conversion ---

  formatOdds(decimalOdds: number): FormattedOdds {
    return {
      decimal: Math.round(decimalOdds * 10000) / 10000,
      fractional: this.decimalToFractional(decimalOdds),
      american: this.decimalToAmerican(decimalOdds),
      probability: this.calculateProbability(decimalOdds),
    };
  }

  decimalToFractional(decimal: number): string {
    const numerator = decimal - 1;
    // Find nearest common fraction
    const precision = 100;
    let bestNum = Math.round(numerator * precision);
    let bestDen = precision;
    const gcdVal = this.gcd(bestNum, bestDen);
    bestNum = bestNum / gcdVal;
    bestDen = bestDen / gcdVal;
    return `${bestNum}/${bestDen}`;
  }

  decimalToAmerican(decimal: number): string {
    if (decimal >= 2.0) {
      return `+${Math.round((decimal - 1) * 100)}`;
    } else {
      return `${Math.round(-100 / (decimal - 1))}`;
    }
  }

  americanToDecimal(american: number): number {
    if (american > 0) {
      return american / 100 + 1;
    } else {
      return 100 / Math.abs(american) + 1;
    }
  }

  fractionalToDecimal(numerator: number, denominator: number): number {
    return numerator / denominator + 1;
  }

  calculateProbability(decimalOdds: number): number {
    if (decimalOdds <= 0) return 0;
    return Math.round((1 / decimalOdds) * 1000000) / 1000000;
  }

  // --- Margin Calculation ---

  calculateMargin(oddsValues: number[]): number {
    if (oddsValues.length === 0) return 0;
    const totalProbability = oddsValues.reduce(
      (sum, odds) => sum + 1 / odds,
      0,
    );
    return Math.round((totalProbability - 1) * 10000) / 100; // percentage
  }

  applyMargin(
    fairOdds: number[],
    marginPercent: number,
  ): number[] {
    const totalFairProb = fairOdds.reduce(
      (sum, odds) => sum + 1 / odds,
      0,
    );
    const targetTotal = 1 + marginPercent / 100;
    const scaleFactor = targetTotal / totalFairProb;

    return fairOdds.map((odds) => {
      const adjustedProb = (1 / odds) * scaleFactor;
      return Math.round((1 / adjustedProb) * 10000) / 10000;
    });
  }

  removeFairMargin(oddsValues: number[]): number[] {
    const totalProb = oddsValues.reduce(
      (sum, odds) => sum + 1 / odds,
      0,
    );

    return oddsValues.map((odds) => {
      const fairProb = (1 / odds) / totalProb;
      return Math.round((1 / fairProb) * 10000) / 10000;
    });
  }

  // --- Private Helpers ---

  private validateOddsValue(value: number): void {
    if (value < this.minOddsValue) {
      throw new BadRequestException(
        `Odds value must be at least ${this.minOddsValue}`,
      );
    }
    if (value > this.maxOddsValue) {
      throw new BadRequestException(
        `Odds value must be at most ${this.maxOddsValue}`,
      );
    }
  }

  private calculatePriceChangePercent(
    oldValue: number,
    newValue: number,
  ): number {
    if (oldValue === 0) return 100;
    return Math.abs(((newValue - oldValue) / oldValue) * 100);
  }

  private async recordHistory(
    oddsId: string,
    oldValue: number,
    newValue: number,
    reason: string,
    changedBy: string,
  ): Promise<void> {
    const history = this.historyRepo.create({
      odds_id: oddsId,
      old_value: oldValue,
      new_value: newValue,
      reason,
      changed_by: changedBy,
      changed_at: new Date(),
    });
    await this.historyRepo.save(history);
  }

  private gcd(a: number, b: number): number {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) {
      const t = b;
      b = a % b;
      a = t;
    }
    return a;
  }
}
