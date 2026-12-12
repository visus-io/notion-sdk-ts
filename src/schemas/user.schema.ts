import * as z from 'zod';

/**
 * Notion user object schemas.
 *
 * Users can be people, bots, or partial user objects (only id and object type).
 * The created_by and last_edited_by fields use this schema throughout the API.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/user
 */

/** Bot owner information. */
const botOwnerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('workspace'),
    workspace: z.literal(true),
  }),
  z.object({
    type: z.literal('user'),
  }),
]);

/** Person user with email. */
const personUserSchema = z.object({
  object: z.literal('user'),
  id: z.uuid(),
  type: z.literal('person'),
  /**
   * The person's name. On API version `2026-12-01`, Notion sends `null` for a person without a
   * name. Use `person.email` as a fallback.
   */
  name: z.string().trim().nullish(),
  avatar_url: z.union([z.url(), z.null()]).optional(),
  person: z.object({
    email: z.email(),
    email_verified: z.boolean().optional(),
  }),
});

/** Bot user with owner and workspace information. */
const botUserSchema = z.object({
  object: z.literal('user'),
  id: z.uuid(),
  type: z.literal('bot'),
  name: z.string().trim().nullish(),
  /** The Custom Agent ID. Notion sends it only when the bot user is a Custom Agent. */
  agent_id: z.string().trim().optional(),
  avatar_url: z.union([z.url(), z.null()]).optional(),
  bot: z.object({
    owner: botOwnerSchema,
    workspace_name: z.string().trim().nullish(),
    workspace_id: z.string().trim().optional(),
    workspace_limits: z
      .object({
        max_file_upload_size_in_bytes: z.int(),
      })
      .optional(),
  }),
});

/** Partial user (only object and id, used in created_by/last_edited_by). */
const partialUserSchema = z.object({
  object: z.literal('user'),
  id: z.uuid(),
});

/**
 * A user object: a person, a bot, or a partial user.
 *
 * @category Users
 */
export const userSchema = z.union([personUserSchema, botUserSchema, partialUserSchema]);

/**
 * A user object: {@link PersonUser}, {@link BotUser}, or {@link PartialUser}.
 *
 * @category Users
 */
export type NotionUser = z.infer<typeof userSchema>;
/**
 * A user that is a person. `name` can be `null` or absent.
 *
 * @category Users
 */
export type PersonUser = z.infer<typeof personUserSchema>;
/**
 * A user that is a bot. `bot` holds its owner and its workspace.
 *
 * @category Users
 */
export type BotUser = z.infer<typeof botUserSchema>;
/**
 * A user with only an ID. Notion can send it in fields such as `created_by`.
 *
 * @category Users
 */
export type PartialUser = z.infer<typeof partialUserSchema>;

/**
 * A permission group. Notion can return a group in a `people` property value, next to users.
 * Check `object === 'group'` before you read user-only fields.
 *
 * @category Users
 */
export const groupSchema = z.object({
  object: z.literal('group'),
  id: z.uuid(),
  name: z.string().trim().nullish(),
});

/**
 * A permission group. Notion can return it in a `people` property.
 *
 * @category Users
 */
export type NotionGroup = z.infer<typeof groupSchema>;

/**
 * One entry in a `people` property value: a user or a permission group.
 *
 * @category Users
 */
export const peopleEntrySchema = z.union([userSchema, groupSchema]);

/**
 * One entry of a `people` property: a user or a permission group.
 *
 * @category Users
 */
export type NotionPeopleEntry = z.infer<typeof peopleEntrySchema>;
