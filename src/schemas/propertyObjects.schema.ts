import * as z from 'zod';

/**
 * Data source property objects define the schema and configuration for a data source.
 * Page property values contain the actual data instead.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/property-object
 */

/** Valid color values for select, multi_select, and status options */
const colorSchema = z.enum([
  'blue',
  'brown',
  'default',
  'gray',
  'green',
  'orange',
  'pink',
  'purple',
  'red',
  'yellow',
]);

/** Option for select and multi_select properties */
const selectOptionSchema = z.object({
  id: z.string().trim(),
  name: z.string().trim(),
  color: colorSchema,
});

/** Checkbox property configuration (empty object) */
const checkboxPropertySchema = z.object({
  type: z.literal('checkbox'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  checkbox: z.object({}),
});

/** Created by property configuration (empty object) */
const createdByPropertySchema = z.object({
  type: z.literal('created_by'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  created_by: z.object({}),
});

/** Created time property configuration (empty object) */
const createdTimePropertySchema = z.object({
  type: z.literal('created_time'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  created_time: z.object({}),
});

/** Date property configuration (empty object) */
const datePropertySchema = z.object({
  type: z.literal('date'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  date: z.object({}),
});

/** Email property configuration (empty object) */
const emailPropertySchema = z.object({
  type: z.literal('email'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  email: z.object({}),
});

/** Files property configuration (empty object) */
const filesPropertySchema = z.object({
  type: z.literal('files'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  files: z.object({}),
});

/** Formula property configuration */
const formulaPropertySchema = z.object({
  type: z.literal('formula'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  formula: z.object({
    expression: z.string().trim(),
  }),
});

/** Last edited by property configuration (empty object) */
const lastEditedByPropertySchema = z.object({
  type: z.literal('last_edited_by'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  last_edited_by: z.object({}),
});

/** Last edited time property configuration (empty object) */
const lastEditedTimePropertySchema = z.object({
  type: z.literal('last_edited_time'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  last_edited_time: z.object({}),
});

/** Multi-select property configuration */
const multiSelectPropertySchema = z.object({
  type: z.literal('multi_select'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  multi_select: z.object({
    options: z.array(selectOptionSchema),
  }),
});

/** Number format options */
const numberFormatSchema = z.enum([
  'argentine_peso',
  'baht',
  'australian_dollar',
  'canadian_dollar',
  'chilean_peso',
  'colombian_peso',
  'danish_krone',
  'dirham',
  'dollar',
  'euro',
  'forint',
  'franc',
  'hong_kong_dollar',
  'koruna',
  'krona',
  'leu',
  'lira',
  'mexican_peso',
  'new_taiwan_dollar',
  'new_zealand_dollar',
  'norwegian_krone',
  'number',
  'number_with_commas',
  'percent',
  'philippine_peso',
  'pound',
  'peruvian_sol',
  'rand',
  'real',
  'ringgit',
  'riyal',
  'ruble',
  'rupee',
  'rupiah',
  'shekel',
  'singapore_dollar',
  'uruguayan_peso',
  'yen',
  'yuan',
  'won',
  'zloty',
]);

/** Number property configuration */
const numberPropertySchema = z.object({
  type: z.literal('number'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  number: z.object({
    format: numberFormatSchema,
  }),
});

/** People property configuration (empty object) */
const peoplePropertySchema = z.object({
  type: z.literal('people'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  people: z.object({}),
});

/** Phone number property configuration (empty object) */
const phoneNumberPropertySchema = z.object({
  type: z.literal('phone_number'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  phone_number: z.object({}),
});

/** Place property configuration (empty object) */
const placePropertySchema = z.object({
  type: z.literal('place'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  place: z.object({}),
});

/** Relation property configuration */
const relationPropertySchema = z.object({
  type: z.literal('relation'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  relation: z.object({
    data_source_id: z.uuid(),
    synced_property_id: z.string().trim(),
    synced_property_name: z.string().trim(),
  }),
});

/** Rich text property configuration (empty object) */
const richTextPropertySchema = z.object({
  type: z.literal('rich_text'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  rich_text: z.object({}),
});

/** Rollup function options */
const rollupFunctionSchema = z.enum([
  'average',
  'checked',
  'count_per_group',
  'count',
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
  'unchecked',
  'unique',
  'show_original',
  'show_unique',
  'sum',
]);

/** Rollup property configuration */
const rollupPropertySchema = z.object({
  type: z.literal('rollup'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  rollup: z.object({
    rollup_property_name: z.string().trim(),
    relation_property_name: z.string().trim(),
    rollup_property_id: z.string().trim(),
    relation_property_id: z.string().trim(),
    function: rollupFunctionSchema,
  }),
});

/** Select property configuration */
const selectPropertySchema = z.object({
  type: z.literal('select'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  select: z.object({
    options: z.array(selectOptionSchema),
  }),
});

/** Status option for status properties */
const statusOptionSchema = z.object({
  id: z.string().trim(),
  name: z.string().trim(),
  color: colorSchema,
});

/** Status group for status properties */
const statusGroupSchema = z.object({
  id: z.string().trim(),
  name: z.string().trim(),
  color: colorSchema,
  option_ids: z.array(z.string().trim()),
});

/** Status property configuration */
const statusPropertySchema = z.object({
  type: z.literal('status'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  status: z.object({
    options: z.array(statusOptionSchema),
    groups: z.array(statusGroupSchema),
    /** Read-only. The option name that Notion shows when a page has no status, or `null`. */
    default_option: z.string().trim().nullish(),
  }),
});

/** Title property configuration (empty object). Every data source requires exactly one. */
const titlePropertySchema = z.object({
  type: z.literal('title'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  title: z.object({}),
});

/** URL property configuration (empty object) */
const urlPropertySchema = z.object({
  type: z.literal('url'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  url: z.object({}),
});

/** Unique ID property configuration */
const uniqueIdPropertySchema = z.object({
  type: z.literal('unique_id'),
  id: z.string().trim(),
  name: z.string().trim(),
  description: z.string().trim().optional(),
  unique_id: z.object({
    prefix: z.string().trim().optional(),
  }),
});

/**
 * Discriminated union of all data source property object types.
 * Together they define the configuration for a data source, not the values.
 *
 * @category Page Properties
 */
export const propertyObjectSchema = z.discriminatedUnion('type', [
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
]);

/**
 * Record of property objects keyed by property name.
 *
 * @category Page Properties
 */
// Do not trim: property names can carry significant leading/trailing spaces.
export const propertiesObjectSchema = z.record(z.string(), propertyObjectSchema);

/**
 * The configuration of one data source property, of any type. Check `type` to narrow it.
 *
 * @category Page Properties
 */
export type NotionPropertyObject = z.infer<typeof propertyObjectSchema>;
/**
 * The configuration of all the properties of a data source. Each key is a property name.
 *
 * @category Page Properties
 */
export type NotionPropertiesObject = z.infer<typeof propertiesObjectSchema>;

// Export individual property types for convenience
/**
 * The configuration of a `checkbox` data source property.
 *
 * @category Page Properties
 */
export type CheckboxPropertyObject = z.infer<typeof checkboxPropertySchema>;
/**
 * The configuration of a `created_by` data source property.
 *
 * @category Page Properties
 */
export type CreatedByPropertyObject = z.infer<typeof createdByPropertySchema>;
/**
 * The configuration of a `created_time` data source property.
 *
 * @category Page Properties
 */
export type CreatedTimePropertyObject = z.infer<typeof createdTimePropertySchema>;
/**
 * The configuration of a `date` data source property.
 *
 * @category Page Properties
 */
export type DatePropertyObject = z.infer<typeof datePropertySchema>;
/**
 * The configuration of an `email` data source property.
 *
 * @category Page Properties
 */
export type EmailPropertyObject = z.infer<typeof emailPropertySchema>;
/**
 * The configuration of a `files` data source property.
 *
 * @category Page Properties
 */
export type FilesPropertyObject = z.infer<typeof filesPropertySchema>;
/**
 * The configuration of a `formula` data source property. It holds the formula expression.
 *
 * @category Page Properties
 */
export type FormulaPropertyObject = z.infer<typeof formulaPropertySchema>;
/**
 * The configuration of a `last_edited_by` data source property.
 *
 * @category Page Properties
 */
export type LastEditedByPropertyObject = z.infer<typeof lastEditedByPropertySchema>;
/**
 * The configuration of a `last_edited_time` data source property.
 *
 * @category Page Properties
 */
export type LastEditedTimePropertyObject = z.infer<typeof lastEditedTimePropertySchema>;
/**
 * The configuration of a `multi_select` data source property. It holds the available options.
 *
 * @category Page Properties
 */
export type MultiSelectPropertyObject = z.infer<typeof multiSelectPropertySchema>;
/**
 * The configuration of a `number` data source property. It holds the number format.
 *
 * @category Page Properties
 */
export type NumberPropertyObject = z.infer<typeof numberPropertySchema>;
/**
 * The configuration of a `people` data source property.
 *
 * @category Page Properties
 */
export type PeoplePropertyObject = z.infer<typeof peoplePropertySchema>;
/**
 * The configuration of a `phone_number` data source property.
 *
 * @category Page Properties
 */
export type PhoneNumberPropertyObject = z.infer<typeof phoneNumberPropertySchema>;
/**
 * The configuration of a `place` data source property.
 *
 * @category Page Properties
 */
export type PlacePropertyObject = z.infer<typeof placePropertySchema>;
/**
 * The configuration of a `relation` data source property. It holds the ID of the related data
 * source.
 *
 * @category Page Properties
 */
export type RelationPropertyObject = z.infer<typeof relationPropertySchema>;
/**
 * The configuration of a `rich_text` data source property.
 *
 * @category Page Properties
 */
export type RichTextPropertyObject = z.infer<typeof richTextPropertySchema>;
/**
 * The configuration of a `rollup` data source property. It holds the relation, the source
 * property, and the function.
 *
 * @category Page Properties
 */
export type RollupPropertyObject = z.infer<typeof rollupPropertySchema>;
/**
 * The configuration of a `select` data source property. It holds the available options.
 *
 * @category Page Properties
 */
export type SelectPropertyObject = z.infer<typeof selectPropertySchema>;
/**
 * The configuration of a `status` data source property. It holds the options and the groups.
 *
 * @category Page Properties
 */
export type StatusPropertyObject = z.infer<typeof statusPropertySchema>;
/**
 * The configuration of a `title` data source property. Each data source has exactly one title
 * property.
 *
 * @category Page Properties
 */
export type TitlePropertyObject = z.infer<typeof titlePropertySchema>;
/**
 * The configuration of a `url` data source property.
 *
 * @category Page Properties
 */
export type UrlPropertyObject = z.infer<typeof urlPropertySchema>;
/**
 * The configuration of a `unique_id` data source property. It holds the optional prefix.
 *
 * @category Page Properties
 */
export type UniqueIdPropertyObject = z.infer<typeof uniqueIdPropertySchema>;
