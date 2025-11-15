import { ServiceRegistry } from '../../services/service-registry';

jest.mock('axios');

describe('ServiceRegistry', () => {
  let registry: ServiceRegistry;

  beforeEach(() => {
    registry = new ServiceRegistry();
  });

  describe('initialize', () => {
    it('should initialize successfully', async () => {
      await expect(registry.initialize()).resolves.not.toThrow();
    });
  });

  describe('getService', () => {
    beforeEach(async () => {
      await registry.initialize();
    });

    it('should return a service', async () => {
      const service = await registry.getService('analytics');
      expect(service).toBeDefined();
      if (service) {
        expect(service).toHaveProperty('id');
        expect(service).toHaveProperty('name');
        expect(service).toHaveProperty('address');
        expect(service).toHaveProperty('port');
      }
    });

    it('should return null for unknown service', async () => {
      const service = await registry.getService('unknown-service');
      expect(service).toBeNull();
    });
  });

  describe('getAllServices', () => {
    beforeEach(async () => {
      await registry.initialize();
    });

    it('should return all instances of a service', async () => {
      const services = await registry.getAllServices('analytics');
      expect(Array.isArray(services)).toBe(true);
    });

    it('should return empty array for unknown service', async () => {
      const services = await registry.getAllServices('unknown');
      expect(services).toEqual([]);
    });
  });

  describe('isHealthy', () => {
    it('should return health status', async () => {
      const isHealthy = await registry.isHealthy();
      expect(typeof isHealthy).toBe('boolean');
    });
  });

  describe('deregister', () => {
    it('should deregister gracefully', async () => {
      await registry.initialize();
      await expect(registry.deregister()).resolves.not.toThrow();
    });
  });
});
