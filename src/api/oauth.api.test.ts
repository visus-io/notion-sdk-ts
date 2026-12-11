import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OAuthAPI } from './oauth.api';
import type { NotionClient } from '../client';

describe('OAuthAPI', () => {
  const mockClient = {
    request: vi.fn(),
  } as unknown as NotionClient;

  const oauthAPI = new OAuthAPI(mockClient);

  const tokenResponse = {
    access_token: 'new-token',
    token_type: 'bearer',
    refresh_token: 'refresh-1',
    expires_in: 3_600,
    bot_id: '123e4567-e89b-12d3-a456-426614174000',
    workspace_id: '223e4567-e89b-12d3-a456-426614174000',
    workspace_name: 'Acme',
    workspace_icon: null,
    owner: { type: 'workspace', workspace: true },
    duplicated_template_id: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(mockClient.request).mockResolvedValue(tokenResponse);
  });

  // ---------------------------------------------------------------------------
  // Grants
  // ---------------------------------------------------------------------------

  describe('token', () => {
    it('should send an authorization_code grant with Basic credentials', async () => {
      const result = await oauthAPI.token({
        grant_type: 'authorization_code',
        code: 'code-1',
        redirect_uri: 'https://example.com/callback',
        client_id: 'client',
        client_secret: 'secret',
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/oauth/token',
        body: {
          grant_type: 'authorization_code',
          code: 'code-1',
          redirect_uri: 'https://example.com/callback',
        },
        authorization: `Basic ${btoa('client:secret')}`,
        retryOnServerError: false,
      });
      expect(result.access_token).toBe('new-token');
    });

    it('should send a refresh_token grant with Basic credentials', async () => {
      await oauthAPI.token({
        grant_type: 'refresh_token',
        refresh_token: 'refresh-1',
        client_id: 'client',
        client_secret: 'secret',
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/oauth/token',
        body: { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
        authorization: `Basic ${btoa('client:secret')}`,
        retryOnServerError: false,
      });
    });

    it('should send a token exchange grant with the constant types and no Authorization', async () => {
      await oauthAPI.token({
        grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
        subject_token: 'old-token',
        client_assertion: 'signed.jwt.value',
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/oauth/token',
        body: {
          grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
          subject_token: 'old-token',
          client_assertion: 'signed.jwt.value',
          subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
          client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
        },
        authorization: null,
        retryOnServerError: false,
      });
    });

    it('should encode non-Latin-1 credentials as UTF-8 before base64', async () => {
      await oauthAPI.token({
        grant_type: 'refresh_token',
        refresh_token: 'refresh-1',
        client_id: 'client',
        client_secret: 'sécret-€',
      });

      expect(mockClient.request).toHaveBeenCalledWith(
        expect.objectContaining({
          authorization: `Basic ${Buffer.from('client:sécret-€', 'utf8').toString('base64')}`,
        }),
      );
    });

    it('should accept a token exchange response without the optional workspace fields', async () => {
      vi.mocked(mockClient.request).mockResolvedValue({
        access_token: 'rotated',
        token_type: 'Bearer',
        issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
        bot_id: tokenResponse.bot_id,
        workspace_id: tokenResponse.workspace_id,
      });

      const result = await oauthAPI.token({
        grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
        subject_token: 'old-token',
        client_assertion: 'signed.jwt.value',
      });

      expect(result.access_token).toBe('rotated');
      expect(result.token_type).toBe('bearer');
      expect(result.owner).toBeUndefined();
    });

    it('should reject a response that is not a token', async () => {
      vi.mocked(mockClient.request).mockResolvedValue({ access_token: 'x' });

      await expect(
        oauthAPI.token({
          grant_type: 'refresh_token',
          refresh_token: 'refresh-1',
          client_id: 'client',
          client_secret: 'secret',
        }),
      ).rejects.toThrow();
    });
  });
});
