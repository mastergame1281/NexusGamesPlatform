import { GscCurrencyService } from '../gsc-currency.service';

describe('GscCurrencyService', () => {
  let service: GscCurrencyService;

  beforeEach(() => {
    service = new GscCurrencyService();
  });

  describe('toGscAmount', () => {
    it('should convert IDR to IDR2 with 1:1000 ratio', () => {
      const result = service.toGscAmount(1000000, 'IDR');
      expect(result).toBe(1000);
    });

    it('should convert VND to VND2 with 1:1000 ratio', () => {
      const result = service.toGscAmount(5000000, 'VND');
      expect(result).toBe(5000);
    });

    it('should not convert USD (no ratio)', () => {
      const result = service.toGscAmount(100, 'USD');
      expect(result).toBe(100);
    });

    it('should not convert EUR (no ratio)', () => {
      const result = service.toGscAmount(50, 'EUR');
      expect(result).toBe(50);
    });
  });

  describe('fromGscAmount', () => {
    it('should convert IDR2 to internal IDR', () => {
      const result = service.fromGscAmount(1000, 'IDR2');
      expect(result).toBe(1000000);
    });

    it('should convert VND2 to internal VND', () => {
      const result = service.fromGscAmount(5000, 'VND2');
      expect(result).toBe(5000000);
    });

    it('should not convert USD (no ratio)', () => {
      const result = service.fromGscAmount(100, 'USD');
      expect(result).toBe(100);
    });
  });

  describe('toGscCurrency', () => {
    it('should convert IDR to IDR2', () => {
      expect(service.toGscCurrency('IDR')).toBe('IDR2');
    });

    it('should convert VND to VND2', () => {
      expect(service.toGscCurrency('VND')).toBe('VND2');
    });

    it('should return USD unchanged', () => {
      expect(service.toGscCurrency('USD')).toBe('USD');
    });

    it('should return EUR unchanged', () => {
      expect(service.toGscCurrency('EUR')).toBe('EUR');
    });
  });

  describe('fromGscCurrency', () => {
    it('should convert IDR2 to IDR', () => {
      expect(service.fromGscCurrency('IDR2')).toBe('IDR');
    });

    it('should convert VND2 to VND', () => {
      expect(service.fromGscCurrency('VND2')).toBe('VND');
    });

    it('should return USD unchanged', () => {
      expect(service.fromGscCurrency('USD')).toBe('USD');
    });
  });

  describe('hasRatio', () => {
    it('should return true for IDR', () => {
      expect(service.hasRatio('IDR')).toBe(true);
    });

    it('should return true for VND', () => {
      expect(service.hasRatio('VND')).toBe(true);
    });

    it('should return false for USD', () => {
      expect(service.hasRatio('USD')).toBe(false);
    });
  });

  describe('getRatio', () => {
    it('should return 1000 for IDR', () => {
      expect(service.getRatio('IDR')).toBe(1000);
    });

    it('should return 1 for USD', () => {
      expect(service.getRatio('USD')).toBe(1);
    });
  });

  describe('round trip conversion', () => {
    it('should maintain value after round trip for IDR', () => {
      const original = 1000000;
      const gscAmount = service.toGscAmount(original, 'IDR');
      const backToInternal = service.fromGscAmount(gscAmount, 'IDR2');
      expect(backToInternal).toBe(original);
    });

    it('should maintain value after round trip for USD', () => {
      const original = 100.50;
      const gscAmount = service.toGscAmount(original, 'USD');
      const backToInternal = service.fromGscAmount(gscAmount, 'USD');
      expect(backToInternal).toBe(original);
    });
  });
});
