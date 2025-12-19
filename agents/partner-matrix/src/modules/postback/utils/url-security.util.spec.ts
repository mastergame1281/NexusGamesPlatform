import { isUrlSafe, maskSecret } from './url-security.util';

describe('URLSecurityUtil', () => {
  describe('isUrlSafe', () => {
    it('should allow valid HTTPS URLs', () => {
      expect(isUrlSafe('https://example.com/postback')).toBe(true);
      expect(isUrlSafe('https://tracking.affiliate-partner.com/track')).toBe(true);
    });

    it('should allow HTTP URLs in non-production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';
      expect(isUrlSafe('http://example.com/postback')).toBe(true);
      process.env.NODE_ENV = originalEnv;
    });

    it('should block HTTP URLs in production', () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';
      expect(isUrlSafe('http://example.com/postback')).toBe(false);
      process.env.NODE_ENV = originalEnv;
    });

    it('should block localhost', () => {
      expect(isUrlSafe('http://localhost:3000/postback')).toBe(false);
      expect(isUrlSafe('https://localhost/postback')).toBe(false);
    });

    it('should block loopback IP (127.x)', () => {
      expect(isUrlSafe('http://127.0.0.1:3000/postback')).toBe(false);
      expect(isUrlSafe('https://127.0.0.1/postback')).toBe(false);
      expect(isUrlSafe('http://127.1.1.1/postback')).toBe(false);
    });

    it('should block private IP range 10.x', () => {
      expect(isUrlSafe('http://10.0.0.1/postback')).toBe(false);
      expect(isUrlSafe('https://10.10.10.10/postback')).toBe(false);
      expect(isUrlSafe('http://10.255.255.255/postback')).toBe(false);
    });

    it('should block private IP range 172.16-31.x', () => {
      expect(isUrlSafe('http://172.16.0.1/postback')).toBe(false);
      expect(isUrlSafe('https://172.20.10.5/postback')).toBe(false);
      expect(isUrlSafe('http://172.31.255.255/postback')).toBe(false);
    });

    it('should allow 172.x outside private range', () => {
      expect(isUrlSafe('https://172.15.0.1/postback')).toBe(true);
      expect(isUrlSafe('https://172.32.0.1/postback')).toBe(true);
    });

    it('should block private IP range 192.168.x', () => {
      expect(isUrlSafe('http://192.168.0.1/postback')).toBe(false);
      expect(isUrlSafe('https://192.168.1.100/postback')).toBe(false);
      expect(isUrlSafe('http://192.168.255.255/postback')).toBe(false);
    });

    it('should block link-local addresses 169.254.x', () => {
      expect(isUrlSafe('http://169.254.1.1/postback')).toBe(false);
      expect(isUrlSafe('https://169.254.169.254/postback')).toBe(false); // AWS metadata service
    });

    it('should block internal domain names', () => {
      expect(isUrlSafe('http://server.local/postback')).toBe(false);
      expect(isUrlSafe('https://api.internal/postback')).toBe(false);
      expect(isUrlSafe('http://service.localhost/postback')).toBe(false);
      expect(isUrlSafe('https://app.lan/postback')).toBe(false);
      expect(isUrlSafe('http://intranet.corp/postback')).toBe(false);
    });

    it('should reject invalid URLs', () => {
      expect(isUrlSafe('not-a-url')).toBe(false);
      expect(isUrlSafe('ftp://example.com')).toBe(false);
      expect(isUrlSafe('')).toBe(false);
    });
  });

  describe('maskSecret', () => {
    it('should mask long secrets showing first 4 chars', () => {
      expect(maskSecret('abcdefghijklmnop')).toBe('abcd********');
      expect(maskSecret('secret123456')).toBe('secr********');
    });

    it('should mask very long secrets with max 8 asterisks', () => {
      expect(maskSecret('verylongsecretkeythatismorethaneightchars')).toBe('very********');
    });

    it('should mask short secrets', () => {
      expect(maskSecret('abc')).toBe('****');
      expect(maskSecret('abcd')).toBe('****');
    });

    it('should handle undefined secrets', () => {
      expect(maskSecret(undefined)).toBe('****');
    });

    it('should handle empty secrets', () => {
      expect(maskSecret('')).toBe('****');
    });
  });
});
