import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { NotionAPIError } from '../errors';
import { Block } from '../models';
import { Notion } from '../notion';
import { buildBlockResponse, buildErrorBody } from '../testUtils/fixtures';
import { useMswServer } from '../testUtils/mswLifecycle';
import { NOTION_TEST_AUTH_TOKEN, NOTION_TEST_BASE_URL, server } from '../testUtils/mswServer';

useMswServer();

describe('BlocksAPI integration', () => {
  let notion: Notion;

  beforeEach(() => {
    notion = new Notion({ auth: NOTION_TEST_AUTH_TOKEN, baseUrl: NOTION_TEST_BASE_URL });
  });
  const blockId = '123e4567-e89b-12d3-a456-426614174000';

  // ---------------------------------------------------------------------------
  // Happy path
  // ---------------------------------------------------------------------------

  describe('retrieve', () => {
    it('should retrieve a block over the network and send the fixed request headers', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/blocks/${blockId}`, ({ request }) => {
          expect(request.headers.get('Notion-Version')).toBe('2026-12-01');
          expect(request.headers.get('Authorization')).toBe(`Bearer ${NOTION_TEST_AUTH_TOKEN}`);
          return HttpResponse.json(buildBlockResponse({ id: blockId }));
        }),
      );

      const result = await notion.blocks.retrieve(blockId);

      expect(result).toBeInstanceOf(Block);
      expect(result.id).toBe(blockId);
    });
  });

  describe('update', () => {
    it('should update a block', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/blocks/${blockId}`, () =>
          HttpResponse.json(buildBlockResponse({ id: blockId })),
        ),
      );

      const result = await notion.blocks.update(blockId, {
        paragraph: { rich_text: [] },
      });

      expect(result).toBeInstanceOf(Block);
    });
  });

  describe('delete', () => {
    it('should archive a block', async () => {
      server.use(
        http.delete(`${NOTION_TEST_BASE_URL}/v1/blocks/${blockId}`, () =>
          HttpResponse.json(buildBlockResponse({ id: blockId, in_trash: true })),
        ),
      );

      const result = await notion.blocks.delete(blockId);

      expect(result).toBeInstanceOf(Block);
      expect(result.inTrash).toBe(true);
    });
  });

  describe('children.list', () => {
    it('should list a paginated list of children blocks', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/blocks/${blockId}/children`, () =>
          HttpResponse.json({
            object: 'list',
            results: [buildBlockResponse()],
            next_cursor: null,
            has_more: false,
            type: 'block',
          }),
        ),
      );

      const result = await notion.blocks.children.list(blockId);

      expect(result.results).toHaveLength(1);
      expect(result.results[0]).toBeInstanceOf(Block);
      expect(result.has_more).toBe(false);
    });
  });

  describe('children.append', () => {
    it('should append children blocks to a parent block', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/blocks/${blockId}/children`, () =>
          HttpResponse.json({
            object: 'list',
            results: [buildBlockResponse()],
            next_cursor: null,
            has_more: false,
            type: 'block',
          }),
        ),
      );

      const result = await notion.blocks.children.append(blockId, {
        children: [
          {
            type: 'paragraph',
            paragraph: { rich_text: [{ type: 'text', text: { content: 'Hi' } }] },
          },
        ],
      });

      expect(result.results).toHaveLength(1);
      expect(result.results[0]).toBeInstanceOf(Block);
    });
  });

  describe('meetingNotes.query', () => {
    it('should query meeting notes with filter, sort, and limit', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/blocks/meeting_notes/query`, async ({ request }) => {
          const body = (await request.json()) as {
            filter?: unknown;
            sort?: unknown;
            limit?: number;
          };
          expect(body.filter).toEqual({
            operator: 'and',
            filters: [{ property: 'title', filter: { operator: 'contains', value: 'sync' } }],
          });
          expect(body.sort).toEqual([{ property: 'created_time', direction: 'descending' }]);
          expect(body.limit).toBe(10);

          return HttpResponse.json({
            results: [
              buildBlockResponse({
                type: 'meeting_notes',
                meeting_notes: {
                  title: [],
                  status: 'in_progress',
                  children: {},
                },
              }),
            ],
            has_more: false,
          });
        }),
      );

      const result = await notion.blocks.meetingNotes.query({
        filter: {
          operator: 'and',
          filters: [{ property: 'title', filter: { operator: 'contains', value: 'sync' } }],
        },
        sort: [{ property: 'created_time', direction: 'descending' }],
        limit: 10,
      });

      expect(result.results).toHaveLength(1);
      expect(result.results[0]).toBeInstanceOf(Block);
      expect(result.hasMore).toBe(false);
    });

    it('should return an empty result set when there are no matches', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/blocks/meeting_notes/query`, () =>
          HttpResponse.json({ results: [], has_more: false }),
        ),
      );

      const result = await notion.blocks.meetingNotes.query();

      expect(result.results).toHaveLength(0);
      expect(result.hasMore).toBe(false);
    });

    it('should propagate request_status when capped at the result limit', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/blocks/meeting_notes/query`, () =>
          HttpResponse.json({
            results: [],
            has_more: false,
            request_status: { type: 'incomplete', incomplete_reason: 'query_result_limit_reached' },
          }),
        ),
      );

      const result = await notion.blocks.meetingNotes.query();

      expect(result.requestStatus).toEqual({
        type: 'incomplete',
        incomplete_reason: 'query_result_limit_reached',
      });
    });
  });

  // ---------------------------------------------------------------------------
  // Changelog 2026-10 / 2026-11 additions
  // ---------------------------------------------------------------------------

  describe('changelog additions', () => {
    it('should send notifications when appending children', async () => {
      const parentId = '923e4567-e89b-12d3-a456-426614174000';
      server.use(
        http.patch(
          `${NOTION_TEST_BASE_URL}/v1/blocks/${parentId}/children`,
          async ({ request }) => {
            const body = (await request.json()) as Record<string, unknown>;
            expect(body.notifications).toEqual({ mode: 'silent' });
            return HttpResponse.json({
              object: 'list',
              results: [buildBlockResponse()],
              next_cursor: null,
              has_more: false,
              type: 'block',
              block: {},
            });
          },
        ),
      );

      const result = await notion.blocks.children.append(parentId, {
        children: [{ type: 'paragraph', paragraph: { rich_text: [] } }],
        notifications: { mode: 'silent' },
      });

      expect(result.results[0]).toBeInstanceOf(Block);
    });
  });

  describe('meetingNotes.create / update', () => {
    const calendarEvent = {
      calendar: { account_id: 'account-1', calendar_id: 'calendar-1' },
      event_id: 'event-1',
    };

    const meetingNoteBlock = (): Record<string, unknown> => {
      const { parent: _parent, paragraph: _paragraph, ...base } = buildBlockResponse();
      return {
        ...base,
        type: 'meeting_notes',
        meeting_notes: {
          is_full_page: true,
          status: 'notes_ready',
          calendar_event: { event_id: 'event-1' },
        },
      };
    };

    it('should POST a meeting note and parse a block without a parent', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/meeting_notes`, async ({ request }) => {
          expect(await request.json()).toEqual({ calendar_event: calendarEvent });
          return HttpResponse.json({
            object: 'meeting_note_page_result',
            meeting_note: meetingNoteBlock(),
            created: true,
          });
        }),
      );

      const result = await notion.blocks.meetingNotes.create({ calendar_event: calendarEvent });

      expect(result.created).toBe(true);
      expect(result.meeting_note.meeting_notes?.calendar_event?.event_id).toBe('event-1');
    });

    it('should PATCH a meeting note and return the other linked meeting notes', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/meeting_notes/${blockId}`, async ({ request }) => {
          expect(await request.json()).toEqual({
            calendar_event: calendarEvent,
            allow_other_meeting_notes: true,
          });
          return HttpResponse.json({
            object: 'meeting_note_page_result',
            meeting_note: meetingNoteBlock(),
            other_meeting_note_ids: ['323e4567-e89b-12d3-a456-426614174000'],
          });
        }),
      );

      const result = await notion.blocks.meetingNotes.update(blockId, {
        calendar_event: calendarEvent,
        allow_other_meeting_notes: true,
      });

      expect(result.other_meeting_note_ids).toEqual(['323e4567-e89b-12d3-a456-426614174000']);
    });

    it('should throw a NotionAPIError on a 409 when other meeting notes use the event', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/meeting_notes/${blockId}`, () =>
          HttpResponse.json(buildErrorBody(409, 'conflict_error', 'Other meeting notes exist'), {
            status: 409,
          }),
        ),
      );

      try {
        await notion.blocks.meetingNotes.update(blockId, { calendar_event: calendarEvent });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).status).toBe(409);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Error path
  // ---------------------------------------------------------------------------

  describe('error handling', () => {
    it('should throw a NotionAPIError with isNotFound() on a 404 response', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/blocks/unknown-id`, () =>
          HttpResponse.json(buildErrorBody(404, 'object_not_found', 'Block not found'), {
            status: 404,
          }),
        ),
      );

      try {
        await notion.blocks.retrieve('unknown-id');
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).isNotFound()).toBe(true);
      }
    });
  });
});
