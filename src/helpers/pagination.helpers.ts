import type { PaginatedList } from '../schemas';

/**
 * Pagination helpers that collect all results from paginated Notion API endpoints.
 *
 * The Notion API uses cursor-based pagination. Each list endpoint returns a
 * `PaginatedList<T>` object with `results`, `next_cursor`, and `has_more` properties.
 * These helpers fetch every page automatically.
 *
 * @example
 * ```typescript
 * import { Notion, paginate } from '@visus-io/notion-sdk-ts';
 *
 * const notion = new Notion({ auth: process.env.NOTION_TOKEN });
 *
 * // Collect all blocks from a page
 * const allBlocks = await paginate((cursor) =>
 *   notion.blocks.children.list('page-id', { start_cursor: cursor, page_size: 100 })
 * );
 *
 * // Collect all pages from a database query
 * const allPages = await paginate((cursor) =>
 *   notion.dataSources.query('data-source-id', {
 *     start_cursor: cursor,
 *     filter: filter.status('Status').equals('Active'),
 *   })
 * );
 *
 * // Iterate through pages one at a time
 * for await (const block of paginateIterator((cursor) =>
 *   notion.blocks.children.list('page-id', { start_cursor: cursor })
 * )) {
 *   console.log(block.type);
 * }
 * ```
 */

/**
 * Fetch function that returns a paginated list.
 * This function receives an optional cursor. It returns the next page of results.
 *
 * @category Pagination
 */
export type PaginatedFetchFunction<T> = (cursor?: string) => Promise<PaginatedList<T>>;

/**
 * Return the cursor for the next page, or `undefined` when iteration must stop
 * (`has_more` is `false`, or `next_cursor` is `null`). Warn when the result is a
 * truncated query (`request_status.type === 'incomplete'`).
 */
function nextCursor<T>(response: PaginatedList<T>): string | undefined {
  if (response.request_status?.type === 'incomplete') {
    console.warn(
      'Notion returned a truncated query result (the 10,000-result cap was reached). ' +
        'This paginate helper stops here and the result set is incomplete. ' +
        'Use collectAllDataSourceRows() or iterateAllDataSourceRows() to read every row.',
    );
  }

  if (!response.has_more || response.next_cursor === null) {
    return undefined;
  }

  return response.next_cursor ?? undefined;
}

/**
 * Collects all results from a paginated endpoint by automatically following cursors.
 *
 * This function fetches pages until `has_more` is `false` or `next_cursor` is `null`.
 * It collects all results into one array. Use this function when you need all results
 * at once.
 *
 * This helper does not work around the 10,000-result cap on data source, view, and
 * meeting-notes queries. When a query hits that cap, the result set is truncated and
 * this helper writes a warning. Use {@link collectAllDataSourceRows} for those queries.
 *
 * @param fetchPage - Function that fetches a single page of results
 * @returns Array containing all results from all pages
 *
 * @example
 * ```typescript
 * // Get all blocks from a page
 * const blocks = await paginate((cursor) =>
 *   notion.blocks.children.list('page-id', { start_cursor: cursor, page_size: 100 })
 * );
 *
 * // Get all pages from a database query with filters
 * const pages = await paginate((cursor) =>
 *   notion.dataSources.query('data-source-id', {
 *     start_cursor: cursor,
 *     page_size: 100,
 *     filter: filter.status('Status').equals('Active'),
 *   })
 * );
 *
 * // Get all comments on a page
 * const comments = await paginate((cursor) =>
 *   notion.comments.list('page-id', { start_cursor: cursor })
 * );
 *
 * // Get all users in workspace
 * const users = await paginate((cursor) =>
 *   notion.users.list({ start_cursor: cursor })
 * );
 *
 * // Search all pages
 * const searchResults = await paginate((cursor) =>
 *   notion.search.query({
 *     query: 'project',
 *     filter: { property: 'object', value: 'page' },
 *     start_cursor: cursor,
 *   })
 * );
 * ```
 *
 * @category Pagination
 */
export async function paginate<T>(fetchPage: PaginatedFetchFunction<T>): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | undefined;

  do {
    const response = await fetchPage(cursor);
    all.push(...response.results);
    cursor = nextCursor(response);
  } while (cursor);

  return all;
}

/**
 * Creates an async iterator that yields individual items from paginated results.
 *
 * This function iterates over large result sets without loading everything into
 * memory. It fetches one page at a time and yields items as needed. Use this function
 * with `for await...of` to process results one at a time.
 *
 * @param fetchPage - Function that fetches a single page of results
 * @yields Individual items from each page
 *
 * @example
 * ```typescript
 * // Process blocks one at a time
 * for await (const block of paginateIterator((cursor) =>
 *   notion.blocks.children.list('page-id', { start_cursor: cursor })
 * )) {
 *   console.log(block.type, block.id);
 *   if (block.isTextBlock()) {
 *     console.log(block.getPlainText());
 *   }
 * }
 *
 * // Process database pages one at a time with filtering
 * for await (const page of paginateIterator((cursor) =>
 *   notion.dataSources.query('data-source-id', {
 *     start_cursor: cursor,
 *     filter: filter.status('Status').equals('Active'),
 *   })
 * )) {
 *   console.log(page.getTitle());
 *   // Process page without loading all pages into memory
 * }
 *
 * // Process search results one at a time
 * for await (const result of paginateIterator((cursor) =>
 *   notion.search.query({ query: 'meeting', start_cursor: cursor })
 * )) {
 *   console.log(result.url);
 * }
 * ```
 *
 * @category Pagination
 */
export async function* paginateIterator<T>(
  fetchPage: PaginatedFetchFunction<T>,
): AsyncGenerator<T, void, undefined> {
  let cursor: string | undefined;

  do {
    const response = await fetchPage(cursor);
    for (const item of response.results) {
      yield item;
    }
    cursor = nextCursor(response);
  } while (cursor);
}

/**
 * Collects all results. Returns the items together with pagination metadata.
 *
 * Use this function when you need the page count or the total number of API
 * calls.
 *
 * @param fetchPage - Function that fetches a single page of results
 * @returns Object containing all results and pagination metadata
 *
 * @example
 * ```typescript
 * const { items, pageCount, totalCount } = await paginateWithMetadata((cursor) =>
 *   notion.blocks.children.list('page-id', { start_cursor: cursor })
 * );
 *
 * console.log(`Fetched ${totalCount} blocks across ${pageCount} pages`);
 * ```
 *
 * @category Pagination
 */
export async function paginateWithMetadata<T>(fetchPage: PaginatedFetchFunction<T>): Promise<{
  items: T[];
  pageCount: number;
  totalCount: number;
}> {
  const items: T[] = [];
  let cursor: string | undefined;
  let pageCount = 0;

  do {
    const response = await fetchPage(cursor);
    items.push(...response.results);
    cursor = nextCursor(response);
    pageCount++;
  } while (cursor);

  return {
    items,
    pageCount,
    totalCount: items.length,
  };
}

// ---------------------------------------------------------------------------
// Windowed collection for capped data source / view queries
// ---------------------------------------------------------------------------

/**
 * Fetch function for windowed row collection. It extends
 * {@link PaginatedFetchFunction} with a second parameter: the ISO 8601
 * `created_time` lower bound for the next window. This parameter appears only
 * after the previous window hits the query result limit
 * (`request_status.type === 'incomplete'`). Merge this bound into your own
 * created_time-ascending query, for example
 * `filter.createdTime().onOrAfter(createdTimeCursor)`.
 *
 * @category Pagination
 */
export type WindowedFetchFunction<T extends { id: string; createdTime: Date }> = (
  cursor: string | undefined,
  createdTimeCursor: string | undefined,
) => Promise<PaginatedList<T>>;

/**
 * Throw if a capped window gave no new rows.
 *
 * In this case, more rows share one exact `created_time` than fit in one window. The
 * `created_time >=` filter cannot separate them. A new query returns the same rows again.
 *
 * @param yieldedThisWindow - Whether the window gave at least one new row
 * @param lastCreatedTime - The `created_time` of the last row seen
 * @throws {Error} If the window gave no new rows
 */
function assertWindowProgress(yieldedThisWindow: boolean, lastCreatedTime: Date): void {
  if (!yieldedThisWindow) {
    throw new Error(
      `More than one window's worth of rows share the same created_time (${lastCreatedTime.toISOString()}); ` +
        'iterateAllDataSourceRows cannot make forward progress past this timestamp.',
    );
  }
}

/**
 * Iterates over every row of a data source query. It works around the API's
 * 10,000-result-per-query cap.
 *
 * Data source and view queries cap at 10,000 results. When a query hits this cap, the
 * response's `has_more` field is still `false`. Following `next_cursor` and `has_more`
 * alone silently truncates the result set. When a window hits the cap
 * (`request_status.type === 'incomplete'`), this function starts a new query filtered
 * to `created_time >=` the last row seen. It de-duplicates rows by `id` across the
 * window boundary. The query must sort by `created_time` in ascending order.
 *
 * @param fetchWindow - Function that fetches one page. Pass the current cursor. After
 * a window hits the cap, also pass a `created_time` lower bound for the next window.
 * @yields Individual rows across all windows
 *
 * @example
 * ```typescript
 * const rows = collectAllDataSourceRows((cursor, createdTimeCursor) =>
 *   notion.dataSources.query(dataSourceId, {
 *     start_cursor: cursor,
 *     sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
 *     filter: createdTimeCursor
 *       ? filter.and(baseFilter, filter.createdTime().onOrAfter(createdTimeCursor))
 *       : baseFilter,
 *   }),
 * );
 * ```
 *
 * @category Pagination
 */
export async function* iterateAllDataSourceRows<T extends { id: string; createdTime: Date }>(
  fetchWindow: WindowedFetchFunction<T>,
): AsyncGenerator<T, void, undefined> {
  // Rows repeat across a window boundary only when they share the exact `created_time`
  // used as the next window's lower bound (results are sorted ascending by created_time,
  // so ties are always contiguous). Tracking only that trailing tie group -- instead of
  // every id ever yielded -- keeps memory bounded regardless of result set size.
  let tailTimeMs: number | undefined;
  let tailIds = new Set<string>();
  let cursor: string | undefined;
  let createdTimeCursor: string | undefined;
  let lastCreatedTime: Date | undefined;
  let hasMore = true;

  while (hasMore) {
    const response = await fetchWindow(cursor, createdTimeCursor);
    let yieldedThisWindow = false;

    for (const item of response.results) {
      const itemTimeMs = item.createdTime.getTime();

      if (tailTimeMs !== undefined && itemTimeMs === tailTimeMs && tailIds.has(item.id)) {
        continue;
      }

      if (tailTimeMs === undefined || itemTimeMs > tailTimeMs) {
        tailTimeMs = itemTimeMs;
        tailIds = new Set();
      }

      tailIds.add(item.id);
      lastCreatedTime = item.createdTime;
      yieldedThisWindow = true;
      yield item;
    }

    if (response.request_status?.type === 'incomplete' && lastCreatedTime) {
      // has_more is false here, so normal cursor pagination would silently stop short.
      // Start a fresh window scoped to created_time >= the last row seen, de-duping by
      // id across the boundary (created_time, not last_edited_time -- the latter shifts
      // rows between windows).
      assertWindowProgress(yieldedThisWindow, lastCreatedTime);
      cursor = undefined;
      createdTimeCursor = lastCreatedTime.toISOString();
      hasMore = true;
    } else {
      cursor = response.next_cursor ?? undefined;
      hasMore = cursor !== undefined;
    }
  }
}

/**
 * Collects every row of a data source query into an array. It works around the API's
 * 10,000-result-per-query cap. See {@link iterateAllDataSourceRows} for the windowing
 * behavior.
 *
 * @param fetchWindow - Function that fetches one page. Pass the current cursor. After
 * a window hits the cap, also pass a `created_time` lower bound for the next window.
 * @returns Array containing all rows across all windows
 *
 * @category Pagination
 */
export async function collectAllDataSourceRows<T extends { id: string; createdTime: Date }>(
  fetchWindow: WindowedFetchFunction<T>,
): Promise<T[]> {
  const all: T[] = [];
  for await (const item of iterateAllDataSourceRows(fetchWindow)) {
    all.push(item);
  }
  return all;
}
