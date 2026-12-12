import * as z from 'zod';
import { openEnumSchema } from './shared.schema';

/**
 * Webhook event schemas.
 *
 * Notion sends a webhook event to a connection when content in a workspace changes. An event
 * names the changed object, but it does not contain the new content. Call the API to get the
 * current content.
 *
 * Every API version uses the same payload shapes.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/webhooks-events-delivery
 */

/**
 * The webhook event types that Notion documents. Notion deprecated `database.content_updated`
 * and `database.schema_updated` in API version `2025-09-03`. The `data_source.*` events replace
 * them.
 *
 * @category Webhooks
 */
export const WEBHOOK_EVENT_TYPES = [
  'page.created',
  'page.content_updated',
  'page.properties_updated',
  'page.moved',
  'page.deleted',
  'page.undeleted',
  'page.locked',
  'page.unlocked',
  'page.permissions_updated',
  'page.transcription_block.transcript_deleted',
  'database.created',
  'database.content_updated',
  'database.schema_updated',
  'database.moved',
  'database.deleted',
  'database.undeleted',
  'data_source.created',
  'data_source.content_updated',
  'data_source.schema_updated',
  'data_source.moved',
  'data_source.deleted',
  'data_source.undeleted',
  'comment.created',
  'comment.updated',
  'comment.deleted',
  'view.created',
  'view.updated',
  'view.deleted',
  'file_upload.created',
  'file_upload.completed',
  'file_upload.expired',
  'file_upload.upload_failed',
] as const;
/**
 * @category Webhooks
 */
export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

/** A person or a bot that caused the event, or that has access to the entity. */
const actorSchema = z.looseObject({
  id: z.uuid(),
  type: openEnumSchema(['person', 'bot']),
});

const envelopeShape = {
  /** The unique ID of the event. */
  id: z.string().trim(),
  /** The time of the event. Use it to put events in order. */
  timestamp: z.iso.datetime({ offset: true }),
  workspace_id: z.uuid(),
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- workspace names must preserve whitespace from Notion API
  workspace_name: z.string(),
  subscription_id: z.uuid(),
  integration_id: z.uuid(),
  /** An event that combines several changes can have more than one author. */
  authors: z.array(actorSchema),
  /** The number of the delivery attempt. The first attempt is 1. */
  attempt_number: z.int(),
  /** The API version that Notion used to build the payload. */
  api_version: openEnumSchema(['2022-06-28', '2025-09-03', '2026-03-11', '2026-12-01']),
  /** Only public connections receive this field. */
  accessible_by: z.array(actorSchema).optional(),
};

const pageEntitySchema = z.looseObject({ id: z.uuid(), type: z.literal('page') });
const commentEntitySchema = z.looseObject({ id: z.uuid(), type: z.literal('comment') });
const viewEntitySchema = z.looseObject({ id: z.uuid(), type: z.literal('view') });
const fileUploadEntitySchema = z.looseObject({ id: z.uuid(), type: z.literal('file_upload') });
/** The type is `block` for a linked database. */
const databaseEntitySchema = z.looseObject({
  id: z.uuid(),
  type: openEnumSchema(['database', 'data_source', 'block']),
});

/** The container of the entity. This shape is different from the `parent` of an API response. */
const webhookParentSchema = z.looseObject({
  id: z.uuid(),
  type: openEnumSchema(['space', 'block', 'page', 'database', 'team', 'agent']),
  data_source_id: z.uuid().optional(),
});

const blockReferenceSchema = z.looseObject({
  id: z.uuid(),
  type: openEnumSchema(['page', 'database', 'block']),
});

const parentDataSchema = z.looseObject({ parent: webhookParentSchema });

const contentUpdatedDataSchema = z.looseObject({
  parent: webhookParentSchema,
  updated_blocks: z.array(blockReferenceSchema),
});

const propertiesUpdatedDataSchema = z.looseObject({
  parent: webhookParentSchema,
  /** The IDs of the changed properties. */
  updated_properties: z.array(z.string().trim()),
});

const schemaUpdatedDataSchema = z.looseObject({
  parent: webhookParentSchema,
  updated_properties: z
    .array(
      z.looseObject({
        id: z.string().trim(),
        // eslint-disable-next-line zod/prefer-string-schema-with-trim -- property names must preserve whitespace from Notion API
        name: z.string().nullable(),
        action: openEnumSchema(['created', 'updated', 'deleted']),
      }),
    )
    .optional(),
});

const transcriptDeletedDataSchema = z.looseObject({
  target: blockReferenceSchema,
  transcript_id: z.string().trim().nullable(),
});

const commentDataSchema = z.looseObject({
  parent: blockReferenceSchema,
  page_id: z.uuid(),
  discussion_id: z.uuid(),
  /** Only a comment on a page property has this field. */
  property_id: z.string().trim().optional(),
});

const viewCreatedDataSchema = z.looseObject({
  parent: webhookParentSchema,
  /** The view layout, such as `table` or `board`. */
  view_type: z.string().trim(),
});

const viewUpdatedDataSchema = z.looseObject({
  parent: webhookParentSchema,
  updated_fields: z.array(openEnumSchema(['name', 'filter', 'sorts', 'configuration'])),
});

const uploadFailedDataSchema = z.looseObject({
  file_import_result: z.discriminatedUnion('type', [
    z.looseObject({
      type: z.literal('success'),
      imported_time: z.iso.datetime({ offset: true }),
      success: z.looseObject({}),
    }),
    z.looseObject({
      type: z.literal('error'),
      imported_time: z.iso.datetime({ offset: true }),
      error: z.looseObject({
        type: openEnumSchema([
          'validation_error',
          'internal_system_error',
          'download_error',
          'upload_error',
        ]),
        code: z.string().trim(),
        message: z.string().trim(),
        parameter: z.string().trim().nullable(),
        status_code: z.int().nullable(),
      }),
    }),
  ]),
});

const pageEvent = { entity: pageEntitySchema, data: parentDataSchema };
const databaseEvent = { entity: databaseEntitySchema, data: parentDataSchema };
const commentEvent = { entity: commentEntitySchema, data: commentDataSchema };
const viewEvent = { entity: viewEntitySchema, data: parentDataSchema };
const fileUploadEvent = { entity: fileUploadEntitySchema };

/** Build the schema of one event type from the shared envelope and its own fields. */
function eventSchema<const T extends WebhookEventType, S extends z.ZodRawShape>(
  type: T,
  shape: S,
): z.ZodObject<typeof envelopeShape & { type: z.ZodLiteral<T> } & S, z.core.$loose> {
  return z.looseObject({ ...envelopeShape, type: z.literal(type), ...shape });
}

const knownWebhookEventSchema = z.discriminatedUnion('type', [
  eventSchema('page.created', pageEvent),
  eventSchema('page.content_updated', { ...pageEvent, data: contentUpdatedDataSchema }),
  eventSchema('page.properties_updated', { ...pageEvent, data: propertiesUpdatedDataSchema }),
  eventSchema('page.moved', pageEvent),
  eventSchema('page.deleted', pageEvent),
  eventSchema('page.undeleted', pageEvent),
  eventSchema('page.locked', pageEvent),
  eventSchema('page.unlocked', pageEvent),
  eventSchema('page.permissions_updated', pageEvent),
  eventSchema('page.transcription_block.transcript_deleted', {
    ...pageEvent,
    data: transcriptDeletedDataSchema,
  }),
  eventSchema('database.created', databaseEvent),
  /** Notion deprecated this event in API version `2025-09-03`. Use `data_source.content_updated`. */
  eventSchema('database.content_updated', { ...databaseEvent, data: contentUpdatedDataSchema }),
  /** Notion deprecated this event in API version `2025-09-03`. Use `data_source.schema_updated`. */
  eventSchema('database.schema_updated', { ...databaseEvent, data: schemaUpdatedDataSchema }),
  eventSchema('database.moved', databaseEvent),
  eventSchema('database.deleted', databaseEvent),
  eventSchema('database.undeleted', databaseEvent),
  eventSchema('data_source.created', databaseEvent),
  eventSchema('data_source.content_updated', { ...databaseEvent, data: contentUpdatedDataSchema }),
  eventSchema('data_source.schema_updated', { ...databaseEvent, data: schemaUpdatedDataSchema }),
  eventSchema('data_source.moved', databaseEvent),
  eventSchema('data_source.deleted', databaseEvent),
  eventSchema('data_source.undeleted', databaseEvent),
  eventSchema('comment.created', commentEvent),
  eventSchema('comment.updated', commentEvent),
  eventSchema('comment.deleted', commentEvent),
  eventSchema('view.created', { ...viewEvent, data: viewCreatedDataSchema }),
  eventSchema('view.updated', { ...viewEvent, data: viewUpdatedDataSchema }),
  eventSchema('view.deleted', viewEvent),
  eventSchema('file_upload.created', fileUploadEvent),
  eventSchema('file_upload.completed', fileUploadEvent),
  eventSchema('file_upload.expired', fileUploadEvent),
  eventSchema('file_upload.upload_failed', { ...fileUploadEvent, data: uploadFailedDataSchema }),
]);

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set(WEBHOOK_EVENT_TYPES);

/**
 * An event type that this SDK does not know yet. A known type never matches this schema.
 * The output sets `type` to `'unknown'` and keeps the original value in `unknown_type`, so a
 * check such as `event.type === 'page.created'` narrows the union.
 */
const unknownWebhookEventSchema = z
  .looseObject({
    ...envelopeShape,
    type: z
      .string()
      .trim()
      .refine((type) => !KNOWN_EVENT_TYPES.has(type), {
        error: 'Known webhook event types must match their own schema',
      }),
    entity: z.looseObject({ id: z.string().trim(), type: z.string().trim() }),
    data: z.looseObject({}).optional(),
  })
  .transform(({ type, ...rest }) => ({ ...rest, type: 'unknown' as const, unknown_type: type }));

/**
 * Webhook event. Check `type` to narrow `entity` and `data`. An event type that Notion adds
 * later has `type: 'unknown'`, and `unknown_type` holds the value from Notion.
 *
 * @category Webhooks
 */
export const webhookEventSchema = z.union([knownWebhookEventSchema, unknownWebhookEventSchema]);
/**
 * @category Webhooks
 */
export type NotionWebhookEvent = z.infer<typeof webhookEventSchema>;
/**
 * The payload of one webhook event type.
 *
 * @example
 * ```ts
 * function onComment(event: WebhookEventOf<'comment.created'>) {
 *   console.log(event.data.discussion_id);
 * }
 * ```
 *
 * @category Webhooks
 */
export type WebhookEventOf<T extends WebhookEventType> = Extract<NotionWebhookEvent, { type: T }>;

/**
 * The request that Notion sends one time when you create a webhook subscription. Enter the
 * token in the connection settings to activate the subscription. Keep the token, because it is
 * also the key for the signature of each event.
 *
 * @category Webhooks
 */
export const webhookVerificationSchema = z.looseObject({
  verification_token: z.string().trim().min(1),
});
/**
 * @category Webhooks
 */
export type WebhookVerification = z.infer<typeof webhookVerificationSchema>;
