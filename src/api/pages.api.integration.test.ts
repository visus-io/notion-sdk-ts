import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { NotionAPIError } from '../errors';
import { Page } from '../models';
import { Notion } from '../notion';
import { buildErrorBody, buildPageResponse } from '../testUtils/fixtures';
import { useMswServer } from '../testUtils/mswLifecycle';
import { NOTION_TEST_AUTH_TOKEN, NOTION_TEST_BASE_URL, server } from '../testUtils/mswServer';

useMswServer();

describe('PagesAPI integration', () => {
  let notion: Notion;

  beforeEach(() => {
    notion = new Notion({ auth: NOTION_TEST_AUTH_TOKEN, baseUrl: NOTION_TEST_BASE_URL });
  });
  const pageId = '123e4567-e89b-12d3-a456-426614174000';

  // ---------------------------------------------------------------------------
  // Happy path
  // ---------------------------------------------------------------------------

  describe('retrieve', () => {
    it('should retrieve a page over the network and send the fixed request headers', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}`, ({ request }) => {
          expect(request.headers.get('Notion-Version')).toBe('2026-12-01');
          expect(request.headers.get('Authorization')).toBe(`Bearer ${NOTION_TEST_AUTH_TOKEN}`);
          return HttpResponse.json(buildPageResponse({ id: pageId }));
        }),
      );

      const result = await notion.pages.retrieve(pageId);

      expect(result).toBeInstanceOf(Page);
      expect(result.id).toBe(pageId);
      expect(result.getTitle()).toBe('Test Page');
    });
  });

  describe('create', () => {
    it('should create a page with a page parent', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/pages`, async ({ request }) => {
          const body = (await request.json()) as { parent: unknown };
          expect(body.parent).toEqual({ page_id: 'parent-page-id' });
          return HttpResponse.json(buildPageResponse());
        }),
      );

      const result = await notion.pages.create({
        parent: { page_id: 'parent-page-id' },
        properties: {
          title: { title: [{ type: 'text', text: { content: 'New Page' } }] },
        },
      });

      expect(result).toBeInstanceOf(Page);
    });
  });

  describe('update', () => {
    it('should update page properties', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}`, () =>
          HttpResponse.json(buildPageResponse({ id: pageId })),
        ),
      );

      const result = await notion.pages.update(pageId, {
        properties: { Status: { select: { name: 'In Progress' } } },
      });

      expect(result).toBeInstanceOf(Page);
      expect(result.id).toBe(pageId);
    });
  });

  describe('move', () => {
    it('should move a page to a new page parent', async () => {
      const newParentId = '923e4567-e89b-12d3-a456-426614174000';

      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/move`, async ({ request }) => {
          const body = (await request.json()) as { parent: unknown };
          expect(body.parent).toEqual({ type: 'page_id', page_id: newParentId });
          return HttpResponse.json(
            buildPageResponse({
              id: pageId,
              parent: { type: 'page_id', page_id: newParentId },
            }),
          );
        }),
      );

      const result = await notion.pages.move(pageId, {
        type: 'page_id',
        page_id: newParentId,
      });

      expect(result).toBeInstanceOf(Page);
      expect(result.id).toBe(pageId);
    });
  });

  describe('markdown', () => {
    it('should get a page as markdown and send include_transcript as a query param', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('include_transcript')).toBe('true');
          return HttpResponse.json({
            object: 'page_markdown',
            id: pageId,
            markdown: '# Title\n\nContent.',
            truncated: false,
            unknown_block_ids: [],
          });
        }),
      );

      const result = await notion.pages.getMarkdown(pageId, { include_transcript: true });

      expect(result.markdown).toBe('# Title\n\nContent.');
    });

    it('should update page markdown content synchronously', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, async ({ request }) => {
          const body = (await request.json()) as { type: string };
          expect(body.type).toBe('update_content');
          return HttpResponse.json({
            object: 'page_markdown',
            id: pageId,
            markdown: 'Updated content.',
            truncated: false,
            unknown_block_ids: [],
          });
        }),
      );

      const result = await notion.pages.updateMarkdown(pageId, {
        type: 'update_content',
        content_updates: [{ old_str: 'foo', new_str: 'bar' }],
      });

      expect(result.object).toBe('page_markdown');
    });

    it('should return an async_task when the write is processed asynchronously', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, () =>
          HttpResponse.json({
            object: 'async_task',
            id: '223e4567-e89b-12d3-a456-426614174000',
            status: 'queued',
            status_url: `${NOTION_TEST_BASE_URL}/v1/async_tasks/223e4567-e89b-12d3-a456-426614174000`,
            created_time: '2026-01-01T00:00:00.000Z',
            operation: { surface: 'rest', name: 'update_page_markdown' },
          }),
        ),
      );

      const result = await notion.pages.updateMarkdown(pageId, {
        type: 'replace_content',
        new_str: 'Replaced content',
        allow_async: true,
      });

      expect(result.object).toBe('async_task');
    });

    it('should create a page from a markdown body', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/pages`, async ({ request }) => {
          const body = (await request.json()) as { markdown?: string };
          expect(body.markdown).toBe('# New Page\n\nContent.');
          return HttpResponse.json(buildPageResponse());
        }),
      );

      const result = await notion.pages.create({
        parent: { page_id: 'parent-page-id' },
        markdown: '# New Page\n\nContent.',
      });

      expect(result).toBeInstanceOf(Page);
    });

    it('should surface a validation_error when a markdown edit cannot find old_str', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, () =>
          HttpResponse.json(buildErrorBody(400, 'validation_error', 'old_str not found'), {
            status: 400,
          }),
        ),
      );

      try {
        await notion.pages.updateMarkdown(pageId, {
          type: 'update_content',
          content_updates: [{ old_str: 'missing', new_str: 'bar' }],
        });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).isValidationError()).toBe(true);
      }
    });

    it('should not retry a 504 gateway timeout and should surface the error', async () => {
      let callCount = 0;
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, () => {
          callCount++;
          return HttpResponse.json(buildErrorBody(504, 'gateway_timeout', 'Gateway timeout'), {
            status: 504,
          });
        }),
      );

      try {
        await notion.pages.updateMarkdown(pageId, {
          type: 'replace_content',
          new_str: 'Replaced content',
        });
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        const apiError = error as NotionAPIError;
        expect(apiError.status).toBe(504);
        expect(apiError.code).toBe('gateway_timeout');
      }

      expect(callCount).toBe(1);
    });
  });

  describe('trash / restore', () => {
    it('should move a page to trash and back', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}`, async ({ request }) => {
          const body = (await request.json()) as { in_trash: boolean };
          return HttpResponse.json(buildPageResponse({ id: pageId, in_trash: body.in_trash }));
        }),
      );

      const trashed = await notion.pages.trash(pageId);
      expect(trashed.inTrash).toBe(true);

      const restored = await notion.pages.restore(pageId);
      expect(restored.inTrash).toBe(false);
    });
  });

  // ---------------------------------------------------------------------------
  // API version 2026-12-01
  // ---------------------------------------------------------------------------

  describe('2026-12-01 additions', () => {
    it('should send an anchored insert_content position in the PATCH body', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          expect(body).toEqual({
            type: 'insert_content',
            content: '- Follow up',
            position: { type: 'after_content', anchor: '## Action items' },
          });
          return HttpResponse.json({
            object: 'page_markdown',
            id: pageId,
            markdown: '## Action items\n- Follow up',
            truncated: false,
            unknown_block_ids: [],
          });
        }),
      );

      const result = await notion.pages.updateMarkdown(pageId, {
        type: 'insert_content',
        content: '- Follow up',
        position: { type: 'after_content', anchor: '## Action items' },
      });

      expect(result.object).toBe('page_markdown');
    });

    it('should retrieve a people property item list that holds a user and a group', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/properties/abc%3D`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.pathname).toBe(`/v1/pages/${pageId}/properties/abc%3D`);
          expect(url.searchParams.get('page_size')).toBe('2');
          return HttpResponse.json({
            object: 'list',
            results: [
              {
                object: 'property_item',
                id: 'abc%3D',
                type: 'people',
                people: { object: 'user', id: '323e4567-e89b-12d3-a456-426614174000' },
              },
              {
                object: 'property_item',
                id: 'abc%3D',
                type: 'people',
                people: {
                  object: 'group',
                  id: '423e4567-e89b-12d3-a456-426614174000',
                  name: 'Engineering',
                },
              },
            ],
            next_cursor: 'cursor-2',
            has_more: true,
            type: 'property_item',
            property_item: { id: 'abc%3D', type: 'people', next_url: null, people: {} },
          });
        }),
      );

      const result = await notion.pages.properties.retrieve(pageId, 'abc%3D', { page_size: 2 });

      expect(result.object).toBe('list');
      if (result.object !== 'list') return;
      expect(result.has_more).toBe(true);
      expect(result.results.map((item) => item.people?.object)).toEqual(['user', 'group']);
    });

    it('should throw a NotionAPIError when the property does not exist', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/properties/missing`, () =>
          HttpResponse.json(buildErrorBody(404, 'object_not_found', 'Property not found'), {
            status: 404,
          }),
        ),
      );

      try {
        await notion.pages.properties.retrieve(pageId, 'missing');
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).isNotFound()).toBe(true);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Changelog 2026-10 / 2026-11 additions
  // ---------------------------------------------------------------------------

  describe('changelog additions', () => {
    it('should send markdown_version as a query param when getting markdown', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, ({ request }) => {
          const url = new URL(request.url);
          expect(url.searchParams.get('markdown_version')).toBe('v2');
          expect(url.searchParams.has('include_transcript')).toBe(false);
          return HttpResponse.json({
            object: 'page_markdown',
            id: pageId,
            markdown: '# Title',
            truncated: false,
            unknown_block_ids: [],
          });
        }),
      );

      const result = await notion.pages.getMarkdown(pageId, { markdown_version: 'v2' });

      expect(result.markdown).toBe('# Title');
    });

    it('should send markdown_version and parse warnings on a partial markdown update', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}/markdown`, async ({ request }) => {
          const body = (await request.json()) as { markdown_version?: string; type: string };
          expect(body.markdown_version).toBe('v2');
          expect(body.type).toBe('update_content');
          return HttpResponse.json({
            object: 'page_markdown',
            id: pageId,
            markdown: 'bar',
            truncated: false,
            unknown_block_ids: [],
            warnings: [{ code: 'no_match', message: 'old_str "missing" matched nothing' }],
          });
        }),
      );

      const result = await notion.pages.updateMarkdown(pageId, {
        markdown_version: 'v2',
        type: 'update_content',
        content_updates: [
          { old_str: 'foo', new_str: 'bar' },
          { old_str: 'missing', new_str: 'baz' },
        ],
      });

      expect(result.object).toBe('page_markdown');
      expect(result.object === 'page_markdown' && result.warnings).toEqual([
        { code: 'no_match', message: 'old_str "missing" matched nothing' },
      ]);
    });

    it('should send markdown_version and notifications when creating a page', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/pages`, async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          expect(body.markdown_version).toBe('v2');
          expect(body.notifications).toEqual({ mode: 'silent' });
          return HttpResponse.json(buildPageResponse());
        }),
      );

      const result = await notion.pages.create({
        parent: { page_id: 'parent-page-id' },
        markdown: '# New Page',
        markdown_version: 'v2',
        notifications: { mode: 'silent' },
      });

      expect(result).toBeInstanceOf(Page);
    });

    it('should send notifications when updating a page', async () => {
      server.use(
        http.patch(`${NOTION_TEST_BASE_URL}/v1/pages/${pageId}`, async ({ request }) => {
          const body = (await request.json()) as Record<string, unknown>;
          expect(body.notifications).toEqual({ mode: 'silent' });
          return HttpResponse.json(buildPageResponse({ id: pageId }));
        }),
      );

      const result = await notion.pages.update(pageId, {
        properties: { Status: { select: { name: 'Done' } } },
        notifications: { mode: 'silent' },
      });

      expect(result.id).toBe(pageId);
    });
  });

  // ---------------------------------------------------------------------------
  // Error path
  // ---------------------------------------------------------------------------

  describe('error handling', () => {
    it('should throw a NotionAPIError with isNotFound() on a 404 response', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/pages/unknown-id`, () =>
          HttpResponse.json(buildErrorBody(404, 'object_not_found', 'Page not found'), {
            status: 404,
          }),
        ),
      );

      try {
        await notion.pages.retrieve('unknown-id');
        expect.unreachable('Should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(NotionAPIError);
        expect((error as NotionAPIError).isNotFound()).toBe(true);
      }
    });
  });
});
