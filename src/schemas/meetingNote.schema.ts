import * as z from 'zod';
import { blockSchema } from './block.schema';
import { parentSchema } from './parent.schema';

/**
 * `POST /v1/meeting_notes` and `PATCH /v1/meeting_notes/{meeting_note_id}` response schemas.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/create-meeting-note-page
 *
 * @category Pages
 */

/**
 * The `meeting_notes` block in a meeting-note response. The schema accepts a block without a
 * `parent`.
 *
 * @category Pages
 */
export const meetingNoteBlockSchema = blockSchema.extend({
  parent: parentSchema.optional(),
});
/**
 * The `meeting_notes` block in a meeting-note response. It can be without a `parent`.
 *
 * @category Pages
 */
export type MeetingNoteBlock = z.infer<typeof meetingNoteBlockSchema>;

/**
 * The response of `POST /v1/meeting_notes`. `created` is `false` when Notion returns the
 * meeting note that already exists for the calendar event.
 *
 * @category Pages
 */
export const createMeetingNoteResponseSchema = z.object({
  object: z.literal('meeting_note_page_result'),
  meeting_note: meetingNoteBlockSchema,
  created: z.boolean(),
});
/**
 * The response of a request to create a meeting note.
 *
 * @category Pages
 */
export type CreateMeetingNoteResponse = z.infer<typeof createMeetingNoteResponseSchema>;

/**
 * The response of `PATCH /v1/meeting_notes/{meeting_note_id}`. `other_meeting_note_ids` lists
 * the other meeting notes that are linked to the same calendar event.
 *
 * @category Pages
 */
export const updateMeetingNoteResponseSchema = z.object({
  object: z.literal('meeting_note_page_result'),
  meeting_note: meetingNoteBlockSchema,
  other_meeting_note_ids: z.array(z.uuid()),
});
/**
 * The response of a request to update a meeting note.
 *
 * @category Pages
 */
export type UpdateMeetingNoteResponse = z.infer<typeof updateMeetingNoteResponseSchema>;
