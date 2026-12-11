import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BlocksAPI } from './blocks.api';
import type { NotionClient } from '../client';
import { Block } from '../models';
import { NotionValidationError } from '../validation';

describe('BlocksAPI', () => {
  const mockClient = {
    request: vi.fn(),
  } as unknown as NotionClient;

  const blocksAPI = new BlocksAPI(mockClient);

  const mockBlockResponse = {
    object: 'block',
    id: '123e4567-e89b-12d3-a456-426614174000',
    parent: { type: 'page_id', page_id: '223e4567-e89b-12d3-a456-426614174000' },
    type: 'paragraph',
    created_time: '2023-01-01T00:00:00.000Z',
    created_by: { object: 'user', id: '323e4567-e89b-12d3-a456-426614174000' },
    last_edited_time: '2023-01-02T00:00:00.000Z',
    last_edited_by: { object: 'user', id: '323e4567-e89b-12d3-a456-426614174000' },
    in_trash: false,
    has_children: false,
    paragraph: {
      rich_text: [
        {
          type: 'text',
          text: { content: 'Test paragraph', link: null },
          annotations: {
            bold: false,
            italic: false,
            strikethrough: false,
            underline: false,
            code: false,
            color: 'default',
          },
          plain_text: 'Test paragraph',
          href: null,
        },
      ],
      color: 'default',
    },
  };

  const mockPaginatedResponse = {
    object: 'list',
    results: [mockBlockResponse],
    next_cursor: null,
    has_more: false,
    type: 'block',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('retrieve', () => {
    it('should retrieve a block with filter_properties', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockBlockResponse);

      await blocksAPI.retrieve('123e4567-e89b-12d3-a456-426614174000', {
        filter_properties: ['prop1', 'prop2'],
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'GET',
        path: '/blocks/123e4567-e89b-12d3-a456-426614174000',
        query: { filter_properties: ['prop1', 'prop2'] },
      });
    });
  });

  describe('update', () => {
    it('should update a block', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockBlockResponse);

      const result = await blocksAPI.update('123e4567-e89b-12d3-a456-426614174000', {
        in_trash: false,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/blocks/123e4567-e89b-12d3-a456-426614174000',
        body: { in_trash: false },
      });
      expect(result).toBeInstanceOf(Block);
    });

    it('should update block type-specific properties', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockBlockResponse);

      await blocksAPI.update('123e4567-e89b-12d3-a456-426614174000', {
        paragraph: {
          rich_text: [{ type: 'text', text: { content: 'Updated' } }],
        },
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/blocks/123e4567-e89b-12d3-a456-426614174000',
        body: {
          paragraph: {
            rich_text: [{ type: 'text', text: { content: 'Updated' } }],
          },
        },
      });
    });
  });

  describe('children.list', () => {
    it('should list block children with pagination params', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockPaginatedResponse);

      await blocksAPI.children.list('123e4567-e89b-12d3-a456-426614174000', {
        page_size: 50,
        start_cursor: 'cursor123',
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'GET',
        path: '/blocks/123e4567-e89b-12d3-a456-426614174000/children',
        query: {
          page_size: '50',
          start_cursor: 'cursor123',
        },
      });
    });
  });

  describe('children.append', () => {
    it('should append children to a block', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(mockPaginatedResponse);

      const children = [
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ type: 'text', text: { content: 'New' } }] },
        },
      ];

      const result = await blocksAPI.children.append('123e4567-e89b-12d3-a456-426614174000', {
        children,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/blocks/123e4567-e89b-12d3-a456-426614174000/children',
        body: { children },
      });
      expect(result.results).toHaveLength(1);
      expect(result.results[0]).toBeInstanceOf(Block);
    });

    it.each([
      {
        desc: 'after_block',
        position: {
          type: 'after_block' as const,
          after_block: { id: '423e4567-e89b-12d3-a456-426614174000' },
        },
      },
      { desc: 'start', position: { type: 'start' as const } },
      { desc: 'end', position: { type: 'end' as const } },
    ])('should append children with $desc position', async ({ position }) => {
      vi.mocked(mockClient.request).mockResolvedValue(mockPaginatedResponse);

      const children = [
        {
          type: 'paragraph',
          paragraph: { rich_text: [{ type: 'text', text: { content: 'New' } }] },
        },
      ];

      await blocksAPI.children.append('123e4567-e89b-12d3-a456-426614174000', {
        children,
        position,
      });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'PATCH',
        path: '/blocks/123e4567-e89b-12d3-a456-426614174000/children',
        body: {
          children,
          position,
        },
      });
    });

    it('should throw validation error when children array exceeds limit', async () => {
      const children = new Array(101).fill({
        type: 'paragraph',
        paragraph: { rich_text: [] },
      });

      await expect(
        blocksAPI.children.append('123e4567-e89b-12d3-a456-426614174000', { children }),
      ).rejects.toThrow(NotionValidationError);
    });

    it('should include pagination parameters in response', async () => {
      const paginatedResponse = {
        ...mockPaginatedResponse,
        next_cursor: 'next-cursor-123',
        has_more: true,
      };
      vi.mocked(mockClient.request).mockResolvedValue(paginatedResponse);

      const result = await blocksAPI.children.append('123e4567-e89b-12d3-a456-426614174000', {
        children: [{ type: 'paragraph', paragraph: { rich_text: [] } }],
      });

      expect(result.next_cursor).toBe('next-cursor-123');
      expect(result.has_more).toBe(true);
    });
  });

  describe('meetingNotes.query', () => {
    it('should throw a validation error when sort exceeds 100 items', async () => {
      const sort = new Array(101).fill({ property: 'title', direction: 'ascending' });

      await expect(blocksAPI.meetingNotes.query({ sort })).rejects.toThrow(NotionValidationError);
    });

    it('should throw a validation error when limit is outside 1 to 50', async () => {
      await expect(blocksAPI.meetingNotes.query({ limit: 0 })).rejects.toThrow(
        NotionValidationError,
      );
      await expect(blocksAPI.meetingNotes.query({ limit: 51 })).rejects.toThrow(
        NotionValidationError,
      );
    });
  });

  describe('meetingNotes.create', () => {
    const meetingNoteResponse = {
      object: 'meeting_note_page_result',
      meeting_note: {
        object: 'block',
        id: '123e4567-e89b-12d3-a456-426614174000',
        type: 'meeting_notes',
        created_time: '2026-12-01T00:00:00.000Z',
        last_edited_time: '2026-12-01T00:00:00.000Z',
        created_by: { object: 'user', id: '223e4567-e89b-12d3-a456-426614174000' },
        last_edited_by: { object: 'user', id: '223e4567-e89b-12d3-a456-426614174000' },
        has_children: true,
        in_trash: false,
        meeting_notes: { is_full_page: true },
      },
      created: true,
    };

    it('should not retry a create without a calendar event on a server error', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(meetingNoteResponse);

      const result = await blocksAPI.meetingNotes.create({ title: 'Weekly sync' });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/meeting_notes',
        body: { title: 'Weekly sync' },
        retryOnServerError: false,
      });
      expect(result.created).toBe(true);
      expect(result.meeting_note.meeting_notes?.is_full_page).toBe(true);
    });

    it('should keep the retry for a create with a calendar event', async () => {
      vi.mocked(mockClient.request).mockResolvedValue({ ...meetingNoteResponse, created: false });
      const calendarEvent = {
        calendar: { account_id: 'account-1', calendar_id: 'calendar-1' },
        event_id: 'event-1',
      };

      const result = await blocksAPI.meetingNotes.create({ calendar_event: calendarEvent });

      expect(mockClient.request).toHaveBeenCalledWith({
        method: 'POST',
        path: '/meeting_notes',
        body: { calendar_event: calendarEvent },
      });
      expect(result.created).toBe(false);
    });

    it.each([
      { title: 'Weekly sync' },
      { markdown: '# Notes' },
      { markdown_version: 'v2' as const },
      { parent: { type: 'page_id' as const, page_id: '123e4567-e89b-12d3-a456-426614174000' } },
    ])('should reject calendar_event together with %j', async (contentField) => {
      await expect(
        blocksAPI.meetingNotes.create({
          ...contentField,
          calendar_event: {
            calendar: { account_id: 'account-1', calendar_id: 'calendar-1' },
            event_id: 'event-1',
          },
        }),
      ).rejects.toThrow(NotionValidationError);
      expect(mockClient.request).not.toHaveBeenCalled();
    });

    it('should accept a title of 2,000 characters and reject 2,001', async () => {
      vi.mocked(mockClient.request).mockResolvedValue(meetingNoteResponse);

      await blocksAPI.meetingNotes.create({ title: 'a'.repeat(2_000) });
      await expect(blocksAPI.meetingNotes.create({ title: 'a'.repeat(2_001) })).rejects.toThrow(
        NotionValidationError,
      );
    });
  });
});
