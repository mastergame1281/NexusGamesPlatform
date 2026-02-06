import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Market, MarketStatus } from './entities/market.entity';
import { CreateMarketDto } from './dto/create-market.dto';
import { UpdateMarketDto } from './dto/update-market.dto';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';

@Injectable()
export class MarketsService {
  private readonly logger = new Logger(MarketsService.name);

  constructor(
    @InjectRepository(Market)
    private readonly marketRepo: Repository<Market>,
    private readonly kafkaService: KafkaService,
  ) {}

  async create(tenantId: string, dto: CreateMarketDto): Promise<Market> {
    const market = this.marketRepo.create({
      ...dto,
      tenant_id: tenantId,
    });
    const saved = await this.marketRepo.save(market);
    this.logger.log(
      `[${tenantId}] Created market: ${saved.name} (${saved.id}) for event ${saved.event_id}`,
    );

    await this.kafkaService.publish(
      KafkaTopics.MARKET_OPENED,
      {
        marketId: saved.id,
        eventId: saved.event_id,
        marketType: saved.market_type,
        tenantId,
      },
      saved.id,
    );

    return saved;
  }

  async findByEvent(
    tenantId: string,
    eventId: string,
  ): Promise<Market[]> {
    return this.marketRepo.find({
      where: { event_id: eventId, tenant_id: tenantId },
      relations: ['odds'],
      order: { sort_order: 'ASC', name: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<Market> {
    const market = await this.marketRepo.findOne({
      where: { id, tenant_id: tenantId },
      relations: ['odds', 'event'],
    });
    if (!market) {
      throw new NotFoundException(`Market with id '${id}' not found`);
    }
    return market;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateMarketDto,
  ): Promise<Market> {
    const market = await this.findOne(tenantId, id);
    const previousStatus = market.status;

    Object.assign(market, dto);
    const updated = await this.marketRepo.save(market);

    // Publish status change events
    if (dto.status && dto.status !== previousStatus) {
      if (dto.status === MarketStatus.SUSPENDED) {
        await this.kafkaService.publish(
          KafkaTopics.MARKET_SUSPENDED,
          { marketId: updated.id, tenantId },
          updated.id,
        );
      }
    }

    this.logger.log(
      `[${tenantId}] Updated market: ${updated.id} (status: ${updated.status})`,
    );
    return updated;
  }

  async suspend(tenantId: string, id: string): Promise<Market> {
    return this.update(tenantId, id, {
      status: MarketStatus.SUSPENDED,
    } as UpdateMarketDto);
  }

  async resume(tenantId: string, id: string): Promise<Market> {
    const market = await this.findOne(tenantId, id);
    if (market.status !== MarketStatus.SUSPENDED) {
      throw new BadRequestException('Market is not suspended');
    }
    return this.update(tenantId, id, {
      status: MarketStatus.OPEN,
    } as UpdateMarketDto);
  }

  async settle(
    tenantId: string,
    id: string,
    winningSelection: string,
  ): Promise<Market> {
    const market = await this.findOne(tenantId, id);

    if (market.status === MarketStatus.SETTLED) {
      throw new BadRequestException('Market is already settled');
    }

    market.status = MarketStatus.SETTLED;
    market.winning_selection = winningSelection;
    const updated = await this.marketRepo.save(market);

    await this.kafkaService.publishMarketSettled({
      marketId: updated.id,
      winningSelection,
      tenantId,
    });

    this.logger.log(
      `[${tenantId}] Settled market: ${updated.id} (winner: ${winningSelection})`,
    );
    return updated;
  }

  async suspendByEvent(tenantId: string, eventId: string): Promise<number> {
    const result = await this.marketRepo.update(
      { event_id: eventId, tenant_id: tenantId, status: MarketStatus.OPEN },
      { status: MarketStatus.SUSPENDED },
    );
    this.logger.log(
      `[${tenantId}] Suspended ${result.affected} markets for event ${eventId}`,
    );
    return result.affected || 0;
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const market = await this.findOne(tenantId, id);

    if (market.status === MarketStatus.SETTLED) {
      throw new BadRequestException('Cannot delete settled markets');
    }

    await this.marketRepo.remove(market);
    this.logger.log(`[${tenantId}] Deleted market: ${id}`);
  }
}
