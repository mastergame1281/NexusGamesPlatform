import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Event, EventStatus } from './entities/event.entity';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectRepository(Event)
    private readonly eventRepo: Repository<Event>,
    private readonly kafkaService: KafkaService,
  ) {}

  async create(tenantId: string, dto: CreateEventDto): Promise<Event> {
    const event = this.eventRepo.create({
      ...dto,
      tenant_id: tenantId,
    });
    const saved = await this.eventRepo.save(event);
    this.logger.log(
      `[${tenantId}] Created event: ${saved.home_team} vs ${saved.away_team} (${saved.id})`,
    );

    await this.kafkaService.publish(
      KafkaTopics.EVENT_CREATED,
      {
        eventId: saved.id,
        homeTeam: saved.home_team,
        awayTeam: saved.away_team,
        startTime: saved.start_time,
        tenantId,
      },
      saved.id,
    );

    return saved;
  }

  async findAll(
    tenantId: string,
    options: {
      leagueId?: string;
      status?: EventStatus;
      fromDate?: string;
      toDate?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ data: Event[]; total: number }> {
    const qb = this.eventRepo
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.league', 'league')
      .leftJoinAndSelect('league.sport', 'sport')
      .where('event.tenant_id = :tenantId', { tenantId });

    if (options.leagueId) {
      qb.andWhere('event.league_id = :leagueId', {
        leagueId: options.leagueId,
      });
    }

    if (options.status) {
      qb.andWhere('event.status = :status', { status: options.status });
    }

    if (options.fromDate) {
      qb.andWhere('event.start_time >= :fromDate', {
        fromDate: options.fromDate,
      });
    }

    if (options.toDate) {
      qb.andWhere('event.start_time <= :toDate', {
        toDate: options.toDate,
      });
    }

    qb.orderBy('event.start_time', 'ASC');

    const total = await qb.getCount();
    qb.skip(options.offset || 0).take(options.limit || 50);

    const data = await qb.getMany();
    return { data, total };
  }

  async findOne(tenantId: string, id: string): Promise<Event> {
    const event = await this.eventRepo.findOne({
      where: { id, tenant_id: tenantId },
      relations: ['league', 'league.sport', 'markets', 'markets.odds'],
    });
    if (!event) {
      throw new NotFoundException(`Event with id '${id}' not found`);
    }
    return event;
  }

  async findLive(tenantId: string): Promise<Event[]> {
    return this.eventRepo.find({
      where: {
        tenant_id: tenantId,
        status: EventStatus.LIVE,
      },
      relations: ['league', 'league.sport', 'markets', 'markets.odds'],
      order: { start_time: 'ASC' },
    });
  }

  async findUpcoming(
    tenantId: string,
    hours = 24,
  ): Promise<Event[]> {
    const now = new Date();
    const future = new Date(now.getTime() + hours * 60 * 60 * 1000);

    return this.eventRepo.find({
      where: {
        tenant_id: tenantId,
        status: EventStatus.SCHEDULED,
        start_time: MoreThanOrEqual(now) as unknown as Date,
      },
      relations: ['league', 'league.sport'],
      order: { start_time: 'ASC' },
    });
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateEventDto,
  ): Promise<Event> {
    const event = await this.findOne(tenantId, id);
    const previousStatus = event.status;

    Object.assign(event, dto);
    const updated = await this.eventRepo.save(event);

    // Publish status change events
    if (dto.status && dto.status !== previousStatus) {
      if (dto.status === EventStatus.LIVE) {
        await this.kafkaService.publishEventStarted({
          eventId: updated.id,
          tenantId,
        });
      } else if (dto.status === EventStatus.FINISHED) {
        await this.kafkaService.publishEventCompleted({
          eventId: updated.id,
          result: updated.result || {},
          tenantId,
        });
      }
    }

    this.logger.log(
      `[${tenantId}] Updated event: ${updated.id} (status: ${updated.status})`,
    );
    return updated;
  }

  async updateStatus(
    tenantId: string,
    id: string,
    status: EventStatus,
  ): Promise<Event> {
    return this.update(tenantId, id, { status } as UpdateEventDto);
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const event = await this.findOne(tenantId, id);

    if (
      event.status === EventStatus.LIVE ||
      event.status === EventStatus.FINISHED
    ) {
      throw new BadRequestException(
        'Cannot delete events that are live or finished',
      );
    }

    await this.eventRepo.remove(event);
    this.logger.log(`[${tenantId}] Deleted event: ${id}`);
  }
}
