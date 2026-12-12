import * as z from 'zod';
import { NOTION_COLORS } from './colors';
import { richTextSchema } from './richText.schema';
import { notionDateStringSchema } from './shared.schema';
import { peopleEntrySchema, userSchema } from './user.schema';

/**
 * Page property value schemas.
 *
 * These schemas define the data values in page properties (database columns).
 * Property objects define the schema and configuration instead.
 * This file supports 23 property types, including title, rich text, number, and select.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/page-property-values
 */

/** Checkbox property. */
const checkboxPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('checkbox'),
  checkbox: z.boolean(),
});

/** Created by property. */
const createdByPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('created_by'),
  created_by: userSchema,
});

/** Created time property. */
const createdTimePropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('created_time'),
  created_time: notionDateStringSchema,
});

/** Date property. */
const datePropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('date'),
  date: z
    .object({
      start: notionDateStringSchema,
      end: notionDateStringSchema.nullable(),
      time_zone: z.string().trim().nullable(),
    })
    .nullable(),
});

/** Email property. */
const emailPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('email'),
  email: z.string().trim().nullable(),
});

/** Files property. */
const filesPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('files'),
  files: z.array(
    z.object({
      name: z.string().trim(),
      type: z.enum(['external', 'file', 'file_upload']),
      external: z.object({ url: z.url() }).optional(),
      file: z.object({ url: z.url(), expiry_time: notionDateStringSchema }).optional(),
      file_upload: z.object({ id: z.uuid() }).optional(),
    }),
  ),
});

/** Formula property. */
const formulaPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('formula'),
  formula: z.discriminatedUnion('type', [
    z.object({ type: z.literal('boolean'), boolean: z.boolean() }),
    z.object({
      type: z.literal('date'),
      date: z.object({
        start: notionDateStringSchema,
        end: notionDateStringSchema.nullable(),
        time_zone: z.string().trim().nullable(),
      }),
    }),
    z.object({ type: z.literal('number'), number: z.number().nullable() }),
    z.object({ type: z.literal('string'), string: z.string().trim().nullable() }),
    z.object({ type: z.literal('unsupported'), unsupported: z.object({}) }),
  ]),
});

/** Last edited by property. */
const lastEditedByPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('last_edited_by'),
  last_edited_by: userSchema,
});

/** Last edited time property. */
const lastEditedTimePropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('last_edited_time'),
  last_edited_time: notionDateStringSchema,
});

/** Multi-select property. */
const multiSelectPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('multi_select'),
  multi_select: z.array(
    z.object({
      id: z.string().trim(),
      name: z.string().trim(),
      color: z.enum(NOTION_COLORS),
    }),
  ),
});

/** Number property. */
const numberPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('number'),
  number: z.number().nullable(),
});

/** People property. Each entry is a user or a permission group. */
const peoplePropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('people'),
  people: z.array(peopleEntrySchema),
});

/** Phone number property. */
const phoneNumberPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('phone_number'),
  phone_number: z.string().trim().nullable(),
});

/** Place property. Unknown keys on the location value pass through. */
const placePropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('place'),
  place: z
    .looseObject({
      name: z.string().trim().optional(),
      address: z.string().trim().optional(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
      google_place_id: z.string().trim().optional(),
    })
    .nullable(),
});

/** Relation property. */
const relationPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('relation'),
  relation: z.array(z.object({ id: z.uuid() })),
  has_more: z.boolean(),
});

/** Rich text property. */
const richTextPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('rich_text'),
  rich_text: richTextSchema,
});

/** Rollup property. */
const rollupPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('rollup'),
  rollup: z.object({
    type: z.enum(['number', 'date', 'array', 'incomplete', 'unsupported']),
    function: z.enum([
      'average',
      'checked',
      'count',
      'count_per_group',
      'count_values',
      'date_range',
      'earliest_date',
      'empty',
      'latest_date',
      'max',
      'median',
      'min',
      'not_empty',
      'percent_checked',
      'percent_empty',
      'percent_not_empty',
      'percent_per_group',
      'percent_unchecked',
      'range',
      'show_original',
      'show_unique',
      'sum',
      'unchecked',
      'unique',
    ]),
    number: z.number().nullish(),
    date: z
      .object({
        start: notionDateStringSchema,
        end: notionDateStringSchema.nullable(),
        time_zone: z.string().trim().nullable(),
      })
      .nullish(),
    array: z.array(z.unknown()).optional(),
  }),
});

/** Select property. */
const selectPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('select'),
  select: z
    .object({
      id: z.string().trim(),
      name: z.string().trim(),
      color: z.enum(NOTION_COLORS),
    })
    .nullable(),
});

/** Status property. */
const statusPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('status'),
  status: z
    .object({
      id: z.string().trim(),
      name: z.string().trim(),
      color: z.enum(NOTION_COLORS),
    })
    .nullable(),
});

/** Title property. */
const titlePropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('title'),
  title: richTextSchema,
});

/** URL property. */
const urlPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('url'),
  url: z.url().nullable(),
});

/** Unique ID property. */
const uniqueIdPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('unique_id'),
  unique_id: z.object({
    number: z.int(),
    prefix: z.string().trim().nullable(),
  }),
});

/** Verification property. */
const verificationPropertySchema = z.object({
  id: z.string().trim(),
  type: z.literal('verification'),
  verification: z
    .object({
      state: z.enum(['verified', 'unverified']),
      verified_by: userSchema.nullable(),
      date: z
        .object({
          start: notionDateStringSchema,
          end: notionDateStringSchema.nullable(),
          time_zone: z.string().trim().nullable(),
        })
        .nullable(),
    })
    .nullable(),
});

/**
 * The value of one page property. `type` names the property type. The key with the same name
 * holds the value.
 *
 * @category Page Properties
 */
export const pagePropertiesSchema = z.discriminatedUnion('type', [
  checkboxPropertySchema,
  createdByPropertySchema,
  createdTimePropertySchema,
  datePropertySchema,
  emailPropertySchema,
  filesPropertySchema,
  formulaPropertySchema,
  lastEditedByPropertySchema,
  lastEditedTimePropertySchema,
  multiSelectPropertySchema,
  numberPropertySchema,
  peoplePropertySchema,
  phoneNumberPropertySchema,
  placePropertySchema,
  relationPropertySchema,
  richTextPropertySchema,
  rollupPropertySchema,
  selectPropertySchema,
  statusPropertySchema,
  titlePropertySchema,
  urlPropertySchema,
  uniqueIdPropertySchema,
  verificationPropertySchema,
]);

/**
 * The value of one page property, of any type. Check `type` to narrow it.
 *
 * @category Page Properties
 */
export type NotionPageProperties = z.infer<typeof pagePropertiesSchema>;
/**
 * The value of a `checkbox` page property: `true` or `false`.
 *
 * @category Page Properties
 */
export type CheckboxProperty = z.infer<typeof checkboxPropertySchema>;
/**
 * The value of a `created_by` page property: the user who created the page.
 *
 * @category Page Properties
 */
export type CreatedByProperty = z.infer<typeof createdByPropertySchema>;
/**
 * The value of a `created_time` page property: the time when the page was created.
 *
 * @category Page Properties
 */
export type CreatedTimeProperty = z.infer<typeof createdTimePropertySchema>;
/**
 * The value of a `date` page property: a date or a date range, or `null`.
 *
 * @category Page Properties
 */
export type DateProperty = z.infer<typeof datePropertySchema>;
/**
 * The value of an `email` page property: an email address, or `null`.
 *
 * @category Page Properties
 */
export type EmailProperty = z.infer<typeof emailPropertySchema>;
/**
 * The value of a `files` page property: an array of files.
 *
 * @category Page Properties
 */
export type FilesProperty = z.infer<typeof filesPropertySchema>;
/**
 * The value of a `formula` page property: a computed boolean, date, number, or string.
 *
 * @category Page Properties
 */
export type FormulaProperty = z.infer<typeof formulaPropertySchema>;
/**
 * The value of a `last_edited_by` page property: the user who last edited the page.
 *
 * @category Page Properties
 */
export type LastEditedByProperty = z.infer<typeof lastEditedByPropertySchema>;
/**
 * The value of a `last_edited_time` page property: the time of the last edit.
 *
 * @category Page Properties
 */
export type LastEditedTimeProperty = z.infer<typeof lastEditedTimePropertySchema>;
/**
 * The value of a `multi_select` page property: an array of the selected options.
 *
 * @category Page Properties
 */
export type MultiSelectProperty = z.infer<typeof multiSelectPropertySchema>;
/**
 * The value of a `number` page property: a number, or `null`.
 *
 * @category Page Properties
 */
export type NumberProperty = z.infer<typeof numberPropertySchema>;
/**
 * The value of a `people` page property: an array of users and permission groups.
 *
 * @category Page Properties
 */
export type PeopleProperty = z.infer<typeof peoplePropertySchema>;
/**
 * The value of a `phone_number` page property: a phone number, or `null`.
 *
 * @category Page Properties
 */
export type PhoneNumberProperty = z.infer<typeof phoneNumberPropertySchema>;
/**
 * The value of a `place` page property: a location, or `null`.
 *
 * @category Page Properties
 */
export type PlaceProperty = z.infer<typeof placePropertySchema>;
/**
 * The value of a `relation` page property: an array of page IDs. If `has_more` is `true`, the
 * array is incomplete.
 *
 * @category Page Properties
 */
export type RelationProperty = z.infer<typeof relationPropertySchema>;
/**
 * The value of a `rich_text` page property: an array of rich text items.
 *
 * @category Page Properties
 */
export type RichTextProperty = z.infer<typeof richTextPropertySchema>;
/**
 * The value of a `rollup` page property: a value that Notion computes from related pages.
 *
 * @category Page Properties
 */
export type RollupProperty = z.infer<typeof rollupPropertySchema>;
/**
 * The value of a `select` page property: the selected option, or `null`.
 *
 * @category Page Properties
 */
export type SelectProperty = z.infer<typeof selectPropertySchema>;
/**
 * The value of a `status` page property: the current status, or `null`.
 *
 * @category Page Properties
 */
export type StatusProperty = z.infer<typeof statusPropertySchema>;
/**
 * The value of a `title` page property: the page title, as rich text.
 *
 * @category Page Properties
 */
export type TitleProperty = z.infer<typeof titlePropertySchema>;
/**
 * The value of a `url` page property: a URL, or `null`.
 *
 * @category Page Properties
 */
export type UrlProperty = z.infer<typeof urlPropertySchema>;
/**
 * The value of a `unique_id` page property: a number with an optional prefix.
 *
 * @category Page Properties
 */
export type UniqueIdProperty = z.infer<typeof uniqueIdPropertySchema>;
/**
 * The value of a `verification` page property: the verification state, or `null`.
 *
 * @category Page Properties
 */
export type VerificationProperty = z.infer<typeof verificationPropertySchema>;
