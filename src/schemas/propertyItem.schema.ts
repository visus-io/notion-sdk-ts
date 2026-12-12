import * as z from 'zod';
import { paginatedListSchema } from './pagination.schema';
import { peopleEntrySchema } from './user.schema';

/**
 * `GET /v1/pages/{page_id}/properties/{property_id}` response schemas.
 *
 * A page object returns at most 25 entries for a relation, rollup, rich text, title, or people
 * property. This endpoint returns all of the entries, one page of results at a time.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/retrieve-a-page-property
 *
 * @category Page Properties
 */

/**
 * One property item. The key that has the same name as `type` holds the value. The schema
 * keeps each key, so that a new property type does not fail the parse.
 *
 * A `people` item holds a user or a permission group. Check `object === 'group'` before you read
 * user-only fields.
 *
 * @category Page Properties
 */
export const propertyItemSchema = z.looseObject({
  object: z.literal('property_item'),
  id: z.string().trim(),
  type: z.string().trim(),
  people: peopleEntrySchema.optional(),
});
/**
 * One item of a page property. The key with the same name as `type` holds the value.
 *
 * @category Page Properties
 */
export type PropertyItem = z.infer<typeof propertyItemSchema>;

/**
 * A paginated list of property items. Notion returns a list for a `title`, `rich_text`,
 * `relation`, `people`, or `rollup` property. `property_item` describes the property.
 *
 * @category Page Properties
 */
export const propertyItemListSchema = paginatedListSchema(propertyItemSchema).extend({
  property_item: z.looseObject({
    id: z.string().trim(),
    type: z.string().trim(),
    next_url: z.string().trim().nullish(),
  }),
});
/**
 * One page of the items of a page property.
 *
 * @category Page Properties
 */
export type PropertyItemList = z.infer<typeof propertyItemListSchema>;

/**
 * The response of a property item request: one item, or a paginated list of items.
 *
 * @category Page Properties
 */
export const propertyItemResponseSchema = z.union([propertyItemSchema, propertyItemListSchema]);
/**
 * The response of a property item request. Check `object` to find if it is one item or a list.
 *
 * @category Page Properties
 */
export type PropertyItemResponse = z.infer<typeof propertyItemResponseSchema>;
