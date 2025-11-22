import { GscSignatureUtil } from '../gsc-signature.util';

describe('GscSignatureUtil', () => {
  const operatorCode = 'TEST';
  const secretKey = 'secret123';
  const action = 'getbalance';
  const requestTime = 1705312800;

  describe('generateSignature', () => {
    it('should generate MD5 signature correctly', () => {
      const signature = GscSignatureUtil.generateSignature(
        operatorCode,
        secretKey,
        action,
        requestTime
      );

      expect(signature).toBeDefined();
      expect(signature).toHaveLength(32); // MD5 hash length
      expect(signature).toMatch(/^[a-f0-9]{32}$/);
    });

    it('should generate consistent signatures for same input', () => {
      const sig1 = GscSignatureUtil.generateSignature(operatorCode, secretKey, action, requestTime);
      const sig2 = GscSignatureUtil.generateSignature(operatorCode, secretKey, action, requestTime);

      expect(sig1).toBe(sig2);
    });

    it('should generate different signatures for different actions', () => {
      const sig1 = GscSignatureUtil.generateSignature(operatorCode, secretKey, 'getbalance', requestTime);
      const sig2 = GscSignatureUtil.generateSignature(operatorCode, secretKey, 'withdraw', requestTime);

      expect(sig1).not.toBe(sig2);
    });

    it('should generate different signatures for different timestamps', () => {
      const sig1 = GscSignatureUtil.generateSignature(operatorCode, secretKey, action, 1705312800);
      const sig2 = GscSignatureUtil.generateSignature(operatorCode, secretKey, action, 1705312801);

      expect(sig1).not.toBe(sig2);
    });
  });

  describe('verifyCallbackSignature', () => {
    it('should verify valid callback signature', () => {
      // Generate signature using callback format
      const crypto = require('crypto');
      const payload = `${operatorCode}${requestTime}${action}${secretKey}`;
      const expectedSig = crypto.createHash('md5').update(payload).digest('hex');

      const isValid = GscSignatureUtil.verifyCallbackSignature(
        operatorCode,
        secretKey,
        action,
        requestTime,
        expectedSig
      );

      expect(isValid).toBe(true);
    });

    it('should reject invalid signature', () => {
      const isValid = GscSignatureUtil.verifyCallbackSignature(
        operatorCode,
        secretKey,
        action,
        requestTime,
        'invalid_signature_here'
      );

      expect(isValid).toBe(false);
    });
  });

  describe('getCurrentTimestamp', () => {
    it('should return current timestamp in seconds', () => {
      const timestamp = GscSignatureUtil.getCurrentTimestamp();
      const now = Math.floor(Date.now() / 1000);

      expect(timestamp).toBeGreaterThanOrEqual(now - 1);
      expect(timestamp).toBeLessThanOrEqual(now + 1);
    });
  });

  describe('isRequestTimeValid', () => {
    it('should return true for recent timestamp', () => {
      const now = GscSignatureUtil.getCurrentTimestamp();
      const isValid = GscSignatureUtil.isRequestTimeValid(now, 5);

      expect(isValid).toBe(true);
    });

    it('should return false for expired timestamp', () => {
      const expired = GscSignatureUtil.getCurrentTimestamp() - (10 * 60); // 10 minutes ago
      const isValid = GscSignatureUtil.isRequestTimeValid(expired, 5);

      expect(isValid).toBe(false);
    });

    it('should use default 5 minute window', () => {
      const fourMinutesAgo = GscSignatureUtil.getCurrentTimestamp() - (4 * 60);
      const sixMinutesAgo = GscSignatureUtil.getCurrentTimestamp() - (6 * 60);

      expect(GscSignatureUtil.isRequestTimeValid(fourMinutesAgo)).toBe(true);
      expect(GscSignatureUtil.isRequestTimeValid(sixMinutesAgo)).toBe(false);
    });
  });
});
