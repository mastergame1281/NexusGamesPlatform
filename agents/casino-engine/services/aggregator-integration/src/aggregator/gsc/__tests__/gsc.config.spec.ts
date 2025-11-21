import {
  GSC_GAME_TYPE_MAP,
  GSC_PRODUCT_CODE_MAP,
  getProviderByProductCode,
  getProductCodeByProvider
} from '../gsc.config';

describe('GSC Config', () => {
  describe('GSC_GAME_TYPE_MAP', () => {
    it('should map SLOT to slot', () => {
      expect(GSC_GAME_TYPE_MAP['SLOT']).toBe('slot');
    });

    it('should map LIVE_CASINO to live', () => {
      expect(GSC_GAME_TYPE_MAP['LIVE_CASINO']).toBe('live');
    });

    it('should map SPORT_BOOK to sports', () => {
      expect(GSC_GAME_TYPE_MAP['SPORT_BOOK']).toBe('sports');
    });

    it('should map FISHING to fishing', () => {
      expect(GSC_GAME_TYPE_MAP['FISHING']).toBe('fishing');
    });
  });

  describe('GSC_PRODUCT_CODE_MAP', () => {
    it('should have Evolution at code 1002', () => {
      expect(GSC_PRODUCT_CODE_MAP[1002]).toEqual({
        code: 'EVOLUTION',
        name: 'Evolution Gaming'
      });
    });

    it('should have Pragmatic at code 1006', () => {
      expect(GSC_PRODUCT_CODE_MAP[1006]).toEqual({
        code: 'PRAGMATIC',
        name: 'Pragmatic Play'
      });
    });

    it('should have JILI at code 1091', () => {
      expect(GSC_PRODUCT_CODE_MAP[1091]).toEqual({
        code: 'JILI',
        name: 'JILI'
      });
    });
  });

  describe('getProviderByProductCode', () => {
    it('should return provider info for valid code', () => {
      const provider = getProviderByProductCode(1002);
      expect(provider).toBeDefined();
      expect(provider?.code).toBe('EVOLUTION');
      expect(provider?.name).toBe('Evolution Gaming');
    });

    it('should return undefined for invalid code', () => {
      const provider = getProviderByProductCode(9999);
      expect(provider).toBeUndefined();
    });
  });

  describe('getProductCodeByProvider', () => {
    it('should return product code for valid provider', () => {
      const code = getProductCodeByProvider('EVOLUTION');
      expect(code).toBe(1002);
    });

    it('should return product code for PRAGMATIC', () => {
      const code = getProductCodeByProvider('PRAGMATIC');
      expect(code).toBe(1006);
    });

    it('should return undefined for invalid provider', () => {
      const code = getProductCodeByProvider('INVALID');
      expect(code).toBeUndefined();
    });
  });
});
