import { describe, expect, it } from 'vitest';
import { blockSchema } from './block.schema';
import type { NotionBlock } from './block.schema';

describe('blockSchema', () => {
  const baseBlock = {
    object: 'block' as const,
    id: '123e4567-e89b-12d3-a456-426614174000',
    parent: {
      type: 'page_id' as const,
      page_id: '123e4567-e89b-12d3-a456-426614174001',
    },
    created_time: '2024-01-01T00:00:00.000Z',
    created_by: {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174002',
    },
    last_edited_time: '2024-01-02T00:00:00.000Z',
    last_edited_by: {
      object: 'user' as const,
      id: '123e4567-e89b-12d3-a456-426614174003',
    },
    in_trash: false,
    has_children: false,
  };

  const richTextArray = [
    {
      type: 'text' as const,
      text: { content: 'Hello', link: null },
      annotations: {
        bold: false,
        italic: false,
        strikethrough: false,
        underline: false,
        code: false,
        color: 'default' as const,
      },
      plain_text: 'Hello',
      href: null,
    },
  ];

  const externalFile = {
    type: 'external' as const,
    external: { url: 'https://example.com/file.pdf' },
  };

  describe('base block properties', () => {
    it('should parse a valid paragraph block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'paragraph',
        paragraph: {
          rich_text: richTextArray,
          color: 'default',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should reject invalid object literal', () => {
      const block = {
        ...baseBlock,
        object: 'not-block',
        type: 'paragraph',
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });

    it('should reject invalid UUID', () => {
      const block = {
        ...baseBlock,
        id: 'not-a-uuid',
        type: 'paragraph',
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });

    it('should reject invalid datetime format', () => {
      const block = {
        ...baseBlock,
        type: 'paragraph',
        created_time: 'not-a-datetime',
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });
  });

  describe('heading blocks', () => {
    it('should parse heading_1 block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_1',
        heading_1: {
          rich_text: richTextArray,
          color: 'blue',
          is_toggleable: false,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse heading_2 block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_2',
        heading_2: {
          rich_text: richTextArray,
          color: 'red',
          is_toggleable: true,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse heading_3 block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_3',
        heading_3: {
          rich_text: richTextArray,
          color: 'green',
          is_toggleable: false,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse heading_4 block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_4',
        heading_4: {
          rich_text: richTextArray,
          color: 'yellow',
          is_toggleable: false,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse toggleable heading_1 with children', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_1',
        has_children: true,
        heading_1: {
          rich_text: richTextArray,
          color: 'default',
          is_toggleable: true,
          children: [
            {
              ...baseBlock,
              id: '123e4567-e89b-12d3-a456-426614174010',
              type: 'paragraph',
              paragraph: {
                rich_text: richTextArray,
                color: 'default',
              },
            },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse toggleable heading_2 with children', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_2',
        has_children: true,
        heading_2: {
          rich_text: richTextArray,
          color: 'blue',
          is_toggleable: true,
          children: [
            {
              ...baseBlock,
              id: '123e4567-e89b-12d3-a456-426614174011',
              type: 'bulleted_list_item',
              bulleted_list_item: {
                rich_text: richTextArray,
                color: 'default',
              },
            },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse toggleable heading_3 with nested children', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'heading_3',
        has_children: true,
        heading_3: {
          rich_text: richTextArray,
          color: 'purple',
          is_toggleable: true,
          children: [
            {
              ...baseBlock,
              id: '123e4567-e89b-12d3-a456-426614174012',
              type: 'paragraph',
              has_children: true,
              paragraph: {
                rich_text: richTextArray,
                color: 'default',
                children: [
                  {
                    ...baseBlock,
                    id: '123e4567-e89b-12d3-a456-426614174013',
                    type: 'paragraph',
                    paragraph: {
                      rich_text: richTextArray,
                      color: 'default',
                    },
                  },
                ],
              },
            },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('list blocks', () => {
    it('should parse bulleted_list_item block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'bulleted_list_item',
        bulleted_list_item: {
          rich_text: richTextArray,
          color: 'default',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse numbered_list_item block with options', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'numbered_list_item',
        numbered_list_item: {
          rich_text: richTextArray,
          color: 'default',
          list_start_index: 5,
          list_format: 'roman',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse to_do block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'to_do',
        to_do: {
          rich_text: richTextArray,
          checked: true,
          color: 'green',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('media blocks', () => {
    it('should parse an image block and keep its caption', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'image',
        image: {
          type: 'external',
          external: { url: 'https://example.com/image.png' },
          caption: richTextArray,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.image?.caption).toHaveLength(1);
      }
    });

    it('should parse a video block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'video',
        video: {
          type: 'external',
          external: { url: 'https://example.com/clip.mp4' },
          caption: [],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse an audio block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'audio',
        audio: {
          type: 'external',
          external: { url: 'https://example.com/track.mp3' },
          caption: [],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should default caption to an empty array when the media block omits it', () => {
      const block = {
        ...baseBlock,
        type: 'image',
        image: {
          type: 'external',
          external: { url: 'https://example.com/image.png' },
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.image?.caption).toEqual([]);
      }
    });

    it('should parse a pdf block with an inlined external file', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'pdf',
        pdf: {
          caption: richTextArray,
          type: 'external',
          external: { url: 'https://example.com/document.pdf' },
          name: 'document.pdf',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse a file block with an inlined Notion-hosted file', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'file',
        file: {
          caption: richTextArray,
          type: 'file',
          file: {
            url: 'https://s3.us-west-2.amazonaws.com/notion/data.csv',
            expiry_time: '2024-02-01T00:00:00.000Z',
          },
          name: 'data.csv',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.file?.file?.url).toContain('data.csv');
      }
    });

    it('should parse a file block that uses a file_upload reference', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'file',
        file: {
          caption: [],
          type: 'file_upload',
          file_upload: { id: '123e4567-e89b-12d3-a456-426614174010' },
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should reject a media block whose type has no matching file object', () => {
      const block = {
        ...baseBlock,
        type: 'image',
        image: {
          type: 'external',
          caption: [],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });
  });

  describe('link_to_page block', () => {
    it('should parse a link_to_page block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'link_to_page',
        link_to_page: {
          type: 'page_id',
          page_id: '123e4567-e89b-12d3-a456-426614174011',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.link_to_page?.page_id).toBe('123e4567-e89b-12d3-a456-426614174011');
      }
    });

    it('should reject a link_to_page block whose type has no matching ID field', () => {
      const block = {
        ...baseBlock,
        type: 'link_to_page',
        link_to_page: {
          type: 'page_id',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });
  });

  describe('content blocks', () => {
    it('should parse paragraph block with children', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'paragraph',
        has_children: true,
        paragraph: {
          rich_text: richTextArray,
          color: 'yellow',
          children: [
            {
              ...baseBlock,
              id: '123e4567-e89b-12d3-a456-426614174010',
              type: 'paragraph',
              paragraph: {
                rich_text: richTextArray,
                color: 'default',
              },
            },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse callout block with emoji icon', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'callout',
        callout: {
          rich_text: richTextArray,
          icon: { type: 'emoji', emoji: '📝' },
          color: 'gray_background',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse callout block with file icon', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'callout',
        callout: {
          rich_text: richTextArray,
          icon: externalFile,
          color: 'blue_background',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse quote block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'quote',
        quote: {
          rich_text: richTextArray,
          color: 'default',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse toggle block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'toggle',
        toggle: {
          rich_text: richTextArray,
          color: 'default',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('code blocks', () => {
    it('should parse code block with valid language', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'code',
        code: {
          caption: [],
          rich_text: richTextArray,
          language: 'typescript',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse code block with python language', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'code',
        code: {
          caption: richTextArray,
          rich_text: richTextArray,
          language: 'python',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('special blocks', () => {
    it('should parse bookmark block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'bookmark',
        bookmark: {
          caption: richTextArray,
          url: 'https://example.com',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should reject bookmark with invalid URL', () => {
      const block = {
        ...baseBlock,
        type: 'bookmark',
        bookmark: {
          caption: richTextArray,
          url: 'not-a-url',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });

    it('should parse embed block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'embed',
        embed: {
          url: 'https://youtube.com/watch?v=123',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse link_preview block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'link_preview',
        link_preview: {
          url: 'https://github.com',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse equation block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'equation',
        equation: {
          expression: 'E = mc^2',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse breadcrumb block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'breadcrumb',
        breadcrumb: {},
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse divider block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'divider',
        divider: {},
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse unsupported block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'unsupported',
        unsupported: {},
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('database and page blocks', () => {
    it('should parse child_database block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'child_database',
        child_database: {
          title: 'My Database',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse child_page block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'child_page',
        child_page: {
          title: 'My Page',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('synced blocks', () => {
    it('should parse synced_block with synced_from', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'synced_block',
        synced_block: {
          synced_from: {
            type: 'block_id',
            block_id: '123e4567-e89b-12d3-a456-426614174020',
          },
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse synced_block with null synced_from (original block)', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'synced_block',
        synced_block: {
          synced_from: null,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('table blocks', () => {
    it('should parse table block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'table',
        table: {
          table_width: 3,
          has_column_header: true,
          has_row_header: false,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse table_row block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'table_row',
        table_row: {
          cells: [richTextArray, richTextArray, richTextArray],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse table_of_contents block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'table_of_contents',
        table_of_contents: {
          color: 'gray',
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('column blocks', () => {
    it('should parse column_list block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'column_list',
        column_list: {},
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should preserve nested column children instead of stripping them (regression)', () => {
      const block = {
        ...baseBlock,
        type: 'column_list' as const,
        column_list: {
          children: [
            {
              ...baseBlock,
              id: '123e4567-e89b-12d3-a456-426614174007',
              type: 'column' as const,
              column: {},
            },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      if (result.success) {
        const columnList = result.data.column_list as { children?: unknown[] };
        expect(columnList.children).toHaveLength(1);
      }
    });

    it('should parse column block with width_ratio', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'column',
        column: {
          width_ratio: 0.5,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should reject column with invalid width_ratio (> 1)', () => {
      const block = {
        ...baseBlock,
        type: 'column',
        column: {
          width_ratio: 1.5,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });

    it('should reject column with invalid width_ratio (< 0)', () => {
      const block = {
        ...baseBlock,
        type: 'column',
        column: {
          width_ratio: -0.1,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(false);
    });
  });

  describe('tab blocks', () => {
    it('should parse a minimal tab block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'tab',
        tab: {},
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should preserve nested children instead of stripping them (regression)', () => {
      const block = {
        ...baseBlock,
        type: 'tab' as const,
        tab: {
          children: [
            {
              ...baseBlock,
              id: '123e4567-e89b-12d3-a456-426614174008',
              type: 'paragraph' as const,
              paragraph: { rich_text: richTextArray, color: 'default' as const },
            },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      if (result.success) {
        const tab = result.data.tab as { children?: unknown[] };
        expect(tab.children).toHaveLength(1);
      }
    });

    it.each([
      { type: 'emoji' as const, emoji: '📎' },
      externalFile,
      { type: 'icon' as const, icon: { name: 'star', color: 'blue' as const } },
      {
        type: 'custom_emoji' as const,
        custom_emoji: { id: '123e4567-e89b-12d3-a456-426614174009' },
      },
    ])('should parse a paragraph with a %j icon', (icon) => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'paragraph',
        paragraph: {
          rich_text: richTextArray,
          color: 'default',
          icon,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });
  });

  describe('template and meeting_notes blocks', () => {
    it('should parse template block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'template',
        template: {
          rich_text: richTextArray,
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse a minimal meeting_notes block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'meeting_notes',
        meeting_notes: {
          title: richTextArray,
          status: 'in_progress',
          children: {},
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse a meeting_notes block with calendar_event and recording', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'meeting_notes',
        meeting_notes: {
          title: richTextArray,
          status: 'succeeded',
          children: {
            summary_block_id: '123e4567-e89b-12d3-a456-426614174010',
            notes_block_id: '123e4567-e89b-12d3-a456-426614174011',
            transcript_block_id: '123e4567-e89b-12d3-a456-426614174012',
          },
          calendar_event: { start_time: '2026-01-01T10:00:00.000Z' },
          recording: { start_time: '2026-01-01T10:00:00.000Z' },
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
    });

    it('should parse a full-page meeting_notes block with a calendar event ID', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'meeting_notes',
        meeting_notes: {
          is_full_page: true,
          status: 'notes_ready',
          calendar_event: {
            start_time: '2026-01-01T10:00:00.000Z',
            end_time: '2026-01-01T11:00:00.000Z',
            event_id: 'event-123',
            attendees: [],
          },
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      expect(result.data?.meeting_notes?.is_full_page).toBe(true);
      expect(result.data?.meeting_notes?.calendar_event?.event_id).toBe('event-123');
    });
  });

  // ---------------------------------------------------------------------------
  // Table merged cells
  // ---------------------------------------------------------------------------

  describe('table merged_cells', () => {
    it('should parse merged_cells on a table block', () => {
      const block: NotionBlock = {
        ...baseBlock,
        type: 'table',
        table: {
          table_width: 3,
          has_column_header: true,
          has_row_header: false,
          merged_cells: [
            { row_index: 0, column_index: 0, row_span: 1, column_span: 2 },
            { row_index: 1, column_index: 2, row_span: 2, column_span: 1 },
          ],
        },
      };

      const result = blockSchema.safeParse(block);
      expect(result.success).toBe(true);
      expect(result.data?.table?.merged_cells).toHaveLength(2);
    });

    it('should reject a merged cell with a non-integer span', () => {
      const block = {
        ...baseBlock,
        type: 'table',
        table: {
          table_width: 2,
          has_column_header: false,
          has_row_header: false,
          merged_cells: [{ row_index: 0, column_index: 0, row_span: 1.5, column_span: 1 }],
        },
      };

      expect(blockSchema.safeParse(block).success).toBe(false);
    });
  });
});
