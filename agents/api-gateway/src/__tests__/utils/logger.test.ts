import { logger } from '../../utils/logger';

describe('Logger', () => {
  beforeEach(() => {
    // Clear any previous logs
    jest.clearAllMocks();
  });

  it('should have info method', () => {
    expect(typeof logger.info).toBe('function');
    expect(() => logger.info('test message')).not.toThrow();
  });

  it('should have error method', () => {
    expect(typeof logger.error).toBe('function');
    expect(() => logger.error('test error')).not.toThrow();
  });

  it('should have warn method', () => {
    expect(typeof logger.warn).toBe('function');
    expect(() => logger.warn('test warning')).not.toThrow();
  });

  it('should have debug method', () => {
    expect(typeof logger.debug).toBe('function');
    expect(() => logger.debug('test debug')).not.toThrow();
  });

  it('should log with metadata', () => {
    expect(() =>
      logger.info('test message', {
        userId: 'user123',
        action: 'test',
      })
    ).not.toThrow();
  });

  it('should log errors with stack traces', () => {
    const error = new Error('Test error');
    expect(() => logger.error('Error occurred', error)).not.toThrow();
  });
});
