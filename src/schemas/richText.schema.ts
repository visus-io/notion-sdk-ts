import * as z from 'zod';
import { NOTION_COLORS } from './colors';
import { customEmojiSchema } from './customEmoji.schema';
import { notionDateStringSchema } from './shared.schema';
import { userSchema } from './user.schema';

/**
 * Notion rich text object schema.
 *
 * Notion uses rich text throughout the API for formatted text content. It supports
 * three types: text with optional links, mentions of users, pages, dates, and other
 * objects, and equations in LaTeX. You can style all types with annotations.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/rich-text
 */

/** Annotations for rich text. */
const annotationsSchema = z.object({
  bold: z.boolean(),
  italic: z.boolean(),
  strikethrough: z.boolean(),
  underline: z.boolean(),
  code: z.boolean(),
  color: z.enum(NOTION_COLORS),
});

/** Text content with optional link. */
const textContentSchema = z.object({
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- content must preserve whitespace from Notion API
  content: z.string(),
  link: z.object({ url: z.url() }).nullable(),
});

/** Mention types. */
const databaseMentionSchema = z.object({
  type: z.literal('database'),
  database: z.object({
    id: z.uuid(),
  }),
});

const dataSourceMentionSchema = z.object({
  type: z.literal('data_source'),
  data_source: z.object({
    id: z.uuid(),
    database_id: z.uuid().optional(),
  }),
});

const customEmojiMentionSchema = z.object({
  type: z.literal('custom_emoji'),
  custom_emoji: customEmojiSchema,
});

const linkMentionSchema = z.object({
  type: z.literal('link_mention'),
  link_mention: z.looseObject({
    href: z.string().trim(),
  }),
});

const dateMentionSchema = z.object({
  type: z.literal('date'),
  date: z.object({
    start: notionDateStringSchema,
    end: notionDateStringSchema.nullable(),
    time_zone: z.string().trim().nullish(),
  }),
});

const linkPreviewMentionSchema = z.object({
  type: z.literal('link_preview'),
  link_preview: z.object({
    url: z.url(),
  }),
});

const pageMentionSchema = z.object({
  type: z.literal('page'),
  page: z.object({
    id: z.uuid(),
  }),
});

const templateMentionDateSchema = z.object({
  type: z.literal('template_mention_date'),
  template_mention_date: z.enum(['today', 'now']),
});

const templateMentionUserSchema = z.object({
  type: z.literal('template_mention_user'),
  template_mention_user: z.literal('me'),
});

const templateMentionSchema = z.object({
  type: z.literal('template_mention'),
  template_mention: z.discriminatedUnion('type', [
    templateMentionDateSchema,
    templateMentionUserSchema,
  ]),
});

const userMentionSchema = z.object({
  type: z.literal('user'),
  user: userSchema,
});

const mentionSchema = z.discriminatedUnion('type', [
  customEmojiMentionSchema,
  databaseMentionSchema,
  dataSourceMentionSchema,
  dateMentionSchema,
  linkMentionSchema,
  linkPreviewMentionSchema,
  pageMentionSchema,
  templateMentionSchema,
  userMentionSchema,
]);

/** Text rich text type. */
const textRichTextSchema = z.object({
  type: z.literal('text'),
  text: textContentSchema,
  annotations: annotationsSchema,
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- plain_text must preserve whitespace from Notion API
  plain_text: z.string(),
  href: z.url().nullable(),
});

/** Mention rich text type. */
const mentionRichTextSchema = z.object({
  type: z.literal('mention'),
  mention: mentionSchema,
  annotations: annotationsSchema,
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- plain_text must preserve whitespace from Notion API
  plain_text: z.string(),
  href: z.url().nullable(),
});

/** Equation rich text type. */
const equationRichTextSchema = z.object({
  type: z.literal('equation'),
  equation: z.object({
    // eslint-disable-next-line zod/prefer-string-schema-with-trim -- LaTeX expression must preserve whitespace from Notion API
    expression: z.string(),
  }),
  annotations: annotationsSchema,
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- plain_text must preserve whitespace from Notion API
  plain_text: z.string(),
  href: z.url().nullable(),
});

/**
 * An array of rich text items. Each item is text, a mention, or an equation.
 *
 * @category Rich Text
 */
export const richTextSchema = z.array(
  z.discriminatedUnion('type', [textRichTextSchema, mentionRichTextSchema, equationRichTextSchema]),
);

/**
 * An array of rich text items. Use the `richText` helper to create one.
 *
 * @category Rich Text
 */
export type NotionRichText = z.infer<typeof richTextSchema>;
/**
 * A rich text item that holds text, with an optional link.
 *
 * @category Rich Text
 */
export type TextRichText = z.infer<typeof textRichTextSchema>;
/**
 * A rich text item that mentions an object, such as a user, a page, or a date.
 *
 * @category Rich Text
 */
export type MentionRichText = z.infer<typeof mentionRichTextSchema>;
/**
 * A rich text item that holds a LaTeX equation.
 *
 * @category Rich Text
 */
export type EquationRichText = z.infer<typeof equationRichTextSchema>;
