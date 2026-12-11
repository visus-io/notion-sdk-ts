import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { NotionAPIError } from '../errors';
import { Notion } from '../notion';
import { buildErrorBody } from '../testUtils/fixtures';
import { useMswServer } from '../testUtils/mswLifecycle';
import { NOTION_TEST_AUTH_TOKEN, NOTION_TEST_BASE_URL, server } from '../testUtils/mswServer';

useMswServer();

describe('OAuthAPI integration', () => {
  const tokenResponse = {
    access_token: 'new-token',
    token_type: 'bearer',
    issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    bot_id: '123e4567-e89b-12d3-a456-426614174000',
    workspace_id: '223e4567-e89b-12d3-a456-426614174000',
    workspace_name: 'Acme',
    workspace_icon: null,
    owner: { type: 'workspace', workspace: true },
    duplicated_template_id: null,
  };

  // ---------------------------------------------------------------------------
  // Happy path
  // ---------------------------------------------------------------------------

  it('should exchange a token without an Authorization header', async () => {
    server.use(
      http.post(`${NOTION_TEST_BASE_URL}/v1/oauth/token`, async ({ request }) => {
        expect(request.headers.get('Authorization')).toBeNull();
        expect(request.headers.get('Notion-Version')).toBe('2026-12-01');
        expect(await request.json()).toMatchObject({
          grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
          subject_token: NOTION_TEST_AUTH_TOKEN,
          client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
        });
        return HttpResponse.json(tokenResponse);
      }),
    );

    const notion = new Notion({ auth: NOTION_TEST_AUTH_TOKEN, baseUrl: NOTION_TEST_BASE_URL });
    const result = await notion.oauth.token({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      subject_token: NOTION_TEST_AUTH_TOKEN,
      client_assertion: 'signed.jwt.value',
    });

    expect(result.access_token).toBe('new-token');
  });

  it('should send Basic credentials for an authorization code from a client without auth', async () => {
    server.use(
      http.post(`${NOTION_TEST_BASE_URL}/v1/oauth/token`, ({ request }) => {
        expect(request.headers.get('Authorization')).toBe(`Basic ${btoa('client:secret')}`);
        return HttpResponse.json(tokenResponse);
      }),
    );

    const notion = new Notion({ baseUrl: NOTION_TEST_BASE_URL });
    const result = await notion.oauth.token({
      grant_type: 'authorization_code',
      code: 'code-1',
      client_id: 'client',
      client_secret: 'secret',
    });

    expect(result.workspace_name).toBe('Acme');
  });

  // ---------------------------------------------------------------------------
  // Error path
  // ---------------------------------------------------------------------------

  it('should not retry a 500 response', async () => {
    let callCount = 0;
    server.use(
      http.post(`${NOTION_TEST_BASE_URL}/v1/oauth/token`, () => {
        callCount++;
        return HttpResponse.json(buildErrorBody(500, 'internal_server_error', 'Failure'), {
          status: 500,
        });
      }),
    );

    const notion = new Notion({ baseUrl: NOTION_TEST_BASE_URL });

    try {
      await notion.oauth.token({
        grant_type: 'refresh_token',
        refresh_token: 'refresh-1',
        client_id: 'client',
        client_secret: 'secret',
      });
      expect.unreachable('Should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(NotionAPIError);
      expect((error as NotionAPIError).status).toBe(500);
    }

    expect(callCount).toBe(1);
  });
});
