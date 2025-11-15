import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlayerService } from '../../src/modules/player/player.service';
import { Player } from '../../src/modules/player/entities/player.entity';

describe('PlayerService', () => {
  let service: PlayerService;
  let repo: Repository<Player>;

  const mockPlayer = {
    id: '1',
    email: 'test@example.com',
    username: 'testuser',
    firstName: 'John',
    lastName: 'Doe',
    tenantId: 'test',
  };

  const mockRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlayerService,
        {
          provide: getRepositoryToken(Player),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<PlayerService>(PlayerService);
    repo = module.get<Repository<Player>>(getRepositoryToken(Player));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findOne', () => {
    it('should return a player', async () => {
      mockRepository.findOne.mockResolvedValue(mockPlayer);

      const result = await service.findOne('1');

      expect(result).toEqual(mockPlayer);
      expect(repo.findOne).toHaveBeenCalledWith({ where: { id: '1' } });
    });

    it('should throw NotFoundException if player not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne('999')).rejects.toThrow();
    });
  });

  describe('findByEmail', () => {
    it('should return a player by email', async () => {
      mockRepository.findOne.mockResolvedValue(mockPlayer);

      const result = await service.findByEmail('test@example.com');

      expect(result).toEqual(mockPlayer);
    });
  });
});
