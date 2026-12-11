import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabasesAPI } from './databases.api';
import type { NotionClient } from '../client';
import { Database } from '../models';
import { NotionValidationError } from '../validation';

describe('DatabasesAPI', () => {
  const mockClient = {
    request: vi.fn(),
  } as unknown as NotionClient;

  const databasesAPI = new DatabasesAPI(mockClient);

  const mockDatabaseResponse = {
    object: 'database',
    id: '123e4567-e89b-12d3-a456-426614174000',
    data_sources: [],
    created_time: '2023-01-01T00:00:00.000Z',
    created_by: { object: 'user', id: '323e4567-e89b-12d3-a456-426614174000' },
    last_edited_time: '2023-01-02T00:00:00.000Z',
    last_edited_by: { object: 'user', id: '323e4567-e89b-12d3-a456-426614174000' },
    title: [
      {
        type: 'text',
        text: { content: 'Test Database', link: null },
        annotations: {
          bold: false,
          italic: false,
          strikethrough: false,
          underline: false,
          code: false,
          color: 'default',
        },
        plain_text: 'Test Database',
        href: null,
      },
    ],
    description: [],
    icon: null,
    cover: null,
    properties: {
      Name: {
        id: 'title',
        name: 'Name',
        type: 'title',
        title: {},
      },
    },
    parent: { type: 'page_id', page_id: '523e4567-e89b-12d3-a456-426614174000' },
    url: 'https://notion.so/test-database',
    in_trash: false,
    is_inline: false,
    public_url: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('retrieve', () => {
    it('should retrieve a database without query parameters', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      const result = await databasesAPI.retrieve('123e4567-e89b-12d3-a456-426614174000');

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'GET',
        path: '/databases/123e4567-e89b-12d3-a456-426614174000',
        query: undefined,
      });
      expect(result).toBeInstanceOf(Database);
    });
  });

  describe('create', () => {
    it('should create a database with page parent', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      const result = await databasesAPI.create({
        parent: { page_id: 'parent-page-id' },
        initial_data_source: {
          properties: {
            Name: { title: {} },
          },
        },
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/databases',
        body: {
          parent: { page_id: 'parent-page-id' },
          initial_data_source: {
            properties: {
              Name: { title: {} },
            },
          },
        },
      });
      expect(result).toBeInstanceOf(Database);
    });

    it('should create a database with title and description', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      const title = [{ type: 'text', text: { content: 'My Database' } }];
      const dsTitle = [{ type: 'text', text: { content: 'A test database' } }];

      await databasesAPI.create({
        parent: { page_id: 'parent-page-id' },
        initial_data_source: {
          properties: { Name: { title: {} } },
          title: dsTitle,
        },
        title,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/databases',
        body: {
          parent: { page_id: 'parent-page-id' },
          initial_data_source: {
            properties: { Name: { title: {} } },
            title: dsTitle,
          },
          title,
        },
      });
    });

    it('should create a typed database', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      const result = await databasesAPI.create({
        parent: { page_id: 'parent-page-id' },
        database_type: 'tasks',
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/databases',
        body: {
          parent: { page_id: 'parent-page-id' },
          database_type: 'tasks',
        },
      });
      expect(result).toBeInstanceOf(Database);
    });

    it('should throw validation error when both database_type and initial_data_source are provided', async () => {
      await expect(
        databasesAPI.create({
          parent: { page_id: 'parent-page-id' },
          database_type: 'tasks',
          initial_data_source: {
            properties: { Name: { title: {} } },
          },
        }),
      ).rejects.toThrow(NotionValidationError);
    });

    it('should throw validation error when neither database_type nor initial_data_source is provided', async () => {
      await expect(
        databasesAPI.create({
          parent: { page_id: 'parent-page-id' },
        }),
      ).rejects.toThrow(NotionValidationError);
    });

    it('should throw validation error when title array exceeds limit', async () => {
      const tooManyTitleElements = new Array(101).fill({ type: 'text', text: { content: 'x' } });

      await expect(
        databasesAPI.create({
          parent: { page_id: 'parent-page-id' },
          initial_data_source: {
            properties: { Name: { title: {} } },
          },
          title: tooManyTitleElements,
        }),
      ).rejects.toThrow(NotionValidationError);
    });

    it('should throw validation error when data source title array exceeds limit', async () => {
      const tooManyTitleElements = new Array(101).fill({
        type: 'text',
        text: { content: 'x' },
      });

      await expect(
        databasesAPI.create({
          parent: { page_id: 'parent-page-id' },
          initial_data_source: {
            properties: { Name: { title: {} } },
            title: tooManyTitleElements,
          },
        }),
      ).rejects.toThrow(NotionValidationError);
    });

    it('should create a database with icon and cover', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      await databasesAPI.create({
        parent: { page_id: 'parent-page-id' },
        initial_data_source: {
          properties: { Name: { title: {} } },
        },
        icon: { type: 'emoji', emoji: '📊' },
        cover: { type: 'external', external: { url: 'https://example.com/cover.jpg' } },
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/databases',
        body: {
          parent: { page_id: 'parent-page-id' },
          initial_data_source: {
            properties: { Name: { title: {} } },
          },
          icon: { type: 'emoji', emoji: '📊' },
          cover: { type: 'external', external: { url: 'https://example.com/cover.jpg' } },
        },
      });
    });

    it('should create an inline database', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      await databasesAPI.create({
        parent: { page_id: 'parent-page-id' },
        initial_data_source: {
          properties: { Name: { title: {} } },
        },
        is_inline: true,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/databases',
        body: {
          parent: { page_id: 'parent-page-id' },
          initial_data_source: {
            properties: { Name: { title: {} } },
          },
          is_inline: true,
        },
      });
    });
  });

  describe('update', () => {
    it('should update database metadata (icon, cover, etc)', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      const result = await databasesAPI.update('123e4567-e89b-12d3-a456-426614174000', {
        icon: { type: 'emoji', emoji: '📊' },
        cover: { type: 'external', external: { url: 'https://example.com/cover.jpg' } },
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/databases/123e4567-e89b-12d3-a456-426614174000',
        body: {
          icon: { type: 'emoji', emoji: '📊' },
          cover: { type: 'external', external: { url: 'https://example.com/cover.jpg' } },
        },
      });
      expect(result).toBeInstanceOf(Database);
    });

    it('should update database title', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      const title = [{ type: 'text', text: { content: 'Updated Database' } }];

      await databasesAPI.update('123e4567-e89b-12d3-a456-426614174000', {
        title,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/databases/123e4567-e89b-12d3-a456-426614174000',
        body: { title },
      });
    });

    it('should throw validation error when title array exceeds limit', async () => {
      const tooManyTitleElements = new Array(101).fill({ type: 'text', text: { content: 'x' } });

      await expect(
        databasesAPI.update('123e4567-e89b-12d3-a456-426614174000', {
          title: tooManyTitleElements,
        }),
      ).rejects.toThrow(NotionValidationError);
    });

    it('should update database parent and is_inline', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      await databasesAPI.update('123e4567-e89b-12d3-a456-426614174000', {
        parent: { page_id: 'new-parent-page-id' },
        is_inline: true,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/databases/123e4567-e89b-12d3-a456-426614174000',
        body: {
          parent: { page_id: 'new-parent-page-id' },
          is_inline: true,
        },
      });
    });

    it('should update is_locked status', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockDatabaseResponse);

      await databasesAPI.update('123e4567-e89b-12d3-a456-426614174000', {
        is_locked: true,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/databases/123e4567-e89b-12d3-a456-426614174000',
        body: { is_locked: true },
      });
    });
  });
});
