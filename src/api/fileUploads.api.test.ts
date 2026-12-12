import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FileUploadsAPI } from './fileUploads.api';
import type { NotionClient } from '../client';
import { FileUpload } from '../models';
import { LIMITS, NotionValidationError } from '../validation';

describe('FileUploadsAPI', () => {
  const mockClient = {
    request: vi.fn(),
    sendFileUpload: vi.fn(),
  } as unknown as NotionClient;

  const fileUploadsAPI = new FileUploadsAPI(mockClient);

  const mockFileUploadResponse = {
    object: 'file_upload',
    id: '123e4567-e89b-12d3-a456-426614174000',
    created_time: '2023-01-01T00:00:00.000Z',
    expiry_time: '2023-01-02T00:00:00.000Z',
    filename: 'test-file.pdf',
    content_type: 'application/pdf',
    content_length: 1024,
    status: 'pending' as const,
    upload_url: 'https://s3.amazonaws.com/notion-uploads/test-upload',
    complete_url:
      'https://api.notion.com/v1/file_uploads/123e4567-e89b-12d3-a456-426614174000/complete',
  };

  const mockUploadedFileUploadResponse = {
    ...mockFileUploadResponse,
    status: 'uploaded' as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initiate', () => {
    it('should initiate a file upload', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockFileUploadResponse);

      const result = await fileUploadsAPI.initiate({
        filename: 'test-file.pdf',
        content_type: 'application/pdf',
        content_length: 1024,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/file_uploads',
        body: {
          filename: 'test-file.pdf',
          content_type: 'application/pdf',
          content_length: 1024,
        },
      });
      expect(result).toBeInstanceOf(FileUpload);
      expect(result.id).toBe('123e4567-e89b-12d3-a456-426614174000');
      expect(result.status).toBe('pending');
      expect(result.uploadUrl).toBe('https://s3.amazonaws.com/notion-uploads/test-upload');
    });

    it('should initiate upload for various file types', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockFileUploadResponse);

      await fileUploadsAPI.initiate({
        filename: 'image.png',
        content_type: 'image/png',
        content_length: 2048,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/file_uploads',
        body: {
          filename: 'image.png',
          content_type: 'image/png',
          content_length: 2048,
        },
      });
    });
  });

  describe('initiate modes', () => {
    it.each([
      { mode: 'multi_part' as const, filename: 'movie.mp4', number_of_parts: 5 },
      {
        mode: 'external_url' as const,
        filename: 'image.png',
        external_url: 'https://example.com/image.png',
      },
    ])('should send the $mode options', async (options) => {
      vi.mocked(mockClient.request).mockResolvedValue(mockFileUploadResponse);

      await fileUploadsAPI.initiate(options);

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/file_uploads',
        body: options,
      });
    });

    it.each([1, 10_000])('should accept %d parts', async (number_of_parts) => {
      vi.mocked(mockClient.request).mockResolvedValue(mockFileUploadResponse);

      await expect(
        fileUploadsAPI.initiate({ mode: 'multi_part', filename: 'a.mp4', number_of_parts }),
      ).resolves.toBeInstanceOf(FileUpload);
    });

    it.each([0, 10_001, 1.5, Number.NaN])('should reject %d parts', async (number_of_parts) => {
      await expect(
        fileUploadsAPI.initiate({ mode: 'multi_part', filename: 'a.mp4', number_of_parts }),
      ).rejects.toThrow(NotionValidationError);
      expect(mockClient.request).not.toHaveBeenCalled();
    });
  });

  describe('upload', () => {
    it.each([
      { desc: 'Buffer', contentType: 'image/png', fileData: Buffer.from('image data') },
      { desc: 'Uint8Array', contentType: 'image/png', fileData: new Uint8Array([1, 2, 3]) },
      {
        desc: 'ArrayBuffer',
        contentType: 'application/octet-stream',
        fileData: new ArrayBuffer(100),
      },
      {
        desc: 'Blob',
        contentType: 'text/plain',
        fileData: new Blob(['test content'], { type: 'text/plain' }),
      },
    ])(
      'should send $desc file data as multipart form data through the client',
      async ({ contentType, fileData }) => {
        vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

        await fileUploadsAPI.upload('https://upload-url.test/send', fileData, contentType);

        expect(mockClient.sendFileUpload).toHaveBeenCalledTimes(1);
        const [url, form] = vi.mocked(mockClient.sendFileUpload).mock.calls[0];
        expect(url).toBe('https://upload-url.test/send');
        expect(form).toBeInstanceOf(FormData);
        expect(form.get('file')).toBeInstanceOf(Blob);
        expect(form.get('part_number')).toBeNull();
      },
    );

    it('should include part_number when provided', async () => {
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      await fileUploadsAPI.upload(
        'https://upload-url.test/send',
        Buffer.from('part'),
        'application/octet-stream',
        2,
      );

      const [, form] = vi.mocked(mockClient.sendFileUpload).mock.calls[0];
      expect(form.get('part_number')).toBe('2');
    });

    it.each([0, -1, 1.5, Number.NaN])(
      'should reject a non-positive-integer part number (%s)',
      async (partNumber) => {
        vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

        await expect(
          fileUploadsAPI.upload(
            'https://upload-url.test/send',
            Buffer.from('part'),
            'application/octet-stream',
            partNumber,
          ),
        ).rejects.toThrow('partNumber must be a positive integer');

        expect(mockClient.sendFileUpload).not.toHaveBeenCalled();
      },
    );

    it('should propagate an error from the client', async () => {
      vi.mocked(mockClient.sendFileUpload).mockRejectedValue(new Error('upload failed'));

      await expect(
        fileUploadsAPI.upload('https://upload-url.test/send', Buffer.from('x'), 'text/plain'),
      ).rejects.toThrow('upload failed');
    });
  });

  describe('complete', () => {
    it('should complete a file upload', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockUploadedFileUploadResponse);

      const result = await fileUploadsAPI.complete(
        'https://api.notion.com/v1/file_uploads/123e4567-e89b-12d3-a456-426614174000/complete',
      );

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/file_uploads/123e4567-e89b-12d3-a456-426614174000/complete',
        body: {},
      });
      expect(result).toBeInstanceOf(FileUpload);
      expect(result.status).toBe('uploaded');
    });

    it('should handle complete URL path extraction', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockUploadedFileUploadResponse);

      await fileUploadsAPI.complete('https://api.notion.com/v1/file_uploads/abc123/complete');

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/file_uploads/abc123/complete',
        body: {},
      });
    });

    it('should accept a relative complete URL without throwing', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockUploadedFileUploadResponse);

      await fileUploadsAPI.complete('/v1/file_uploads/abc123/complete');

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/file_uploads/abc123/complete',
        body: {},
      });
    });
  });

  describe('uploadFile', () => {
    it('should upload a complete file using ArrayBuffer', async () => {
      vi.mocked(mockClient.request)
        .mockResolvedValueOnce(mockFileUploadResponse)
        .mockResolvedValueOnce(mockUploadedFileUploadResponse);
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      const fileData = new ArrayBuffer(256);
      await fileUploadsAPI.uploadFile('data.bin', fileData, 'application/octet-stream');

      expect(mockClient.request).toHaveBeenNthCalledWith(1, {
        method: 'POST',
        path: '/file_uploads',
        body: {
          filename: 'data.bin',
          content_type: 'application/octet-stream',
          content_length: 256,
        },
      });
      expect(mockClient.sendFileUpload).toHaveBeenCalledTimes(1);
    });

    it('should upload a complete file using Blob', async () => {
      vi.mocked(mockClient.request)
        .mockResolvedValueOnce(mockFileUploadResponse)
        .mockResolvedValueOnce(mockUploadedFileUploadResponse);
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      const fileData = new Blob(['hello world'], { type: 'text/plain' });
      await fileUploadsAPI.uploadFile('hello.txt', fileData, 'text/plain');

      expect(mockClient.request).toHaveBeenNthCalledWith(1, {
        method: 'POST',
        path: '/file_uploads',
        body: {
          filename: 'hello.txt',
          content_type: 'text/plain',
          content_length: fileData.size,
        },
      });
    });

    it('should determine content length for a Uint8Array', async () => {
      vi.mocked(mockClient.request)
        .mockResolvedValueOnce(mockFileUploadResponse)
        .mockResolvedValueOnce(mockUploadedFileUploadResponse);
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      const fileData = new Uint8Array([1, 2, 3, 4, 5]);
      await fileUploadsAPI.uploadFile('data.bin', fileData, 'application/octet-stream');

      expect(mockClient.request).toHaveBeenNthCalledWith(1, {
        method: 'POST',
        path: '/file_uploads',
        body: {
          filename: 'data.bin',
          content_type: 'application/octet-stream',
          content_length: 5,
        },
      });
    });

    it('should throw for an unsupported file data type', async () => {
      const unsupported = new ReadableStream() as unknown as Parameters<
        typeof fileUploadsAPI.uploadFile
      >[1];

      await expect(
        fileUploadsAPI.uploadFile('stream.dat', unsupported, 'application/octet-stream'),
      ).rejects.toThrow('Unsupported file data type');
    });

    it('should retrieve the final status when there is no complete URL', async () => {
      const { complete_url: _completeUrl, ...singlePart } = mockFileUploadResponse;
      vi.mocked(mockClient.request)
        .mockResolvedValueOnce(singlePart)
        .mockResolvedValueOnce({ ...singlePart, upload_url: undefined, status: 'uploaded' });
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      const result = await fileUploadsAPI.uploadFile('a.txt', new Uint8Array([1]), 'text/plain');

      expect(mockClient.request).toHaveBeenNthCalledWith(2, {
        method: 'GET',
        path: `/file_uploads/${singlePart.id}`,
      });
      expect(result.isUploaded()).toBe(true);
    });

    it('should send a file of exactly 20 MiB in one request', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockFileUploadResponse);
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      await fileUploadsAPI.uploadFile(
        'a.mp4',
        new Uint8Array(LIMITS.FILE_UPLOAD_PART_BYTES),
        'video/mp4',
      );

      expect(mockClient.sendFileUpload).toHaveBeenCalledTimes(1);
    });

    it('should send a file larger than 20 MiB in parts and complete it', async () => {
      vi.mocked(mockClient.request)
        .mockResolvedValueOnce(mockFileUploadResponse)
        .mockResolvedValueOnce(mockUploadedFileUploadResponse);
      vi.mocked(mockClient.sendFileUpload).mockResolvedValue(undefined);

      const fileData = new Uint8Array(LIMITS.FILE_UPLOAD_PART_BYTES + 3);
      fileData.set([7, 8, 9], LIMITS.FILE_UPLOAD_PART_BYTES);
      const result = await fileUploadsAPI.uploadFile('a.mp4', fileData, 'video/mp4');

      expect(mockClient.request).toHaveBeenNthCalledWith(1, {
        method: 'POST',
        path: '/file_uploads',
        body: {
          mode: 'multi_part',
          filename: 'a.mp4',
          content_type: 'video/mp4',
          number_of_parts: 3,
        },
      });

      const forms = vi.mocked(mockClient.sendFileUpload).mock.calls.map(([, form]) => form);
      const files = forms.map((form) => form.get('file') as Blob);
      expect(forms.map((form) => form.get('part_number'))).toEqual(['1', '2', '3']);
      expect(files.map((file) => file.size)).toEqual([10_485_760, 10_485_760, 3]);
      expect(files[2].type).toBe('video/mp4');
      expect(new Uint8Array(await files[2].arrayBuffer())).toEqual(new Uint8Array([7, 8, 9]));

      expect(mockClient.request).toHaveBeenNthCalledWith(2, {
        method: 'POST',
        path: `/file_uploads/${mockFileUploadResponse.id}/complete`,
        body: {},
      });
      expect(result.isUploaded()).toBe(true);
    });

    it('should throw when Notion returns no upload URL', async () => {
      vi.mocked(mockClient.request).mockResolvedValue({
        ...mockFileUploadResponse,
        upload_url: undefined,
      });

      await expect(
        fileUploadsAPI.uploadFile('a.txt', new Uint8Array([1]), 'text/plain'),
      ).rejects.toThrow(NotionValidationError);
      expect(mockClient.sendFileUpload).not.toHaveBeenCalled();
    });
  });

  describe('list', () => {
    const mockListResponse = {
      object: 'list',
      results: [mockUploadedFileUploadResponse],
      next_cursor: null,
      has_more: false,
      type: 'file_upload',
      file_upload: {},
    };

    it('should send no query without options', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockListResponse);

      const result = await fileUploadsAPI.list();

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'GET',
        path: '/file_uploads',
        query: undefined,
      });
      expect(result.type).toBe('file_upload');
      expect(result.results[0]).toBeInstanceOf(FileUpload);
    });

    it('should send the status filter and pagination parameters', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockListResponse);

      await fileUploadsAPI.list({ status: 'uploaded', page_size: 50, start_cursor: 'cursor123' });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'GET',
        path: '/file_uploads',
        query: { status: 'uploaded', page_size: '50', start_cursor: 'cursor123' },
      });
    });
  });
});
