import * as z from 'zod';

/**
 * Custom emoji object schema.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/list-custom-emojis
 */

/**
 * A custom emoji of a workspace.
 *
 * @category Custom Emoji & Icons
 */
export const customEmojiSchema = z.object({
  id: z.uuid(),
  name: z.string().trim(),
  url: z.url(),
});
/**
 * A custom emoji of a workspace, with its ID, name, and image URL.
 *
 * @category Custom Emoji & Icons
 */
export type NotionCustomEmoji = z.infer<typeof customEmojiSchema>;
