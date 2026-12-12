import type { NotionClient } from '../client';
import {
  dataSourceSchema,
  type NotionDataSource,
  type NotionPage,
  pageSchema,
  type PaginatedList,
  type PaginationParameters,
} from '../schemas';
import { DataSource, Page } from '../models';
import { TRUSTED } from '../models/base.model';
import { buildFilterPropertiesQuery } from './base.api';

/**
 * Search filter object type.
 * As of API version 2025-09-03, search returns data sources instead of databases.
 *
 * @category Search
 */
export type SearchFilterObject = 'page' | 'data_source';

/**
 * Search filter configuration.
 *
 * Combine `in_trash` with the object filter (`property`/`value`), or use it alone
 * to list only trashed content.
 *
 * @category Search
 */
export type SearchFilter =
  | {
      /** Filter by object type */
      value: SearchFilterObject;

      /** Property to filter on (always "object" for this filter type) */
      property: 'object';

      /** Whether to list only trashed pages and data sources */
      in_trash?: boolean;
    }
  | {
      /** Whether to list only trashed pages and data sources */
      in_trash: boolean;
    };

/**
 * Search sort configuration.
 *
 * @category Search
 */
export interface SearchSort {
  /** Sort by timestamp */
  timestamp: 'last_edited_time';

  /** Sort direction */
  direction: 'ascending' | 'descending';
}

/**
 * Options for searching.
 *
 * @category Search
 */
export interface SearchOptions extends PaginationParameters {
  /** Search query string */
  query?: string;

  /** Filter configuration */
  filter?: SearchFilter;

  /** Sort configuration */
  sort?: SearchSort;

  /**
   * Page property names or IDs to include in each page result (max 100). Notion skips a
   * name or ID that does not exist on a page.
   *
   * On Notion API version `2026-12-01`, each page result contains only the title property when
   * you omit this option.
   */
  filter_properties?: string[];
}

/**
 * Search result item (can be a page or data source).
 * As of API version 2025-09-03, search returns data sources instead of databases.
 *
 * @category Search
 */
export type SearchResult = Page | DataSource;

/**
 * Search API client for searching across the workspace.
 *
 * @category Search
 */
export class SearchAPI {
  constructor(private readonly client: NotionClient) {}

  /**
   * Search across all pages and data sources in the workspace.
   * As of API version 2025-09-03, search returns data sources instead of databases.
   *
   * @param options - Search options (query, filter, sort, pagination, filter properties)
   * @returns Paginated list of pages and/or data sources matching the search
   *
   * @see https://developers.notion.com/reference/post-search
   */
  async query(options?: SearchOptions): Promise<PaginatedList<SearchResult>> {
    const body: Record<string, unknown> = {
      ...(options?.query ? { query: options.query } : {}),
      ...(options?.filter ? { filter: options.filter } : {}),
      ...(options?.sort ? { sort: options.sort } : {}),
    };

    if (options?.page_size) {
      body.page_size = options.page_size;
    }

    if (options?.start_cursor) {
      body.start_cursor = options.start_cursor;
    }

    const filterQuery = buildFilterPropertiesQuery(options?.filter_properties);
    const query = Object.keys(filterQuery).length > 0 ? filterQuery : undefined;

    const response = await this.client.request<PaginatedList<NotionPage | NotionDataSource>>({
      method: 'POST',
      path: '/search',
      query,
      body: Object.keys(body).length > 0 ? body : undefined,
    });

    // The API returns mixed results (pages and data sources)
    // We need to parse each result based on its object type
    const results: SearchResult[] = response.results.map((item) => {
      if (item.object === 'page') {
        const parsed = pageSchema.parse(item);
        return new Page(parsed, TRUSTED);
      } else {
        const parsed = dataSourceSchema.parse(item);
        return new DataSource(parsed, TRUSTED);
      }
    });

    return {
      object: 'list',
      results,
      next_cursor: response.next_cursor,
      has_more: response.has_more,
      type: 'page_or_data_source',
    };
  }
}
