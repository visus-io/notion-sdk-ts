import * as z from 'zod';
import { fileSchema } from './file.schema';
import { iconSchema } from './icon.schema';
import { pagePropertiesSchema } from './pageProperties.schema';
import { parentSchema } from './parent.schema';
import { notionDateStringSchema } from './shared.schema';
import { userSchema } from './user.schema';

/**
 * Notion page object schema.
 *
 * Pages are the primary content containers in Notion. They contain properties
 * (data stored in database columns) and content (blocks).
 *
 * Notion API reference:
 * https://developers.notion.com/reference/page
 */

/**
 * A page object. `properties` holds the property values. It does not contain the page content.
 *
 * @category Pages
 */
export const pageSchema = z.object({
  object: z.literal('page'),
  id: z.uuid(),
  created_time: notionDateStringSchema,
  created_by: userSchema,
  last_edited_time: notionDateStringSchema,
  last_edited_by: userSchema,
  in_trash: z.boolean(),
  is_archived: z.boolean().optional(),
  is_locked: z.boolean().optional(),
  icon: z.nullable(iconSchema),
  cover: z.nullable(fileSchema),
  // Do not trim: property names can carry significant leading/trailing spaces.
  properties: z.record(z.string(), pagePropertiesSchema),
  parent: parentSchema,
  url: z.url(),
  public_url: z.url().nullable(),
});

/**
 * A page object, as Notion returns it. It does not contain the page content.
 *
 * @category Pages
 */
export type NotionPage = z.infer<typeof pageSchema>;
