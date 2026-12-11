import type { NotionClient } from '../client';
import type {
  MarkdownContentResponse,
  MarkdownVersion,
  NotificationOptions,
  NotionPage,
  PageMarkdown,
  PropertyItemResponse,
} from '../schemas';
import {
  markdownContentResponseSchema,
  pageMarkdownSchema,
  pageSchema,
  propertyItemResponseSchema,
} from '../schemas';
import { Page } from '../models';
import {
  LIMITS,
  NotionValidationError,
  validateArrayLength,
  validateNumberRange,
} from '../validation';
import { BaseAPI } from './base.api';

/**
 * Options for retrieving a page.
 */
export interface RetrievePageOptions {
  /** Filter properties to include in the response (max 100) */
  filter_properties?: string[];
}

/**
 * Parent for creating a page.
 */
export type CreatePageParent =
  { page_id: string } | { database_id: string } | { data_source_id: string } | { workspace: true };

/**
 * Options for creating a page.
 */
export interface CreatePageOptions {
  /** The parent object (page, database, data source, or workspace) */
  parent: CreatePageParent;

  /** Page properties (title required for page parent, schema must match for database parent) */
  properties?: Record<string, unknown>;

  /** Page icon (emoji, file, or external) */
  icon?: unknown;

  /** Page cover image */
  cover?: unknown;

  /** Page content blocks (max 100) */
  children?: unknown[];

  /**
   * Page content as a markdown string, as an alternative to `properties`/`children`.
   * Mutually exclusive with `properties` and `children`.
   */
  markdown?: string;

  /**
   * The syntax of `markdown`. Omit it to use the server default, `v2`.
   */
  markdown_version?: MarkdownVersion;

  /** Template to apply when creating the page */
  template?: { type: 'none' } | { type: 'default' } | { type: 'template_id'; template_id: string };

  /** Position of the new page */
  position?:
    | { type: 'after_block'; after_block: { id: string } }
    | { type: 'page_start' }
    | { type: 'page_end' };

  /** Set `{ mode: 'silent' }` to skip the notifications for this change */
  notifications?: NotificationOptions;
}

/**
 * Parent for moving a page.
 */
export type MovePageParent =
  { type: 'page_id'; page_id: string } | { type: 'data_source_id'; data_source_id: string };

/**
 * Assert that `markdown` isn't combined with `properties`/`children` when creating a page.
 *
 * @throws {NotionValidationError}
 */
function validateMarkdownExclusivity(options: {
  markdown?: string;
  properties?: Record<string, unknown>;
  children?: unknown[];
}): void {
  if (options.markdown !== undefined && (options.properties || options.children)) {
    throw new NotionValidationError('markdown cannot be combined with properties or children');
  }
}

/**
 * Options for retrieving a page's content as markdown.
 */
export interface GetPageMarkdownOptions {
  /** Include meeting-note transcript content in the markdown output */
  include_transcript?: boolean;

  /** The markdown syntax to return. Omit it to use the server default, `v2`. */
  markdown_version?: MarkdownVersion;
}

/**
 * A single find-and-replace edit against a page's markdown content.
 */
export interface MarkdownContentUpdate {
  /** The exact existing markdown substring to replace */
  old_str: string;

  /** The replacement markdown content */
  new_str: string;

  /** Replace all occurrences of `old_str` instead of just the first */
  replace_all_matches?: boolean;
}

/**
 * Where `insert_content` puts the new markdown.
 *
 * - `start`: at the start of the page.
 * - `end`: at the end of the page. This is the default when you omit `position`.
 * - `after_content`: after the markdown that `anchor` identifies.
 * - `before_content`: before the markdown that `anchor` identifies.
 *
 * An `anchor` must match exactly one place in the page. The match must start at the start of a
 * block and include the markdown syntax, for example `## Action items`. Notion returns a
 * `400 validation_error` for an anchor that matches no place or more than one place. Notion
 * also rejects an anchor in a table, a column, a tab, a meeting-notes section, or a copied
 * synced block.
 *
 * @category Pages
 */
export type MarkdownInsertPosition =
  | { type: 'start' }
  | { type: 'end' }
  | { type: 'after_content'; anchor: string }
  | { type: 'before_content'; anchor: string };

/**
 * Options for updating a page's markdown content.
 */
export type UpdatePageMarkdownOptions = {
  /** The markdown syntax of the content. Omit it to use the server default, `v2`. */
  markdown_version?: MarkdownVersion;
} & (
  | {
      type: 'update_content';
      /** The edits to apply (max 100) */
      content_updates: MarkdownContentUpdate[];
      allow_deleting_content?: boolean;
      allow_async?: boolean;
    }
  | {
      type: 'replace_content';
      new_str: string;
      allow_deleting_content?: boolean;
      allow_async?: boolean;
    }
  | {
      type: 'insert_content';
      content: string;
      /** Where to insert `content`. Omit it to append to the end of the page. */
      position?: MarkdownInsertPosition;
      allow_async?: boolean;
    }
);

/**
 * Assert that a markdown update is in the Notion limits before the SDK sends it.
 *
 * @throws {NotionValidationError}
 */
function validateMarkdownUpdate(options: UpdatePageMarkdownOptions): void {
  if (options.type === 'update_content') {
    validateArrayLength(options.content_updates, LIMITS.ARRAY_ELEMENTS, 'content_updates');
    return;
  }
  if (
    options.type === 'insert_content' &&
    (options.position?.type === 'after_content' || options.position?.type === 'before_content') &&
    options.position.anchor.trim().length === 0
  ) {
    throw new NotionValidationError(
      'insert_content position anchor must contain a character that is not whitespace',
    );
  }
}

/**
 * Options for retrieving a page property item.
 *
 * @category Pages
 */
export interface RetrievePagePropertyOptions {
  /** The cursor value from a previous response */
  start_cursor?: string;

  /** The number of items to return (max 100) */
  page_size?: number;
}

/**
 * Options for updating a page.
 */
export interface UpdatePageOptions {
  /** Page properties to update */
  properties?: Record<string, unknown>;

  /** Update the page icon */
  icon?: unknown;

  /** Update the page cover */
  cover?: unknown;

  /** Lock or unlock the page from editing */
  is_locked?: boolean;

  /** Move to trash or restore from trash */
  in_trash?: boolean;

  /** Template to apply to the page */
  template?: { type: 'default' } | { type: 'template_id'; template_id: string };

  /** Erase all existing content from the page */
  erase_content?: boolean;

  /** Set `{ mode: 'silent' }` to skip the notifications for this change */
  notifications?: NotificationOptions;
}

/**
 * Pages API client for working with Notion pages.
 *
 * @category Pages
 */
export class PagesAPI extends BaseAPI<NotionPage, Page> {
  protected config = {
    schema: pageSchema,
    ModelClass: Page,
    listType: 'page' as const,
  };

  constructor(protected readonly client: NotionClient) {
    super(client);
  }

  /**
   * Page property operations.
   */
  readonly properties = {
    /**
     * Retrieve one property of a page.
     *
     * A page object returns at most 25 entries for a relation, rollup, rich text, title, or
     * people property. Call this method to get all of the entries. For a list property, pass
     * `next_cursor` from each response as `start_cursor` to get the next page of results.
     *
     * @param pageId - The ID of the page
     * @param propertyId - The ID of the property, as Notion returns it. Notion URL-encodes some
     * IDs, for example `a%3Ab`. Pass the ID unchanged.
     * @param options - Pagination options
     * @returns One property item, or a paginated list of property items
     * @throws {NotionValidationError} If `page_size` is outside the range 1 to 100.
     *
     * @see https://developers.notion.com/reference/retrieve-a-page-property
     */
    retrieve: async (
      pageId: string,
      propertyId: string,
      options?: RetrievePagePropertyOptions,
    ): Promise<PropertyItemResponse> => {
      if (options?.page_size !== undefined) {
        validateNumberRange(options.page_size, 1, LIMITS.ARRAY_ELEMENTS, 'page_size');
      }

      const query: Record<string, string | number> = {};
      if (options?.start_cursor !== undefined) {
        query.start_cursor = options.start_cursor;
      }
      if (options?.page_size !== undefined) {
        query.page_size = options.page_size;
      }

      const response = await this.client.request<unknown>({
        method: 'GET',
        path: `/pages/${pageId}/properties/${propertyId}`,
        query: Object.keys(query).length > 0 ? query : undefined,
      });

      return propertyItemResponseSchema.parse(response);
    },
  };

  /**
   * Retrieve a page by ID.
   *
   * @param pageId - The ID of the page to retrieve (with or without dashes)
   * @param options - Options for filtering properties
   * @returns The page wrapped in a Page model
   *
   * @see https://developers.notion.com/reference/retrieve-a-page
   */
  async retrieve(pageId: string, options?: RetrievePageOptions): Promise<Page> {
    const query: Record<string, string | string[]> = {
      ...this.buildFilterPropertiesQuery(options?.filter_properties),
    };

    return this.retrieveResource(`/pages/${pageId}`, query);
  }

  /**
   * Create a new page.
   *
   * @param options - Options for creating the page
   * @returns The created page wrapped in a Page model
   *
   * @see https://developers.notion.com/reference/post-page
   */
  async create(options: CreatePageOptions): Promise<Page> {
    validateMarkdownExclusivity(options);
    if (options.children) {
      validateArrayLength(options.children, LIMITS.ARRAY_ELEMENTS, 'children');
    }

    return this.createResource('/pages', options);
  }

  /**
   * Retrieve a page's content as markdown.
   *
   * @param pageId - The ID of the page to retrieve
   * @param options - Options for retrieving the markdown content
   * @returns The page's markdown content
   *
   * @see https://developers.notion.com/guides/data-apis/working-with-markdown-content
   */
  async getMarkdown(pageId: string, options?: GetPageMarkdownOptions): Promise<PageMarkdown> {
    const query: Record<string, string> = {};
    if (options?.include_transcript !== undefined) {
      query.include_transcript = String(options.include_transcript);
    }
    if (options?.markdown_version !== undefined) {
      query.markdown_version = options.markdown_version;
    }

    const response = await this.client.request<unknown>({
      method: 'GET',
      path: `/pages/${pageId}/markdown`,
      query: Object.keys(query).length > 0 ? query : undefined,
    });

    return pageMarkdownSchema.parse(response);
  }

  /**
   * Update a page's content as markdown.
   *
   * Set `allow_async: true` to allow asynchronous processing for large writes.
   * In that case, the API returns an `async_task` handle instead of the completed
   * content. Poll the task with `notion.asyncTasks.poll(task.id)`.
   *
   * For `update_content`, Notion applies each edit that matches. It reports each edit that
   * does not match in the `warnings` array of the response. The request fails only when no
   * edit that changes content matches. An async update does not return warnings.
   *
   * The SDK throws `NotionValidationError` before the request when `content_updates` has more than
   * 100 edits, or when a `position.anchor` is empty or contains only whitespace.
   *
   * A `504 gateway_timeout` response does not guarantee the write failed. The SDK
   * does not retry this call automatically on a `504`. Verify the page content before
   * you retry.
   *
   * @param pageId - The ID of the page to update
   * @param options - The markdown update to apply
   * @returns The updated markdown content, or an async task handle if processed asynchronously
   *
   * @see https://developers.notion.com/guides/data-apis/working-with-markdown-content
   */
  async updateMarkdown(
    pageId: string,
    options: UpdatePageMarkdownOptions,
  ): Promise<MarkdownContentResponse> {
    validateMarkdownUpdate(options);

    const response = await this.client.request<unknown>({
      method: 'PATCH',
      path: `/pages/${pageId}/markdown`,
      body: options,
      retryOnGatewayTimeout: false,
    });

    return markdownContentResponseSchema.parse(response);
  }

  /**
   * Update a page's properties, icon, cover, or trash status.
   *
   * @param pageId - The ID of the page to update
   * @param options - Options for updating the page
   * @returns The updated page wrapped in a Page model
   *
   * @see https://developers.notion.com/reference/patch-page
   */
  async update(pageId: string, options: UpdatePageOptions): Promise<Page> {
    return this.updateResource(`/pages/${pageId}`, options);
  }

  /**
   * Move a page to a new parent page or data source.
   *
   * @param pageId - The ID of the page to move
   * @param parent - The new parent (a page or a data source)
   * @returns The moved page wrapped in a Page model
   *
   * @see https://developers.notion.com/reference/move-page
   */
  async move(pageId: string, parent: MovePageParent): Promise<Page> {
    return this.createResource(`/pages/${pageId}/move`, { parent });
  }

  /**
   * Move a page to trash (convenience method).
   *
   * @param pageId - The ID of the page to trash
   * @returns The trashed page wrapped in a Page model
   */
  async trash(pageId: string): Promise<Page> {
    return this.update(pageId, { in_trash: true });
  }

  /**
   * Restore a trashed page (convenience method).
   *
   * @param pageId - The ID of the page to restore
   * @returns The restored page wrapped in a Page model
   */
  async restore(pageId: string): Promise<Page> {
    return this.update(pageId, { in_trash: false });
  }
}
