import type { NotionClient } from '../client';
import {
  type BlockPosition,
  blockSchema,
  type CreateMeetingNoteResponse,
  createMeetingNoteResponseSchema,
  type MarkdownVersion,
  type MeetingNotesQueryProperty,
  meetingNotesQueryResponseSchema,
  type NotificationOptions,
  type NotionBlock,
  type PaginatedList,
  paginatedListSchema,
  type PaginationParameters,
  type RequestStatus,
  type UpdateMeetingNoteResponse,
  updateMeetingNoteResponseSchema,
} from '../schemas';
import { Block } from '../models';
import { TRUSTED } from '../models/base.model';
import {
  LIMITS,
  NotionValidationError,
  validateArrayLength,
  validateNumberRange,
  validateStringLength,
} from '../validation';
import { BaseAPI } from './base.api';

/**
 * Filter condition for a meeting-notes query.
 *
 * @category Blocks
 */
export interface MeetingNotesQueryFilterCondition {
  property: MeetingNotesQueryProperty;
  filter: Record<string, unknown>;
}

/**
 * Filter for a meeting-notes query.
 *
 * @category Blocks
 */
export interface MeetingNotesQueryFilter {
  operator: 'and' | 'or';
  filters: MeetingNotesQueryFilterCondition[];
}

/**
 * Sort configuration for a meeting-notes query.
 *
 * @category Blocks
 */
export interface MeetingNotesQuerySort {
  property: string;
  direction: 'ascending' | 'descending';
}

/**
 * Options for querying meeting-notes blocks.
 *
 * @category Blocks
 */
export interface QueryMeetingNotesOptions {
  /** Filter configuration */
  filter?: MeetingNotesQueryFilter;

  /** Sort configuration (max 100) */
  sort?: MeetingNotesQuerySort[];

  /** Maximum number of results to return (1-50, default 50) */
  limit?: number;
}

/**
 * Result of a meeting-notes query. No cursor-based pagination -- only `hasMore`.
 *
 * @category Blocks
 */
export interface MeetingNotesQueryResult {
  results: Block[];
  hasMore: boolean;
  requestStatus?: RequestStatus;
}

/**
 * A calendar event to link to a meeting note.
 *
 * @category Blocks
 */
export interface MeetingNoteCalendarEvent {
  /** The calendar that holds the event */
  calendar: { account_id: string; calendar_id: string };

  /** The event ID in the calendar */
  event_id: string;
}

/**
 * Options for creating a meeting note.
 *
 * Send `calendar_event` alone, or send any of `parent`, `title`, `markdown`, and
 * `markdown_version`. You cannot combine `calendar_event` with the other content fields.
 *
 * @category Blocks
 */
export interface CreateMeetingNoteOptions {
  /** The parent of the new meeting-note page */
  parent?:
    { type: 'page_id'; page_id: string } | { type: 'data_source_id'; data_source_id: string };

  /** The meeting-note title (max 2,000 characters) */
  title?: string;

  /** The initial meeting-note content as markdown */
  markdown?: string;

  /** The syntax of `markdown`. Omit it to use the server default, `v2`. */
  markdown_version?: MarkdownVersion;

  /** Return the meeting note of this event, or create one when it does not exist */
  calendar_event?: MeetingNoteCalendarEvent;
}

/**
 * Options for linking a meeting note to a calendar event.
 *
 * @category Blocks
 */
export interface UpdateMeetingNoteOptions {
  /** The calendar event to link */
  calendar_event: MeetingNoteCalendarEvent;

  /**
   * Link the event even when other meeting notes are linked to it. Without this option, Notion
   * returns `409` when other meeting notes are linked to the event.
   */
  allow_other_meeting_notes?: boolean;
}

/**
 * Assert that a meeting-note create request is in the Notion limits.
 *
 * @throws {NotionValidationError}
 */
function validateCreateMeetingNote(options: CreateMeetingNoteOptions): void {
  const contentFields = ['parent', 'title', 'markdown', 'markdown_version'] as const;
  if (
    options.calendar_event !== undefined &&
    contentFields.some((field) => options[field] !== undefined)
  ) {
    throw new NotionValidationError(
      'calendar_event cannot be combined with parent, title, markdown, or markdown_version',
    );
  }
  if (options.title !== undefined) {
    validateStringLength(options.title, LIMITS.MEETING_NOTE_TITLE, 'title');
  }
}

/**
 * Options for retrieving a block.
 *
 * @category Blocks
 */
export interface RetrieveBlockOptions {
  /** Filter properties to include in the response */
  filter_properties?: string[];
}

/**
 * Options for appending children to a block.
 *
 * @category Blocks
 */
export interface AppendBlockChildrenOptions {
  /** Array of block objects to append (max 100) */
  children: unknown[];

  /** Position to insert the children (default: end) */
  position?: BlockPosition;

  /** Set `{ mode: 'silent' }` to skip the notifications for this change */
  notifications?: NotificationOptions;
}

/**
 * Response from appending children to a block.
 *
 * @category Blocks
 */
export interface AppendBlockChildrenResponse {
  /** The array of appended block objects */
  results: Block[];

  /** Cursor for pagination (if more than 100 children) */
  next_cursor: string | null;

  /** Whether there are more children to fetch */
  has_more: boolean;
}

/**
 * Options for updating a block.
 *
 * @category Blocks
 */
export interface UpdateBlockOptions {
  /** Block type-specific properties to update (depends on block type) */
  [blockType: string]: unknown;

  /** Move to trash or restore from trash */
  in_trash?: boolean;
}

/**
 * Blocks API client for working with Notion blocks.
 *
 * @category Blocks
 */
export class BlocksAPI extends BaseAPI<NotionBlock, Block> {
  protected config = {
    schema: blockSchema,
    ModelClass: Block,
    listType: 'block' as const,
  };

  constructor(protected readonly client: NotionClient) {
    super(client);
  }

  /**
   * Retrieve a block by ID.
   *
   * @param blockId - The ID of the block to retrieve (with or without dashes)
   * @param options - Options for filtering properties
   * @returns The block wrapped in a Block model
   *
   * @see https://developers.notion.com/reference/retrieve-a-block
   */
  async retrieve(blockId: string, options?: RetrieveBlockOptions): Promise<Block> {
    const query: Record<string, string | string[]> = {
      ...this.buildFilterPropertiesQuery(options?.filter_properties),
    };

    return this.retrieveResource(`/blocks/${blockId}`, query);
  }

  /**
   * Delete (archive) a block.
   *
   * @param blockId - The ID of the block to delete
   * @returns The deleted block wrapped in a Block model
   *
   * @see https://developers.notion.com/reference/delete-a-block
   */
  async delete(blockId: string): Promise<Block> {
    return this.deleteResource(`/blocks/${blockId}`);
  }

  /**
   * Update a block's properties.
   *
   * @param blockId - The ID of the block to update
   * @param options - Options for updating the block
   * @returns The updated block wrapped in a Block model
   *
   * @see https://developers.notion.com/reference/update-a-block
   */
  async update(blockId: string, options: UpdateBlockOptions): Promise<Block> {
    return this.updateResource(`/blocks/${blockId}`, options);
  }

  /**
   * Block children operations.
   */
  readonly children = {
    /**
     * List all children of a block (paginated).
     *
     * @param blockId - The ID of the parent block
     * @param params - Pagination parameters
     * @returns Paginated list of child blocks
     *
     * @see https://developers.notion.com/reference/get-block-children
     */
    list: async (blockId: string, params?: PaginationParameters): Promise<PaginatedList<Block>> => {
      const query = this.buildPaginationQuery(params);

      return this.listResources(`/blocks/${blockId}/children`, query);
    },

    /**
     * Append children blocks to a parent block.
     *
     * @param blockId - The ID of the parent block
     * @param options - Options for appending children
     * @returns Response with appended blocks
     *
     * @see https://developers.notion.com/reference/patch-block-children
     */
    append: async (
      blockId: string,
      options: AppendBlockChildrenOptions,
    ): Promise<AppendBlockChildrenResponse> => {
      validateArrayLength(options.children, LIMITS.ARRAY_ELEMENTS, 'children');

      const response = await this.client.request<PaginatedList<NotionBlock>>({
        method: 'PATCH',
        path: `/blocks/${blockId}/children`,
        body: options,
      });

      const listSchema = paginatedListSchema(blockSchema);
      const parsed = listSchema.parse(response);

      return {
        results: parsed.results.map((block) => new Block(block, TRUSTED)),
        next_cursor: parsed.next_cursor,
        has_more: parsed.has_more,
      };
    },
  };

  /**
   * Meeting-notes operations.
   */
  readonly meetingNotes = {
    /**
     * Create a full-page meeting note.
     *
     * Use a personal access token or a Worker token. Notion returns `403` for other tokens. A
     * Worker must send `parent` and cannot send `calendar_event`.
     *
     * With `calendar_event`, Notion returns the meeting note of the event. Notion creates the
     * meeting note only when it does not exist. `created` tells you which case occurred.
     *
     * Without `calendar_event`, each call creates a meeting note. The SDK does not retry this
     * call on a `5xx` response, because a repeat can create a duplicate.
     *
     * @param options - The parent, title, and content, or a calendar event
     * @returns The meeting-notes block and `created`
     * @throws {NotionValidationError} If `calendar_event` is combined with `parent`, `title`,
     * `markdown`, or `markdown_version`, or if `title` has more than 2,000 characters.
     *
     * @see https://developers.notion.com/reference/create-meeting-note-page
     */
    create: async (options: CreateMeetingNoteOptions = {}): Promise<CreateMeetingNoteResponse> => {
      validateCreateMeetingNote(options);

      const response = await this.client.request<unknown>({
        method: 'POST',
        path: '/meeting_notes',
        body: options,
        ...(options.calendar_event === undefined ? { retryOnServerError: false } : {}),
      });

      return createMeetingNoteResponseSchema.parse(response);
    },

    /**
     * Link a meeting note to a calendar event.
     *
     * Use a personal access token or a Worker token. Notion returns `403` for other tokens.
     *
     * @param meetingNoteId - The ID of the meeting-notes block
     * @param options - The calendar event, and whether to allow other linked meeting notes
     * @returns The meeting-notes block and the IDs of the other linked meeting notes
     *
     * @see https://developers.notion.com/reference/update-meeting-note-page
     */
    update: async (
      meetingNoteId: string,
      options: UpdateMeetingNoteOptions,
    ): Promise<UpdateMeetingNoteResponse> => {
      const response = await this.client.request<unknown>({
        method: 'PATCH',
        path: `/meeting_notes/${meetingNoteId}`,
        body: options,
      });

      return updateMeetingNoteResponseSchema.parse(response);
    },

    /**
     * Query meeting-notes blocks across the workspace.
     *
     * @param options - Filter, sort, and limit options
     * @returns Matching meeting-notes blocks
     * @throws {NotionValidationError} If `limit` is outside the range 1 to 50.
     *
     * @see https://developers.notion.com/reference/query-meeting-notes
     */
    query: async (options?: QueryMeetingNotesOptions): Promise<MeetingNotesQueryResult> => {
      if (options?.sort) {
        validateArrayLength(options.sort, LIMITS.ARRAY_ELEMENTS, 'sort');
      }

      if (options?.limit !== undefined) {
        validateNumberRange(options.limit, 1, 50, 'limit');
      }

      const body: Record<string, unknown> = {};

      if (options?.filter) {
        body.filter = options.filter;
      }

      if (options?.sort) {
        body.sort = options.sort;
      }

      if (options?.limit) {
        body.limit = options.limit;
      }

      const response = await this.client.request<unknown>({
        method: 'POST',
        path: '/blocks/meeting_notes/query',
        body: Object.keys(body).length > 0 ? body : undefined,
      });

      const parsed = meetingNotesQueryResponseSchema.parse(response);

      return {
        results: parsed.results.map((b) => new Block(b, TRUSTED)),
        hasMore: parsed.has_more,
        requestStatus: parsed.request_status,
      };
    },
  };
}
