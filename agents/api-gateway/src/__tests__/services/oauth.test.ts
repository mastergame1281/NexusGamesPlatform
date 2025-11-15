import { OAuthService } from '../../services/oauth';

jest.mock('axios');

describe('OAuthService', () => {
  let oauthService: OAuthService;

  beforeEach(() => {
    oauthService = new OAuthService();
  });

  describe('getAuthorizationUrl', () => {
    it('should generate authorization URL', () => {
      const url = oauthService.getAuthorizationUrl(
        'http://localhost:3000/callback',
        'openid profile email',
        'random-state'
      );

      expect(url).toContain('response_type=code');
      expect(url).toContain('redirect_uri=');
      expect(url).toContain('scope=');
      expect(url).toContain('state=random-state');
    });

    it('should handle URL without state', () => {
      const url = oauthService.getAuthorizationUrl(
        'http://localhost:3000/callback'
      );

      expect(url).toContain('response_type=code');
      expect(url).not.toContain('state=');
    });
  });

  describe('clearCache', () => {
    it('should clear token cache', () => {
      expect(() => oauthService.clearCache()).not.toThrow();
    });
  });
});
