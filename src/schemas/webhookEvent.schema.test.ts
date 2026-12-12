import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  WEBHOOK_EVENT_TYPES,
  type WebhookEventOf,
  webhookEventSchema,
  webhookVerificationSchema,
} from './webhookEvent.schema';
import { buildWebhookEvent } from '../testUtils/fixtures';

const ENTITY_ID = '153104cd-477e-809d-8dc4-ff2d96ae3090';

describe('webhookEventSchema', () => {
  // ---------------------------------------------------------------------------
  // Known events
  // ---------------------------------------------------------------------------

  describe('known events', () => {
    it('should list the 32 documented event types', () => {
      expect(new Set(WEBHOOK_EVENT_TYPES).size).toBe(32);
    });

    it.each(WEBHOOK_EVENT_TYPES)('should parse %s without data loss', (type) => {
      const payload = buildWebhookEvent(type);

      expect(webhookEventSchema.parse(payload)).toEqual(payload);
    });

    it('should narrow data by event type', () => {
      const event = webhookEventSchema.parse(buildWebhookEvent('comment.created'));

      if (event.type !== 'comment.created') {
        expect.unreachable('Expected a comment.created event');
      }
      expectTypeOf(event.data.discussion_id).toEqualTypeOf<string>();
      expectTypeOf<
        WebhookEventOf<'page.properties_updated'>['data']['updated_properties']
      >().toEqualTypeOf<string[]>();
      expect(event.data.discussion_id).toBe('9d6d26bd-2b1f-4a81-a62f-71e13cbdb99b');
    });

    it('should parse an event without accessible_by', () => {
      const result = webhookEventSchema.parse(
        buildWebhookEvent('page.created', { accessible_by: undefined }),
      );

      expect(result.accessible_by).toBeUndefined();
    });

    it('should parse a linked database, which has a block entity', () => {
      const result = webhookEventSchema.parse(
        buildWebhookEvent('database.created', { entity: { id: ENTITY_ID, type: 'block' } }),
      );

      expect(result.type).toBe('database.created');
      expect(result.entity.type).toBe('block');
    });

    it('should parse a schema update without updated_properties', () => {
      const payload = buildWebhookEvent('data_source.schema_updated', {
        data: { parent: { id: ENTITY_ID, type: 'database', data_source_id: ENTITY_ID } },
      });

      expect(webhookEventSchema.parse(payload)).toEqual(payload);
    });

    it('should parse a null transcript_id', () => {
      const payload = buildWebhookEvent('page.transcription_block.transcript_deleted', {
        data: { target: { id: ENTITY_ID, type: 'block' }, transcript_id: null },
      });

      expect(webhookEventSchema.parse(payload)).toEqual(payload);
    });

    it('should parse the property_id of a property comment', () => {
      const payload = buildWebhookEvent('comment.created', {
        data: {
          parent: { id: ENTITY_ID, type: 'page' },
          page_id: ENTITY_ID,
          discussion_id: ENTITY_ID,
          property_id: 'XGe%40',
        },
      });

      expect(webhookEventSchema.parse(payload)).toEqual(payload);
    });

    it('should parse a success import result', () => {
      const payload = buildWebhookEvent('file_upload.upload_failed', {
        data: {
          file_import_result: {
            type: 'success',
            imported_time: '2026-12-01T12:00:00.000Z',
            success: {},
          },
        },
      });

      expect(webhookEventSchema.parse(payload)).toEqual(payload);
    });
  });

  // ---------------------------------------------------------------------------
  // Additions that Notion can make later
  // ---------------------------------------------------------------------------

  describe('forward compatibility', () => {
    it('should parse a new event type as unknown', () => {
      const result = webhookEventSchema.parse({
        ...buildWebhookEvent('page.created'),
        type: 'agent.created',
        entity: { id: 'agent-1', type: 'agent' },
        data: { reason: 'new' },
      });

      expect(result).toMatchObject({
        type: 'unknown',
        unknown_type: 'agent.created',
        entity: { id: 'agent-1', type: 'agent' },
        data: { reason: 'new' },
      });
    });

    it('should parse a new event type without data', () => {
      const result = webhookEventSchema.parse({
        ...buildWebhookEvent('file_upload.created'),
        type: 'file_upload.archived',
      });

      expect(result.type).toBe('unknown');
    });

    it('should accept new enum values and keep new fields', () => {
      const payload = buildWebhookEvent('view.updated', {
        api_version: '2027-06-01',
        authors: [{ id: ENTITY_ID, type: 'agent' }],
        data: {
          parent: { id: ENTITY_ID, type: 'collection' },
          updated_fields: ['layout'],
          extra: true,
        },
        region: 'eu',
      });

      expect(webhookEventSchema.parse(payload)).toEqual(payload);
    });
  });

  // ---------------------------------------------------------------------------
  // Invalid events
  // ---------------------------------------------------------------------------

  describe('invalid events', () => {
    it.each([
      ['missing data', buildWebhookEvent('page.created', { data: undefined })],
      [
        'the wrong entity type',
        buildWebhookEvent('page.created', { entity: { id: ENTITY_ID, type: 'view' } }),
      ],
      ['a missing envelope field', buildWebhookEvent('page.created', { workspace_id: undefined })],
      ['an invalid timestamp', buildWebhookEvent('page.created', { timestamp: 'yesterday' })],
    ])('should reject a known event with %s', (_label, payload) => {
      expect(webhookEventSchema.safeParse(payload).success).toBe(false);
    });
  });
});

describe('webhookVerificationSchema', () => {
  it('should parse the verification request', () => {
    expect(webhookVerificationSchema.parse({ verification_token: 'secret_test' })).toEqual({
      verification_token: 'secret_test',
    });
  });

  it('should reject an empty token and an event', () => {
    expect(webhookVerificationSchema.safeParse({ verification_token: '' }).success).toBe(false);
    expect(webhookVerificationSchema.safeParse(buildWebhookEvent('page.created')).success).toBe(
      false,
    );
  });
});
