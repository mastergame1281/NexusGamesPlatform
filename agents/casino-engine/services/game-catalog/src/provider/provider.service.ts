import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Provider } from './provider.entity';

@Injectable()
export class ProviderService {
  private readonly logger = new Logger(ProviderService.name);

  constructor(
    @InjectRepository(Provider)
    private readonly providerRepository: Repository<Provider>
  ) {}

  async findAll(): Promise<Provider[]> {
    return this.providerRepository.find({
      where: { status: 'active' },
      order: { name: 'ASC' }
    });
  }

  async findById(id: string): Promise<Provider> {
    const provider = await this.providerRepository.findOne({ where: { id } });
    if (!provider) {
      throw new NotFoundException(`Provider ${id} not found`);
    }
    return provider;
  }

  async findByCode(code: string): Promise<Provider> {
    const provider = await this.providerRepository.findOne({ where: { code } });
    if (!provider) {
      throw new NotFoundException(`Provider with code ${code} not found`);
    }
    return provider;
  }

  async getProviderStats(): Promise<{ total: number; active: number; inactive: number }> {
    const [active, total] = await Promise.all([
      this.providerRepository.count({ where: { status: 'active' } }),
      this.providerRepository.count()
    ]);

    return {
      total,
      active,
      inactive: total - active
    };
  }
}
