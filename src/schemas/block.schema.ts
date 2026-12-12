import * as z from 'zod';
import { CODE_BLOCK_LANGUAGES } from './codeLanguages';
import { NOTION_COLORS } from './colors';
import { iconSchema } from './icon.schema';
import { parentSchema } from './parent.schema';
import { richTextSchema } from './richText.schema';
import { notionDateStringSchema, type OpenEnum, openEnumSchema } from './shared.schema';
import { userSchema } from './user.schema';

/**
 * Notion block object schema.
 *
 * Blocks are the individual pieces of content that make up pages. Notion supports
 * many block types, including paragraphs, headings, lists, media, and more.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/block
 */

let childrenSchema: z.ZodOptional<z.ZodArray<z.ZodType>> | undefined;

const getChildrenSchema = (): z.ZodOptional<z.ZodArray<z.ZodType>> => {
  childrenSchema ??= z.array(blockSchema).optional();
  return childrenSchema;
};

/**
 * Position to insert block children in the Append Block Children endpoint.
 *
 * @category Blocks
 */
export const blockPositionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('after_block'), after_block: z.object({ id: z.uuid() }) }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('end') }),
]);

/**
 * The position of new child blocks: at the start, at the end, or after a specified block.
 *
 * @category Blocks
 */
export type BlockPosition = z.infer<typeof blockPositionSchema>;

const headingsObjectSchema = z.object({
  rich_text: richTextSchema,
  color: z.enum(NOTION_COLORS),
  is_toggleable: z.boolean(),
  get children() {
    return getChildrenSchema();
  },
});

/**
 * Content of a media block (`audio`, `image`, `video`, `file`, `pdf`). The file-object
 * body is inlined, so `external` is `{ url }`, not a full nested file object.
 *
 * The `type` field names which body object is present. The schema rejects a value
 * whose `type` has no matching `file`, `external`, or `file_upload` object.
 */
const mediaBlockContentSchema = z
  .object({
    caption: richTextSchema.default([]),
    type: z.enum(['file', 'file_upload', 'external']),
    file: z.object({ url: z.url(), expiry_time: notionDateStringSchema }).optional(),
    external: z.object({ url: z.url() }).optional(),
    file_upload: z.object({ id: z.uuid() }).optional(),
    name: z.string().trim().optional(),
  })
  .refine((value) => value[value.type] !== undefined, {
    error: 'A media block must include the file object that matches its `type`.',
    path: ['type'],
  });

/**
 * Status values of a meeting-notes block. Notion can add values, so the schema accepts any
 * string.
 *
 * @category Blocks
 */
export const MEETING_NOTE_STATUSES = [
  'transcription_not_started',
  'transcription_paused',
  'transcription_in_progress',
  'transcription_failed',
  'summary_in_progress',
  'notes_ready',
] as const;

/**
 * The status of a meeting-notes block. It is one of {@link MEETING_NOTE_STATUSES}, or a status
 * that Notion adds later.
 *
 * @category Blocks
 */
export type MeetingNoteStatus = OpenEnum<(typeof MEETING_NOTE_STATUSES)[number]>;

/** One merged area of a table. All indexes start at 0. */
const mergedCellSchema = z.object({
  row_index: z.int(),
  column_index: z.int(),
  row_span: z.int(),
  column_span: z.int(),
});

/**
 * A block object. `type` names the block type. The key with the same name holds the block
 * content.
 *
 * @category Blocks
 */
export const blockSchema = z.object({
  object: z.literal('block'),
  id: z.uuid(),
  parent: parentSchema,
  type: z.enum([
    'audio',
    'bookmark',
    'breadcrumb',
    'bulleted_list_item',
    'callout',
    'child_database',
    'child_page',
    'code',
    'column',
    'column_list',
    'divider',
    'embed',
    'equation',
    'file',
    'heading_1',
    'heading_2',
    'heading_3',
    'heading_4',
    'image',
    'link_preview',
    'link_to_page',
    'numbered_list_item',
    'paragraph',
    'pdf',
    'quote',
    'synced_block',
    'tab',
    'table',
    'table_of_contents',
    'table_row',
    'template',
    'to_do',
    'toggle',
    'meeting_notes',
    'unsupported',
    'video',
  ]),
  created_time: notionDateStringSchema,
  created_by: userSchema,
  last_edited_time: notionDateStringSchema,
  last_edited_by: userSchema,
  in_trash: z.boolean(),
  has_children: z.boolean(),

  // Block-specific properties
  audio: mediaBlockContentSchema.optional(),
  bookmark: z
    .object({
      caption: richTextSchema,
      url: z.url(),
    })
    .optional(),
  breadcrumb: z.object({}).optional(),
  bulleted_list_item: z
    .object({
      rich_text: richTextSchema,
      color: z.enum(NOTION_COLORS),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  callout: z
    .object({
      rich_text: richTextSchema,
      icon: iconSchema,
      color: z.enum(NOTION_COLORS),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  child_database: z
    .object({
      title: z.string().trim(),
    })
    .optional(),
  child_page: z
    .object({
      title: z.string().trim(),
    })
    .optional(),
  code: z
    .object({
      caption: richTextSchema,
      rich_text: richTextSchema,
      language: z.enum(CODE_BLOCK_LANGUAGES),
    })
    .optional(),
  column_list: z
    .object({
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  column: z
    .object({
      width_ratio: z.number().min(0).max(1).optional(),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  divider: z.object({}).optional(),
  embed: z
    .object({
      url: z.url(),
    })
    .optional(),
  equation: z
    .object({
      // eslint-disable-next-line zod/prefer-string-schema-with-trim -- LaTeX expression must preserve whitespace from Notion API
      expression: z.string(),
    })
    .optional(),
  file: mediaBlockContentSchema.optional(),
  heading_1: headingsObjectSchema.optional(),
  heading_2: headingsObjectSchema.optional(),
  heading_3: headingsObjectSchema.optional(),
  heading_4: headingsObjectSchema.optional(),
  image: mediaBlockContentSchema.optional(),
  link_preview: z.object({ url: z.url() }).optional(),
  link_to_page: z
    .object({
      type: z.enum(['page_id', 'data_source_id', 'database_id', 'comment_id']),
      page_id: z.uuid().optional(),
      data_source_id: z.uuid().optional(),
      database_id: z.uuid().optional(),
      comment_id: z.uuid().optional(),
    })
    .refine((value) => value[value.type] !== undefined, {
      error: 'A link_to_page block must include the ID field that matches its `type`.',
      path: ['type'],
    })
    .optional(),
  numbered_list_item: z
    .object({
      rich_text: richTextSchema,
      color: z.enum(NOTION_COLORS),
      list_start_index: z.int().optional(),
      list_format: z.enum(['numbers', 'letters', 'roman']).optional(),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  paragraph: z
    .object({
      rich_text: richTextSchema,
      color: z.enum(NOTION_COLORS),
      icon: iconSchema.optional(),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  pdf: mediaBlockContentSchema.optional(),
  quote: z
    .object({
      rich_text: richTextSchema,
      color: z.enum(NOTION_COLORS),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  synced_block: z
    .object({
      synced_from: z
        .object({
          type: z.literal('block_id'),
          block_id: z.uuid(),
        })
        .nullable(),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  tab: z
    .object({
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  table: z
    .object({
      table_width: z.int(),
      has_column_header: z.boolean(),
      has_row_header: z.boolean(),
      /**
       * Read-only. Each entry is one merged area. Notion sorts the entries by `row_index`,
       * then by `column_index`. A table without merged cells has an empty array.
       */
      merged_cells: z.array(mergedCellSchema).optional(),
    })
    .optional(),
  table_of_contents: z
    .object({
      color: z.enum(NOTION_COLORS),
    })
    .optional(),
  table_row: z
    .object({
      cells: z.array(richTextSchema),
    })
    .optional(),
  template: z
    .object({
      rich_text: richTextSchema,
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  to_do: z
    .object({
      rich_text: richTextSchema,
      checked: z.boolean().optional(),
      color: z.enum(NOTION_COLORS),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  toggle: z
    .object({
      rich_text: richTextSchema,
      color: z.enum(NOTION_COLORS),
      get children() {
        return getChildrenSchema();
      },
    })
    .optional(),
  // Notion manages meeting-notes blocks on the server. Create one with
  // `blocks.meetingNotes.create()`, not with a block in `children`.
  meeting_notes: z
    .object({
      /** `true` when the meeting note is a full page, not a block in a page. */
      is_full_page: z.boolean().optional(),
      title: richTextSchema.optional(),
      status: openEnumSchema(MEETING_NOTE_STATUSES).optional(),
      children: z
        .object({
          summary_block_id: z.uuid().nullish(),
          notes_block_id: z.uuid().nullish(),
          transcript_block_id: z.uuid().nullish(),
        })
        .optional(),
      calendar_event: z
        .looseObject({
          start_time: z.string().trim().nullish(),
          end_time: z.string().trim().nullish(),
          event_id: z.string().trim().nullish(),
          attendees: z.array(z.unknown()).nullish(),
        })
        .nullish(),
      recording: z
        .looseObject({
          start_time: z.string().trim().nullish(),
          end_time: z.string().trim().nullish(),
        })
        .nullish(),
    })
    .optional(),
  unsupported: z.object({}).optional(),
  video: mediaBlockContentSchema.optional(),
});

/**
 * A block object, as Notion returns it.
 *
 * @category Blocks
 */
export type NotionBlock = z.infer<typeof blockSchema>;
