import * as z from 'zod';

/**
 * `POST /v1/oauth/token` response schema.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/create-a-token
 *
 * @category OAuth
 */

/** The owner of the token: a user, or the workspace. */
const tokenOwnerSchema = z.discriminatedUnion('type', [
  z.looseObject({
    type: z.literal('user'),
    user: z.looseObject({ object: z.literal('user'), id: z.uuid() }),
  }),
  z.looseObject({
    type: z.literal('workspace'),
    workspace: z.literal(true),
  }),
]);

/**
 * The token that `oauth.token()` returns. `refresh_token` and `expires_in` are present only for
 * a token that expires. `issued_token_type` is present only for a token exchange.
 *
 * Notion uses a code or a token one time, so a failed parse loses the new token. For this reason
 * the schema accepts more than the API reference states. `token_type` accepts any letter case and
 * the SDK converts it to lowercase. The workspace fields, `owner`, and `duplicated_template_id`
 * can be absent. The schema keeps unknown fields.
 *
 * @category OAuth
 */
export const oauthTokenSchema = z.looseObject({
  access_token: z.string().trim(),
  token_type: z.string().trim().toLowerCase().pipe(z.literal('bearer')),
  refresh_token: z.string().trim().nullish(),
  expires_in: z.int().optional(),
  issued_token_type: z.string().trim().optional(),
  bot_id: z.uuid(),
  workspace_id: z.uuid(),
  workspace_name: z.string().trim().nullish(),
  workspace_icon: z.string().trim().nullish(),
  owner: tokenOwnerSchema.optional(),
  duplicated_template_id: z.uuid().nullish(),
});
/**
 * The access token and the workspace data that `oauth.token()` returns.
 *
 * @category OAuth
 */
export type OAuthToken = z.infer<typeof oauthTokenSchema>;
