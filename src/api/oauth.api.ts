import type { NotionClient } from '../client';
import { type OAuthToken, oauthTokenSchema } from '../schemas';

/**
 * The OAuth client credentials of a public connection.
 *
 * @category OAuth
 */
export interface OAuthClientCredentials {
  /** The OAuth client ID */
  client_id: string;

  /** The OAuth client secret */
  client_secret: string;
}

/**
 * Exchange an authorization code for a token.
 *
 * @category OAuth
 */
export interface AuthorizationCodeGrant extends OAuthClientCredentials {
  grant_type: 'authorization_code';

  /** The code from the OAuth redirect */
  code: string;

  /** The redirect URI of the authorization request */
  redirect_uri?: string;

  /** An external account to connect */
  external_account?: { key: string; name: string };
}

/**
 * Exchange a refresh token for a new token.
 *
 * @category OAuth
 */
export interface RefreshTokenGrant extends OAuthClientCredentials {
  grant_type: 'refresh_token';

  /** The refresh token from an earlier token response */
  refresh_token: string;
}

/**
 * Exchange the token of an internal connection for a new token.
 *
 * You sign `client_assertion` with the private key of the signing key that you registered in
 * the Developer portal (`private_key_jwt`). The SDK does not sign the JWT.
 *
 * @category OAuth
 */
export interface TokenExchangeGrant {
  grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange';

  /** The current token of the connection */
  subject_token: string;

  /** The signed JWT client assertion */
  client_assertion: string;

  /** The client ID of the connection */
  client_id?: string;
}

/**
 * Options for `oauth.token()`. Select the grant with `grant_type`.
 *
 * @category OAuth
 */
export type OAuthTokenOptions = AuthorizationCodeGrant | RefreshTokenGrant | TokenExchangeGrant;

const TOKEN_EXCHANGE_FIELDS = {
  subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
  client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
} as const;

/**
 * Build the `Basic` credential from the OAuth client ID and client secret. Encode the text as
 * UTF-8 before base64, because `btoa` accepts only Latin-1 characters.
 */
function basicCredential(credentials: OAuthClientCredentials): string {
  const bytes = new TextEncoder().encode(`${credentials.client_id}:${credentials.client_secret}`);
  return `Basic ${btoa(String.fromCodePoint(...bytes))}`;
}

/**
 * Build the request body and the `Authorization` header for a grant.
 */
function buildTokenRequest(options: OAuthTokenOptions): {
  body: Record<string, unknown>;
  authorization: string | null;
} {
  if (options.grant_type === 'urn:ietf:params:oauth:grant-type:token-exchange') {
    return { body: { ...options, ...TOKEN_EXCHANGE_FIELDS }, authorization: null };
  }

  const { client_id, client_secret, ...body } = options;
  return { body, authorization: basicCredential({ client_id, client_secret }) };
}

/**
 * OAuth API client. Create, refresh, and rotate tokens.
 *
 * This API does not use the integration token of the `Notion` client. The authorization code
 * and refresh token grants send the client ID and client secret as HTTP Basic credentials. The
 * token exchange grant sends no `Authorization` header, because the signed JWT identifies the
 * connection.
 *
 * @category OAuth
 */
export class OAuthAPI {
  constructor(private readonly client: NotionClient) {}

  /**
   * Create a token.
   *
   * - `authorization_code`: exchange the code from the OAuth redirect for a token.
   * - `refresh_token`: exchange a refresh token for a new token.
   * - `urn:ietf:params:oauth:grant-type:token-exchange`: rotate the token of an internal
   *   connection that has a signing key.
   *
   * Each code and each token can be used one time. The SDK does not retry this call on a `5xx`
   * response.
   *
   * @param options - The grant and its fields
   * @returns The new token
   *
   * @see https://developers.notion.com/reference/create-a-token
   */
  async token(options: OAuthTokenOptions): Promise<OAuthToken> {
    const { body, authorization } = buildTokenRequest(options);

    const response = await this.client.request<unknown>({
      method: 'POST',
      path: '/oauth/token',
      body,
      authorization,
      retryOnServerError: false,
    });

    return oauthTokenSchema.parse(response);
  }
}
