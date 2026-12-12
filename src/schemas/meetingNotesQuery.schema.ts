import * as z from 'zod';
import { blockSchema } from './block.schema';
import { requestStatusSchema } from './pagination.schema';

/**
 * `POST /v1/blocks/meeting_notes/query` request/response schemas.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/query-meeting-notes
 */

/**
 * The properties that a meeting-notes query accepts.
 *
 * @category Pages
 */
export const MEETING_NOTES_QUERY_PROPERTIES = [
  'title',
  'attendees',
  'created_time',
  'created_by',
  'last_edited_time',
  'last_edited_by',
] as const;
/**
 * A property in a meeting-notes query: one of {@link MEETING_NOTES_QUERY_PROPERTIES}.
 *
 * @category Pages
 */
export type MeetingNotesQueryProperty = (typeof MEETING_NOTES_QUERY_PROPERTIES)[number];

/**
 * This response shape is non-standard. It has no `object` field and no `next_cursor`
 * field. The `limit` parameter alone controls pagination, up to 50 results per request,
 * with no cursor.
 *
 * @category Pages
 */
export const meetingNotesQueryResponseSchema = z.object({
  results: z.array(blockSchema),
  has_more: z.boolean(),
  request_status: requestStatusSchema.optional(),
});
/**
 * The response of a meeting-notes query. It has no `next_cursor` field.
 *
 * @category Pages
 */
export type MeetingNotesQueryResponse = z.infer<typeof meetingNotesQueryResponseSchema>;
