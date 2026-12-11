import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTION_VERSION, NotionClient } from './client';
import { NotionAPIError, NotionNetworkError, NotionRequestTimeoutError } from './errors';
import { NotionValidationError } from './validation';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal mock Response. */
function mockResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 429 ? 'Too Many Requests' : 'OK',
    headers: new Headers(headers),
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

/** Build a mock Response whose body is not valid JSON, like an HTML error page from a proxy. */
function mockMalformedResponse(status: number): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: 'Gateway Timeout',
    headers: new Headers(),
    json: () => Promise.reject(new SyntaxError('Unexpected token < in JSON')),
  } as unknown as Response;
}

/** Rate-limited error body the Notion API returns. */
const rateLimitedBody = {
  object: 'error' as const,
  status: 429,
  code: 'rate_limited' as const,
  message: 'Rate limited',
};

/** Service-overload error body the Notion API returns for 529 responses. */
const serviceOverloadBody = {
  object: 'error' as const,
  status: 529,
  code: 'service_overload' as const,
  message: 'Service overloaded',
};

/** Internal-server-error body the Notion API returns for 500 responses. */
const serverErrorBody = {
  object: 'error' as const,
  status: 500,
  code: 'internal_server_error' as const,
  message: 'Internal server error',
};

/** Service-unavailable body the Notion API returns for 503 responses. */
const serviceUnavailableBody = {
  object: 'error' as const,
  status: 503,
  code: 'service_unavailable' as const,
  message: 'Service unavailable',
};

/** Gateway-timeout error body the Notion API returns for 504 responses. */
const gatewayTimeoutBody = {
  object: 'error' as const,
  status: 504,
  code: 'gateway_timeout' as const,
  message: 'Gateway timeout',
};

/** Rate-limited error body for a request the Notion API will never allow through. */
const blockedRateLimitedBody = {
  ...rateLimitedBody,
  additional_data: { rate_limit_reason: 'public_api_request_blocked' as const },
};

/** A successful JSON body. */
const successBody = { object: 'page', id: 'page-id' };

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('NotionClient', () => {
  describe('NOTION_VERSION constant', () => {
    it('should equal 2026-12-01', () => {
      expect(NOTION_VERSION).toBe('2026-12-01');
    });

    it('should send Notion-Version: 2026-12-01 header on every request', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(200, { object: 'page', id: 'page-id' }));

      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });
      await client.request({ method: 'GET', path: '/pages/abc' });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['Notion-Version']).toBe(NOTION_VERSION);
    });
  });

  describe('Authorization header', () => {
    const okBody = { object: 'page', id: 'page-id' };

    async function sentHeaders(
      clientAuth: string | undefined,
      authorization?: string | null,
    ): Promise<Record<string, string>> {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(200, okBody));
      const client = new NotionClient({ auth: clientAuth, fetch: fetchMock });
      await client.request({
        method: 'POST',
        path: '/oauth/token',
        ...(authorization === undefined ? {} : { authorization }),
      });
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      return init.headers as Record<string, string>;
    }

    it('should send the integration token as a Bearer token by default', async () => {
      expect((await sentHeaders('test-token')).Authorization).toBe('Bearer test-token');
    });

    it('should replace the Authorization header when the request sets authorization', async () => {
      const headers = await sentHeaders('test-token', 'Basic abc');
      expect(headers.Authorization).toBe('Basic abc');
      expect(headers['Notion-Version']).toBe(NOTION_VERSION);
    });

    it('should omit the Authorization header when the request sets authorization to null', async () => {
      const headers = await sentHeaders('test-token', null);
      expect(headers).not.toHaveProperty('Authorization');
      expect(headers['Content-Type']).toBe('application/json');
    });

    it('should send a replacement Authorization header when the client has no auth', async () => {
      expect((await sentHeaders(undefined, 'Basic abc')).Authorization).toBe('Basic abc');
      expect(await sentHeaders(undefined, null)).not.toHaveProperty('Authorization');
    });

    it.each([undefined, ''])(
      'should throw NotionValidationError before the request when auth is %j',
      async (clientAuth) => {
        const fetchMock = vi.fn();
        const client = new NotionClient({ auth: clientAuth, fetch: fetchMock });

        await expect(client.request({ method: 'GET', path: '/users/me' })).rejects.toThrow(
          NotionValidationError,
        );
        await expect(
          client.requestMultipart('/ai/skills/id/upload', new FormData()),
        ).rejects.toThrow(NotionValidationError);
        await expect(
          client.sendFileUpload('https://api.notion.com/v1/file_uploads/id/send', new FormData()),
        ).rejects.toThrow(NotionValidationError);
        await expect(client.stream({ method: 'GET', path: '/events' }).next()).rejects.toThrow(
          NotionValidationError,
        );
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );
  });

  describe('Retry-After header parsing', () => {
    it('should store retryAfterMs on NotionAPIError when Retry-After header is present', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': '5' }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        const apiError = error as NotionAPIError;
        expect(apiError.retryAfterMs).toBe(5000);
      }
    });

    it('should set retryAfterMs to undefined when Retry-After header is absent', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(429, rateLimitedBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        const apiError = error as NotionAPIError;
        expect(apiError.retryAfterMs).toBeUndefined();
      }
    });

    it('should set retryAfterMs to undefined for invalid Retry-After values', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': 'not-a-number' }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).retryAfterMs).toBeUndefined();
      }
    });

    it('should set retryAfterMs to undefined for negative Retry-After values', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': '-1' }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).retryAfterMs).toBeUndefined();
      }
    });

    it('should ceil fractional Retry-After values', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': '1.5' }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).retryAfterMs).toBe(2000);
      }
    });

    it('should fall back to additional_data.retry_after in the body when the header is absent', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockResponse(429, {
          ...rateLimitedBody,
          additional_data: { retry_after: '7' },
        }),
      );

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).retryAfterMs).toBe(7000);
      }
    });

    it('should ignore a non-string additional_data.retry_after instead of throwing', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockResponse(429, {
          ...rateLimitedBody,
          additional_data: { retry_after: 7 },
        }),
      );

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        // A malformed, non-string retry_after must not crash body parsing and
        // must not get misclassified as a network error.
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).retryAfterMs).toBeUndefined();
      }
    });

    it('should fall back to the body when the Retry-After header is blank', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(
          mockResponse(
            429,
            { ...rateLimitedBody, additional_data: { retry_after: '9' } },
            { 'Retry-After': '' },
          ),
        );

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        // A blank header must not be treated as a valid zero-second delay.
        expect((error as NotionAPIError).retryAfterMs).toBe(9000);
      }
    });

    it('should prefer the header over additional_data.retry_after when both are present', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(
          mockResponse(
            429,
            { ...rateLimitedBody, additional_data: { retry_after: '7' } },
            { 'Retry-After': '3' },
          ),
        );

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).retryAfterMs).toBe(3000);
      }
    });

    it('should expose rateLimitReason from additional_data on the thrown error', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockResponse(429, {
          ...rateLimitedBody,
          additional_data: { rate_limit_reason: 'public_api_space_request_rate_limit' },
        }),
      );

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).rateLimitReason).toBe(
          'public_api_space_request_rate_limit',
        );
      }
    });
  });

  describe('retry logic with Retry-After', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should use Retry-After header delay when present', async () => {
      const fetchMock = vi
        .fn()
        // First call: rate limited with Retry-After: 3
        .mockResolvedValueOnce(mockResponse(429, rateLimitedBody, { 'Retry-After': '3' }))
        // Second call: success
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      // Advance past the Retry-After delay (3000ms)
      await vi.advanceTimersByTimeAsync(3000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should fall back to exponential backoff when Retry-After is absent', async () => {
      const fetchMock = vi
        .fn()
        // First call: rate limited, no Retry-After header
        .mockResolvedValueOnce(mockResponse(429, rateLimitedBody))
        // Second call: success
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      // Exponential backoff attempt 0: 2^0 * 1000 = 1000ms
      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should throw after exhausting all retries', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': '1' }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 2,
      });

      // Attach the catch handler immediately to avoid unhandled rejection
      let caughtError: unknown;
      const promise = client
        .request({ method: 'GET', path: '/pages/abc' })
        .catch((error: unknown) => {
          caughtError = error;
        });

      // Advance through both retry delays
      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(1000);

      await promise;

      expect(caughtError).toBeInstanceOf(NotionAPIError);
      expect((caughtError as NotionAPIError).isRateLimited()).toBe(true);

      // Initial attempt + 2 retries = 3 total calls
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('should not retry when retryOnRateLimit is disabled', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': '1' }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
      }

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should retry on service_overload (529) responses', async () => {
      const fetchMock = vi
        .fn()
        // First call: service overloaded, no Retry-After header
        .mockResolvedValueOnce(mockResponse(529, serviceOverloadBody))
        // Second call: success
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      // Exponential backoff attempt 0: 2^0 * 1000 = 1000ms
      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry on service_overload even when retryOnRateLimit is disabled', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(529, serviceOverloadBody, { 'Retry-After': '2' }))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      await vi.advanceTimersByTimeAsync(2000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry a transient 503 and then succeed', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(503, serviceUnavailableBody))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 2,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry a 500 even when retryOnRateLimit is disabled', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(500, serverErrorBody))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry a 500 with a malformed rate_limited code when retryOnRateLimit is disabled', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(500, { ...serverErrorBody, code: 'rate_limited' }))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        retryOnRateLimit: false,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should exhaust retries on a persistent 500 and throw the NotionAPIError', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(500, serverErrorBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 3,
      });

      let caughtError: unknown;
      const promise = client
        .request({ method: 'GET', path: '/pages/abc' })
        .catch((error: unknown) => {
          caughtError = error;
        });

      await vi.advanceTimersByTimeAsync(1000);
      await vi.advanceTimersByTimeAsync(2000);
      await vi.advanceTimersByTimeAsync(4000);

      await promise;

      expect(caughtError).toBeInstanceOf(NotionAPIError);
      expect((caughtError as NotionAPIError).isServerError()).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });

    it('should clamp a huge Retry-After header to 60 seconds', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(429, rateLimitedBody, { 'Retry-After': '86400' }))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      await vi.advanceTimersByTimeAsync(60_000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should retry a 504 by default', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(504, gatewayTimeoutBody))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 1,
      });

      const promise = client.request({ method: 'GET', path: '/pages/abc' });

      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should not retry a 504 when retryOnGatewayTimeout is false', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(504, gatewayTimeoutBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 2,
      });

      try {
        await client.request({
          method: 'PATCH',
          path: '/pages/abc/markdown',
          retryOnGatewayTimeout: false,
        });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).code).toBe('gateway_timeout');
      }

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should not retry a 504 with an unparseable body when retryOnGatewayTimeout is false', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockMalformedResponse(504));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 2,
      });

      try {
        await client.request({
          method: 'PATCH',
          path: '/pages/abc/markdown',
          retryOnGatewayTimeout: false,
        });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        const apiError = error as NotionAPIError;
        expect(apiError.status).toBe(504);
        // The body could not be parsed, so handleErrorResponse() falls back to this code.
        expect(apiError.code).toBe('internal_server_error');
      }

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should still throw NotionAPIError, not a TypeError, for a non-object JSON error body', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        headers: new Headers(),
        json: () => Promise.resolve(null),
      } as unknown as Response);

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 0,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        const apiError = error as NotionAPIError;
        expect(apiError.status).toBe(500);
        // The body was not an object, so handleErrorResponse() falls back to this code.
        expect(apiError.code).toBe('internal_server_error');
      }
    });

    it('should not treat a JSON array error body as a valid record', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        headers: new Headers(),
        json: () => Promise.resolve(['unexpected', 'array', 'body']),
      } as unknown as Response);

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 0,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        const apiError = error as NotionAPIError;
        expect(apiError.status).toBe(500);
        // The body was an array, not a record, so handleErrorResponse() falls back to this code.
        expect(apiError.code).toBe('internal_server_error');
      }
    });

    it('should use the real HTTP status, not a mismatched body status, to gate the 504 opt-out', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(mockResponse(504, { ...gatewayTimeoutBody, status: 500 }));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 2,
      });

      try {
        await client.request({
          method: 'PATCH',
          path: '/pages/abc/markdown',
          retryOnGatewayTimeout: false,
        });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        // The HTTP status is 504; the body's (wrong) self-reported status is ignored.
        expect((error as NotionAPIError).status).toBe(504);
      }

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('should still retry a 500 whose body falsely claims status 504', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(500, { ...serverErrorBody, status: 504 }))
        .mockResolvedValueOnce(mockResponse(200, successBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 1,
      });

      const promise = client.request({
        method: 'PATCH',
        path: '/pages/abc/markdown',
        retryOnGatewayTimeout: false,
      });

      await vi.advanceTimersByTimeAsync(1000);

      const result = await promise;

      expect(result).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([500, 502, 503, 504])(
      'should not retry a %i when retryOnServerError is false',
      async (status) => {
        const fetchMock = vi.fn().mockResolvedValue(
          mockResponse(status, {
            object: 'error',
            status,
            code: 'internal_server_error',
            message: 'x',
          }),
        );
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock, maxRetries: 2 });

        await expect(
          client.request({ method: 'POST', path: '/sessions', retryOnServerError: false }),
        ).rejects.toBeInstanceOf(NotionAPIError);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      },
    );

    it.each([500, 504])(
      'should not retry a %i with a service_overload body when retryOnServerError is false',
      async (status) => {
        const fetchMock = vi.fn().mockResolvedValue(
          mockResponse(status, {
            object: 'error',
            status,
            code: 'service_overload',
            message: 'x',
          }),
        );
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock, maxRetries: 2 });

        await expect(
          client.request({ method: 'POST', path: '/sessions', retryOnServerError: false }),
        ).rejects.toBeInstanceOf(NotionAPIError);
        expect(fetchMock).toHaveBeenCalledTimes(1);
      },
    );

    it('should not retry a 504 with a service_overload body when retryOnGatewayTimeout is false', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockResponse(504, {
          object: 'error',
          status: 504,
          code: 'service_overload',
          message: 'x',
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock, maxRetries: 2 });

      await expect(
        client.request({
          method: 'PATCH',
          path: '/pages/abc/markdown',
          retryOnGatewayTimeout: false,
        }),
      ).rejects.toBeInstanceOf(NotionAPIError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      [429, rateLimitedBody],
      [529, { object: 'error', status: 529, code: 'service_overload', message: 'x' }],
    ])('should still retry a %i when retryOnServerError is false', async (status, body) => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(mockResponse(status, body))
        .mockResolvedValueOnce(mockResponse(200, successBody));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock, maxRetries: 1 });

      const promise = client.request({
        method: 'POST',
        path: '/sessions',
        retryOnServerError: false,
      });
      await vi.advanceTimersByTimeAsync(1000);

      expect(await promise).toEqual(successBody);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('should not retry a blocked rate-limited request', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(429, blockedRateLimitedBody));

      const client = new NotionClient({
        auth: 'test-token',
        fetch: fetchMock,
        maxRetries: 2,
      });

      try {
        await client.request({ method: 'GET', path: '/pages/abc' });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).isRetryable()).toBe(false);
      }

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('sendFileUpload', () => {
    it('should POST the form to the upload URL with auth headers and no Content-Type override', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(200, {}));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      const form = new FormData();
      form.append('file', new Blob(['bytes'], { type: 'text/plain' }));

      await client.sendFileUpload('https://upload.test/send', form);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://upload.test/send');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(form);
      expect(init.headers.Authorization).toBe('Bearer test-token');
      expect(init.headers['Notion-Version']).toBe(NOTION_VERSION);
      expect(init.headers['Content-Type']).toBeUndefined();
    });

    it.each(['http://upload.test/send', 'ftp://upload.test/send', 'not a url'])(
      'should reject a non-https upload URL (%s) before calling fetch',
      async (uploadUrl) => {
        const fetchMock = vi.fn();
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

        await expect(client.sendFileUpload(uploadUrl, new FormData())).rejects.toBeInstanceOf(
          NotionValidationError,
        );
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );

    it('should throw a NotionAPIError when the upload response is not ok', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockResponse(400, {
          object: 'error',
          status: 400,
          code: 'validation_error',
          message: 'bad part',
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(
        client.sendFileUpload('https://upload.test/send', new FormData()),
      ).rejects.toBeInstanceOf(NotionAPIError);
    });

    it('should map a network failure to NotionNetworkError', async () => {
      const fetchMock = vi.fn().mockRejectedValue(new Error('socket hang up'));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(
        client.sendFileUpload('https://upload.test/send', new FormData()),
      ).rejects.toBeInstanceOf(NotionNetworkError);
    });

    it('should map an aborted request to NotionRequestTimeoutError', async () => {
      const fetchMock = vi.fn().mockImplementation(() => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        return Promise.reject(err);
      });
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(
        client.sendFileUpload('https://upload.test/send', new FormData()),
      ).rejects.toBeInstanceOf(NotionRequestTimeoutError);
    });
  });

  describe('stream', () => {
    function sseResponse(text: string): Response {
      return new Response(text, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }

    async function collect(client: NotionClient, signal?: AbortSignal): Promise<string[]> {
      const data: string[] = [];
      for await (const frame of client.stream({
        method: 'POST',
        path: '/sessions',
        body: {},
        signal,
      })) {
        data.push(frame.data);
      }
      return data;
    }

    it('should send Accept: text/event-stream and yield each frame', async () => {
      const fetchMock = vi.fn().mockResolvedValue(sseResponse('data: a\n\ndata: b\n\n'));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      expect(await collect(client)).toEqual(['a', 'b']);
      const [, init] = fetchMock.mock.calls[0];
      expect(init.headers.Accept).toBe('text/event-stream');
      expect(init.headers['Notion-Version']).toBe(NOTION_VERSION);
      expect(init.body).toBe('{}');
    });

    it('should remove only one leading byte order mark from the body', async () => {
      const bom = [0xef, 0xbb, 0xbf];
      const text = new TextEncoder().encode('data: x\n\n');
      const oneBom = new Response(new Uint8Array([...bom, ...text]), { status: 200 });
      const twoBoms = new Response(new Uint8Array([...bom, ...bom, ...text]), { status: 200 });
      const fetchMock = vi.fn().mockResolvedValueOnce(oneBom).mockResolvedValueOnce(twoBoms);
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      expect(await collect(client)).toEqual(['x']);
      // The second mark starts the field name, so the line is not a `data` field.
      expect(await collect(client)).toEqual([]);
    });

    it('should cancel the body and release the reader when the caller stops early', async () => {
      const cancel = vi.fn();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: a\n\ndata: b\n\n'));
        },
        cancel,
      });
      const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      for await (const frame of client.stream({ method: 'POST', path: '/sessions', body: {} })) {
        expect(frame.data).toBe('a');
        break;
      }

      await vi.waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
      expect(body.locked).toBe(false);
    });

    it('should throw NotionNetworkError when no data arrives within idleTimeoutMs', async () => {
      vi.useFakeTimers();
      try {
        const cancel = vi.fn();
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('data: a\n\n'));
          },
          cancel,
        });
        const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });
        const data: string[] = [];

        const done = (async () => {
          for await (const frame of client.stream({
            method: 'POST',
            path: '/sessions',
            body: {},
            idleTimeoutMs: 5_000,
          })) {
            data.push(frame.data);
          }
        })();
        const assertion = expect(done).rejects.toThrow(
          new NotionNetworkError('The stream sent no data for 5000ms'),
        );

        await vi.advanceTimersByTimeAsync(4_999);
        expect(data).toEqual(['a']);
        await vi.advanceTimersByTimeAsync(1);
        await assertion;
        expect(cancel).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should release the reader after the body ends', async () => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('data: a\n\n'));
          controller.close();
        },
      });
      const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      expect(await collect(client)).toEqual(['a']);
      expect(body.locked).toBe(false);
    });

    it('should decode a multi-byte character that a chunk boundary splits', async () => {
      const bytes = new TextEncoder().encode('data: café\n\n');
      const split = bytes.indexOf(0xc3) + 1;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes.slice(0, split));
          controller.enqueue(bytes.slice(split));
          controller.close();
        },
      });
      const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      expect(await collect(client)).toEqual(['café']);
    });

    it('should throw NotionValidationError for a success response that is not an event stream', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response('<html>proxy</html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(collect(client)).rejects.toThrow(
        new NotionValidationError(
          'Expected a text/event-stream response, got text/html; charset=utf-8',
        ),
      );
    });

    it('should reject a media type that only starts with text/event-stream', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response('data: a\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream-v2' },
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(collect(client)).rejects.toBeInstanceOf(NotionValidationError);
    });

    it('should accept an event stream Content-Type with parameters in any case', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response('data: a\n\n', {
          status: 200,
          headers: { 'Content-Type': 'Text/Event-Stream; charset=utf-8' },
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      expect(await collect(client)).toEqual(['a']);
    });

    it('should retry a 429 on connect, then stream', async () => {
      vi.useFakeTimers();
      try {
        const fetchMock = vi
          .fn()
          .mockResolvedValueOnce(mockResponse(429, rateLimitedBody, { 'Retry-After': '1' }))
          .mockResolvedValueOnce(sseResponse('data: ok\n\n'));
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

        const promise = collect(client);
        await vi.advanceTimersByTimeAsync(1_000);

        expect(await promise).toEqual(['ok']);
        expect(fetchMock).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should throw NotionAPIError for an error status', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockResponse(404, {
          object: 'error',
          status: 404,
          code: 'object_not_found',
          message: 'x',
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock, maxRetries: 0 });

      await expect(collect(client)).rejects.toBeInstanceOf(NotionAPIError);
    });

    it('should map a body read failure to NotionNetworkError', async () => {
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.error(new TypeError('terminated'));
        },
      });
      const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(collect(client)).rejects.toBeInstanceOf(NotionNetworkError);
    });

    it("should rethrow the caller's abort reason, not a timeout error", async () => {
      const controller = new AbortController();
      const reason = new Error('stopped by caller');
      const fetchMock = vi.fn((_url: unknown, init?: RequestInit) => {
        controller.abort(reason);
        return Promise.reject(init?.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
      });
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(collect(client, controller.signal)).rejects.toBe(reason);
    });

    it('should pass a signal that combines the timeout and the caller signal', async () => {
      const controller = new AbortController();
      const fetchMock = vi.fn().mockResolvedValue(sseResponse('data: a\n\n'));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await collect(client, controller.signal);
      const [, init] = fetchMock.mock.calls[0];
      expect(init.signal.aborted).toBe(false);
      controller.abort();
      expect(init.signal.aborted).toBe(true);
    });
  });

  describe('requestMultipart', () => {
    it('should POST the form without a JSON Content-Type and return the JSON body', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(200, { status: 'completed' }));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });
      const form = new FormData();

      const result = await client.requestMultipart('/ai/skills/s/upload', form);

      expect(result).toEqual({ status: 'completed' });
      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://api.notion.com/v1/ai/skills/s/upload');
      expect(init.method).toBe('POST');
      expect(init.body).toBe(form);
      expect(init.headers['Content-Type']).toBeUndefined();
      expect(init.headers['Notion-Version']).toBe(NOTION_VERSION);
    });

    it('should retry a 429', async () => {
      vi.useFakeTimers();
      try {
        const fetchMock = vi
          .fn()
          .mockResolvedValueOnce(mockResponse(429, rateLimitedBody, { 'Retry-After': '1' }))
          .mockResolvedValueOnce(mockResponse(200, { status: 'completed' }));
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

        const promise = client.requestMultipart('/ai/skills/s/upload', new FormData());
        await vi.advanceTimersByTimeAsync(1_000);

        await expect(promise).resolves.toEqual({ status: 'completed' });
        expect(fetchMock).toHaveBeenCalledTimes(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should not retry a 504', async () => {
      const fetchMock = vi.fn().mockResolvedValue(mockResponse(504, gatewayTimeoutBody));
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });

      await expect(
        client.requestMultipart('/ai/skills/s/upload', new FormData()),
      ).rejects.toBeInstanceOf(NotionAPIError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('abort during a retry wait', () => {
    it('should stop the retry wait when the caller aborts', async () => {
      vi.useFakeTimers();
      try {
        const fetchMock = vi
          .fn()
          .mockResolvedValue(mockResponse(429, rateLimitedBody, { 'Retry-After': '60' }));
        const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });
        const controller = new AbortController();
        const reason = new Error('stopped by caller');

        const iterator = client.stream({
          method: 'POST',
          path: '/sessions',
          body: {},
          signal: controller.signal,
        });
        const assertion = expect(iterator.next()).rejects.toBe(reason);
        await vi.advanceTimersByTimeAsync(10);
        controller.abort(reason);
        await assertion;

        expect(fetchMock).toHaveBeenCalledTimes(1);
      } finally {
        vi.useRealTimers();
      }
    });

    it('should stop between frames of one chunk when the caller aborts', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response('data: first\n\ndata: second\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        }),
      );
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });
      const controller = new AbortController();
      const reason = new Error('stopped by caller');

      const iterator = client.stream({
        method: 'POST',
        path: '/sessions',
        body: {},
        signal: controller.signal,
      });
      expect((await iterator.next()).value).toEqual({ event: 'message', data: 'first' });
      controller.abort(reason);

      await expect(iterator.next()).rejects.toBe(reason);
    });

    it('should not send a request when the signal already aborted', async () => {
      const fetchMock = vi.fn();
      const client = new NotionClient({ auth: 'test-token', fetch: fetchMock });
      const controller = new AbortController();
      controller.abort();

      await expect(
        client.stream({ method: 'POST', path: '/sessions', signal: controller.signal }).next(),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
