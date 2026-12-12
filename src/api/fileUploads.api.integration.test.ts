import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { NotionAPIError } from '../errors';
import { FileUpload } from '../models';
import { Notion } from '../notion';
import { LIMITS } from '../validation';
import { buildErrorBody, buildFileUploadResponse } from '../testUtils/fixtures';
import { useMswServer } from '../testUtils/mswLifecycle';
import {
  NOTION_TEST_AUTH_TOKEN,
  NOTION_TEST_BASE_URL,
  NOTION_TEST_UPLOAD_BASE_URL,
  server,
} from '../testUtils/mswServer';

useMswServer();

describe('FileUploadsAPI integration', () => {
  let notion: Notion;

  beforeEach(() => {
    notion = new Notion({ auth: NOTION_TEST_AUTH_TOKEN, baseUrl: NOTION_TEST_BASE_URL });
  });

  const fileUploadId = '123e4567-e89b-12d3-a456-426614174000';
  const uploadUrl = `${NOTION_TEST_UPLOAD_BASE_URL}/notion-uploads/${fileUploadId}`;
  const completeUrl = `${NOTION_TEST_BASE_URL}/v1/file_uploads/${fileUploadId}/complete`;

  // ---------------------------------------------------------------------------
  // Happy path
  // ---------------------------------------------------------------------------

  describe('initiate', () => {
    it('should initiate a file upload and return the upload URLs', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, ({ request }) => {
          expect(request.headers.get('Notion-Version')).toBe('2026-12-01');
          return HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          );
        }),
      );

      const result = await notion.fileUploads.initiate({
        filename: 'report.pdf',
        content_type: 'application/pdf',
        content_length: 1024,
      });

      expect(result).toBeInstanceOf(FileUpload);
      expect(result.uploadUrl).toBe(uploadUrl);
      expect(result.completeUrl).toBe(completeUrl);
    });
  });

  describe('multi-part and external URL uploads', () => {
    it('should send each part and then complete the upload', async () => {
      const parts: (string | null)[] = [];
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, async ({ request }) => {
          expect(await request.json()).toEqual({
            mode: 'multi_part',
            filename: 'movie.mp4',
            number_of_parts: 2,
          });
          return HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          );
        }),
        http.post(uploadUrl, async ({ request }) => {
          parts.push((await request.formData()).get('part_number') as string | null);
          return new HttpResponse(null, { status: 200 });
        }),
        http.post(completeUrl, () =>
          HttpResponse.json(buildFileUploadResponse({ id: fileUploadId, status: 'uploaded' })),
        ),
      );

      const upload = await notion.fileUploads.initiate({
        mode: 'multi_part',
        filename: 'movie.mp4',
        number_of_parts: 2,
      });
      await notion.fileUploads.upload(uploadUrl, Buffer.from('a'), 'video/mp4', 1);
      await notion.fileUploads.upload(uploadUrl, Buffer.from('b'), 'video/mp4', 2);
      const result = await notion.fileUploads.complete(upload.completeUrl ?? '');

      expect(parts).toEqual(['1', '2']);
      expect(result.isUploaded()).toBe(true);
    });

    it('should start an import from an external URL', async () => {
      const {
        upload_url: _uploadUrl,
        complete_url: _completeUrl,
        ...pending
      } = buildFileUploadResponse({ id: fileUploadId });
      const options = {
        mode: 'external_url' as const,
        filename: 'image.png',
        external_url: 'https://example.com/image.png',
      };
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, async ({ request }) => {
          expect(await request.json()).toEqual(options);
          return HttpResponse.json(pending);
        }),
      );

      const result = await notion.fileUploads.initiate(options);

      expect(result.isPending()).toBe(true);
      expect(result.uploadUrl).toBeUndefined();
    });
  });

  describe('retrieve', () => {
    it('should retrieve the current status of a file upload', async () => {
      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/file_uploads/${fileUploadId}`, () =>
          HttpResponse.json(buildFileUploadResponse({ id: fileUploadId, status: 'uploaded' })),
        ),
      );

      const result = await notion.fileUploads.retrieve(fileUploadId);

      expect(result).toBeInstanceOf(FileUpload);
      expect(result.isUploaded()).toBe(true);
    });
  });

  describe('list', () => {
    it('should list file uploads in each state and send the query parameters', async () => {
      const {
        upload_url: _uploadUrl,
        complete_url: _completeUrl,
        ...sent
      } = buildFileUploadResponse({ status: 'uploaded', expiry_time: null });

      server.use(
        http.get(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, ({ request }) => {
          const { searchParams } = new URL(request.url);
          expect(Object.fromEntries(searchParams)).toEqual({ status: 'uploaded', page_size: '2' });
          return HttpResponse.json({
            object: 'list',
            results: [sent, { ...sent, filename: null }],
            next_cursor: fileUploadId,
            has_more: true,
            type: 'file_upload',
            file_upload: {},
          });
        }),
      );

      const result = await notion.fileUploads.list({ status: 'uploaded', page_size: 2 });

      expect(result.results).toHaveLength(2);
      expect(result.results[0]).toBeInstanceOf(FileUpload);
      expect(result.results[0].uploadUrl).toBeUndefined();
      expect(result.results[1].filename).toBeNull();
      expect(result.next_cursor).toBe(fileUploadId);
    });
  });

  describe('uploadFile', () => {
    it('should upload a single-part file, which has no complete URL', async () => {
      const { complete_url: _completeUrl, ...created } = buildFileUploadResponse({
        id: fileUploadId,
        upload_url: uploadUrl,
      });
      const { upload_url: _uploadUrl, ...sent } = created;

      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, () => HttpResponse.json(created)),
        http.post(uploadUrl, () => new HttpResponse(null, { status: 200 })),
        http.get(`${NOTION_TEST_BASE_URL}/v1/file_uploads/${fileUploadId}`, () =>
          HttpResponse.json({ ...sent, status: 'uploaded' }),
        ),
      );

      const result = await notion.fileUploads.uploadFile(
        'report.pdf',
        Buffer.from('x'),
        'application/pdf',
      );

      expect(result.isUploaded()).toBe(true);
    });

    it('should drive the full initiate -> upload -> complete flow', async () => {
      let uploadedText: string | undefined;
      let uploadAuthHeader: string | null = null;
      let uploadVersionHeader: string | null = null;
      let uploadContentType: string | null = null;

      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, () =>
          HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              status: 'pending',
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          ),
        ),
        http.post(uploadUrl, async ({ request }) => {
          uploadAuthHeader = request.headers.get('Authorization');
          uploadVersionHeader = request.headers.get('Notion-Version');
          uploadContentType = request.headers.get('Content-Type');
          const form = await request.formData();
          const file = form.get('file');
          uploadedText = file instanceof Blob ? await file.text() : undefined;
          return new HttpResponse(null, { status: 200 });
        }),
        http.post(completeUrl, () =>
          HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              status: 'uploaded',
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          ),
        ),
      );

      const fileData = Buffer.from('file contents');
      const result = await notion.fileUploads.uploadFile('report.pdf', fileData, 'application/pdf');

      expect(result).toBeInstanceOf(FileUpload);
      expect(result.isUploaded()).toBe(true);
      expect(uploadedText).toBe('file contents');
      expect(uploadAuthHeader).toBe(`Bearer ${NOTION_TEST_AUTH_TOKEN}`);
      expect(uploadVersionHeader).toBe('2026-12-01');
      expect(uploadContentType).toMatch(/^multipart\/form-data/);
    });

    it('should send a file larger than 20 MiB in parts and then complete it', async () => {
      const partBytes = 10 * 1_024 * 1_024;
      const fileData = Buffer.alloc(LIMITS.FILE_UPLOAD_PART_BYTES + 3, 1);
      fileData.fill(2, partBytes, 2 * partBytes);
      fileData.fill(3, 2 * partBytes);

      const requests: string[] = [];
      const chunks: Buffer[] = [];
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, async ({ request }) => {
          expect(await request.json()).toEqual({
            mode: 'multi_part',
            filename: 'movie.mp4',
            content_type: 'video/mp4',
            number_of_parts: 3,
          });
          requests.push('initiate');
          return HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          );
        }),
        http.post(uploadUrl, async ({ request }) => {
          const form = await request.formData();
          requests.push(`part ${form.get('part_number') as string}`);
          chunks.push(Buffer.from(await (form.get('file') as Blob).arrayBuffer()));
          return new HttpResponse(null, { status: 200 });
        }),
        http.post(completeUrl, () => {
          requests.push('complete');
          return HttpResponse.json(
            buildFileUploadResponse({ id: fileUploadId, status: 'uploaded' }),
          );
        }),
      );

      const result = await notion.fileUploads.uploadFile('movie.mp4', fileData, 'video/mp4');

      expect(requests).toEqual(['initiate', 'part 1', 'part 2', 'part 3', 'complete']);
      expect(chunks.map((chunk) => chunk.length)).toEqual([partBytes, partBytes, 3]);
      expect(Buffer.concat(chunks).equals(fileData)).toBe(true);
      expect(result.isUploaded()).toBe(true);
    });

    it('should route the upload through a custom fetch implementation', async () => {
      const calls: string[] = [];
      const trackingFetch: typeof fetch = (input, init) => {
        calls.push(typeof input === 'string' ? input : input.toString());
        return fetch(input, init);
      };

      const client = new Notion({
        auth: NOTION_TEST_AUTH_TOKEN,
        baseUrl: NOTION_TEST_BASE_URL,
        fetch: trackingFetch,
      });

      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, () =>
          HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              status: 'pending',
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          ),
        ),
        http.post(uploadUrl, () => new HttpResponse(null, { status: 200 })),
        http.post(completeUrl, () =>
          HttpResponse.json(buildFileUploadResponse({ id: fileUploadId, status: 'uploaded' })),
        ),
      );

      await client.fileUploads.uploadFile('report.pdf', Buffer.from('x'), 'application/pdf');

      expect(calls).toContain(uploadUrl);
    });
  });

  // ---------------------------------------------------------------------------
  // Error path
  // ---------------------------------------------------------------------------

  describe('error handling', () => {
    it('should throw a NotionAPIError when the upload endpoint returns an error', async () => {
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, () =>
          HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          ),
        ),
        http.post(uploadUrl, () =>
          HttpResponse.json(
            { object: 'error', status: 400, code: 'validation_error', message: 'Bad part' },
            { status: 400 },
          ),
        ),
      );

      const fileData = Buffer.from('file contents');

      await expect(
        notion.fileUploads.uploadFile('report.pdf', fileData, 'application/pdf'),
      ).rejects.toBeInstanceOf(NotionAPIError);
    });

    it('should stop a multi-part upload when a middle part fails', async () => {
      const parts: (string | null)[] = [];
      let completed = false;
      server.use(
        http.post(`${NOTION_TEST_BASE_URL}/v1/file_uploads`, () =>
          HttpResponse.json(
            buildFileUploadResponse({
              id: fileUploadId,
              upload_url: uploadUrl,
              complete_url: completeUrl,
            }),
          ),
        ),
        http.post(uploadUrl, async ({ request }) => {
          const part = (await request.formData()).get('part_number') as string | null;
          parts.push(part);
          return part === '2'
            ? HttpResponse.json(buildErrorBody(400, 'validation_error', 'Bad part'), {
                status: 400,
              })
            : new HttpResponse(null, { status: 200 });
        }),
        http.post(completeUrl, () => {
          completed = true;
          return HttpResponse.json(buildFileUploadResponse({ id: fileUploadId }));
        }),
      );

      await expect(
        notion.fileUploads.uploadFile(
          'movie.mp4',
          new Uint8Array(LIMITS.FILE_UPLOAD_PART_BYTES + 1),
          'video/mp4',
        ),
      ).rejects.toBeInstanceOf(NotionAPIError);

      expect(parts).toEqual(['1', '2']);
      expect(completed).toBe(false);
    });
  });
});
