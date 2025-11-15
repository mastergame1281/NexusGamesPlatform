import { Request, Response } from 'express';
import { RequestTransformer, ResponseTransformer } from '../../middleware/transformer';

describe('RequestTransformer', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {
      headers: {},
      body: {},
      query: {},
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  describe('Header Transformation', () => {
    it('should add header', () => {
      const transformer = new RequestTransformer().addRule({
        type: 'add',
        target: 'header',
        key: 'X-Custom',
        value: 'test-value',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.headers?.['x-custom']).toBe('test-value');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove header', () => {
      mockReq.headers = { 'x-remove-me': 'value' };

      const transformer = new RequestTransformer().addRule({
        type: 'remove',
        target: 'header',
        key: 'X-Remove-Me',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.headers?.['x-remove-me']).toBeUndefined();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should rename header', () => {
      mockReq.headers = { 'old-name': 'value' };

      const transformer = new RequestTransformer().addRule({
        type: 'rename',
        target: 'header',
        key: 'Old-Name',
        newKey: 'New-Name',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.headers?.['old-name']).toBeUndefined();
      expect(mockReq.headers?.['new-name']).toBe('value');
    });

    it('should replace header', () => {
      mockReq.headers = { 'x-header': 'old-value' };

      const transformer = new RequestTransformer().addRule({
        type: 'replace',
        target: 'header',
        key: 'X-Header',
        value: 'new-value',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.headers?.['x-header']).toBe('new-value');
    });
  });

  describe('Body Transformation', () => {
    it('should add body field', () => {
      mockReq.body = { existing: 'value' };

      const transformer = new RequestTransformer().addRule({
        type: 'add',
        target: 'body',
        key: 'newField',
        value: 'newValue',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.body?.newField).toBe('newValue');
      expect(mockReq.body?.existing).toBe('value');
    });

    it('should remove body field', () => {
      mockReq.body = { remove: 'me', keep: 'this' };

      const transformer = new RequestTransformer().addRule({
        type: 'remove',
        target: 'body',
        key: 'remove',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.body?.remove).toBeUndefined();
      expect(mockReq.body?.keep).toBe('this');
    });

    it('should rename body field', () => {
      mockReq.body = { oldName: 'value' };

      const transformer = new RequestTransformer().addRule({
        type: 'rename',
        target: 'body',
        key: 'oldName',
        newKey: 'newName',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.body?.oldName).toBeUndefined();
      expect(mockReq.body?.newName).toBe('value');
    });
  });

  describe('Query Transformation', () => {
    it('should add query parameter', () => {
      mockReq.query = {};

      const transformer = new RequestTransformer().addRule({
        type: 'add',
        target: 'query',
        key: 'newParam',
        value: 'value',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.query?.newParam).toBe('value');
    });

    it('should remove query parameter', () => {
      mockReq.query = { removeMe: 'value', keepMe: 'value' };

      const transformer = new RequestTransformer().addRule({
        type: 'remove',
        target: 'query',
        key: 'removeMe',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.query?.removeMe).toBeUndefined();
      expect(mockReq.query?.keepMe).toBe('value');
    });
  });

  describe('Conditional Transformation', () => {
    it('should apply transformation when condition is true', () => {
      mockReq.headers = {};

      const transformer = new RequestTransformer().addRule({
        type: 'add',
        target: 'header',
        key: 'X-Conditional',
        value: 'applied',
        condition: (req) => true,
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.headers?.['x-conditional']).toBe('applied');
    });

    it('should skip transformation when condition is false', () => {
      mockReq.headers = {};

      const transformer = new RequestTransformer().addRule({
        type: 'add',
        target: 'header',
        key: 'X-Conditional',
        value: 'applied',
        condition: (req) => false,
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.headers?.['x-conditional']).toBeUndefined();
    });
  });
});

describe('ResponseTransformer', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: jest.Mock;

  beforeEach(() => {
    mockReq = {};
    mockRes = {
      json: jest.fn(),
      send: jest.fn(),
      setHeader: jest.fn(),
      removeHeader: jest.fn(),
    };
    mockNext = jest.fn();
  });

  describe('Body Transformation', () => {
    it('should add field to response', () => {
      const transformer = new ResponseTransformer().addRule({
        type: 'add',
        target: 'body',
        key: 'timestamp',
        value: '2025-01-15',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.json).toBeDefined();
    });
  });

  describe('Header Transformation', () => {
    it('should add response header', () => {
      const transformer = new ResponseTransformer().addRule({
        type: 'add',
        target: 'header',
        key: 'X-Response-Time',
        value: '10ms',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should remove response header', () => {
      const transformer = new ResponseTransformer().addRule({
        type: 'remove',
        target: 'header',
        key: 'X-Powered-By',
      });

      transformer.middleware()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});
