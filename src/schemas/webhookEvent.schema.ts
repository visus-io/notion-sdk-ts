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

const knownWebhookEventSchema = z.discriminatedUnion('type', [
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.created'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.content_updated'),
    entity: pageEntitySchema,
    data: contentUpdatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.properties_updated'),
    entity: pageEntitySchema,
    data: propertiesUpdatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.moved'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.deleted'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.undeleted'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.locked'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.unlocked'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.permissions_updated'),
    entity: pageEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('page.transcription_block.transcript_deleted'),
    entity: pageEntitySchema,
    data: transcriptDeletedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('database.created'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  /** Notion deprecated this event in API version `2025-09-03`. Use `data_source.content_updated`. */
  z.looseObject({
    ...envelopeShape,
    type: z.literal('database.content_updated'),
    entity: databaseEntitySchema,
    data: contentUpdatedDataSchema,
  }),
  /** Notion deprecated this event in API version `2025-09-03`. Use `data_source.schema_updated`. */
  z.looseObject({
    ...envelopeShape,
    type: z.literal('database.schema_updated'),
    entity: databaseEntitySchema,
    data: schemaUpdatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('database.moved'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('database.deleted'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('database.undeleted'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('data_source.created'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('data_source.content_updated'),
    entity: databaseEntitySchema,
    data: contentUpdatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('data_source.schema_updated'),
    entity: databaseEntitySchema,
    data: schemaUpdatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('data_source.moved'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('data_source.deleted'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('data_source.undeleted'),
    entity: databaseEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('comment.created'),
    entity: commentEntitySchema,
    data: commentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('comment.updated'),
    entity: commentEntitySchema,
    data: commentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('comment.deleted'),
    entity: commentEntitySchema,
    data: commentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('view.created'),
    entity: viewEntitySchema,
    data: viewCreatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('view.updated'),
    entity: viewEntitySchema,
    data: viewUpdatedDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('view.deleted'),
    entity: viewEntitySchema,
    data: parentDataSchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('file_upload.created'),
    entity: fileUploadEntitySchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('file_upload.completed'),
    entity: fileUploadEntitySchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('file_upload.expired'),
    entity: fileUploadEntitySchema,
  }),
  z.looseObject({
    ...envelopeShape,
    type: z.literal('file_upload.upload_failed'),
    entity: fileUploadEntitySchema,
    data: uploadFailedDataSchema,
  }),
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
