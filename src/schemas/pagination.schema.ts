import * as z from 'zod';

/**
 * Pagination schemas and utilities.
 *
 * The Notion API uses cursor-based pagination for list endpoints. Responses include
 * results, a next_cursor, and a has_more flag. This file provides reusable schemas
 * and types to work with paginated responses.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/intro#pagination
 */

/**
 * Paginated list response type.
 * As of API version 2025-09-03, search results use 'data_source' and
 * 'page_or_data_source' instead of 'database' and 'page_or_database'.
 *
 * @category Pagination
 */
export type PaginatedListType =
  | 'agent'
  | 'block'
  | 'comment'
  | 'custom_emoji'
  | 'database'
  | 'data_source'
  | 'file_upload'
  | 'page'
  | 'page_or_database'
  | 'page_or_data_source'
  | 'plugin'
  | 'property_item'
  | 'session'
  | 'session_event'
  | 'user'
  | 'view';

/**
 * Reasons why a query result can be incomplete even when `has_more` is `false`.
 * This happens only when a query hits the 10,000-result pagination depth cap.
 *
 * @category Pagination
 */
export const REQUEST_STATUS_INCOMPLETE_REASONS = ['query_result_limit_reached'] as const;
/**
 * The reason for an incomplete query result: one of {@link REQUEST_STATUS_INCOMPLETE_REASONS}.
 *
 * @category Pagination
 */
export type RequestStatusIncompleteReason = (typeof REQUEST_STATUS_INCOMPLETE_REASONS)[number];

/**
 * Whether a list response holds all of the results. `incomplete_reason` is present only when
 * `type` is `incomplete`.
 *
 * This schema flags a truncated query even though `has_more` is `false`. For example,
 * data source, view, and meeting-notes queries cap at 10,000 results. Callers that need
 * every row must detect this. Then they must re-query with a narrower filter (see the
 * pagination helpers).
 *
 * @category Pagination
 */
export const requestStatusSchema = z.object({
  type: z.enum(['complete', 'incomplete']),
  incomplete_reason: z.enum(REQUEST_STATUS_INCOMPLETE_REASONS).optional(),
});
/**
 * Whether a list response holds all of the results. Check `type === 'incomplete'` to find a
 * truncated result.
 *
 * @category Pagination
 */
export type RequestStatus = z.infer<typeof requestStatusSchema>;

/**
 * Base paginated list response schema.
 *
 * @category Pagination
 */
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export const paginatedListSchema = <T extends z.ZodType>(resultSchema: T) => {
  return z.object({
    object: z.literal('list'),
    results: z.array(resultSchema),
    next_cursor: z.string().trim().nullable(),
    has_more: z.boolean(),
    type: z.enum([
      'agent',
      'block',
      'comment',
      'custom_emoji',
      'database',
      'data_source',
      'file_upload',
      'page',
      'page_or_database',
      'page_or_data_source',
      'plugin',
      'property_item',
      'session',
      'session_event',
      'user',
      'view',
    ]),
    request_status: requestStatusSchema.optional(),
  });
};

/**
 * Pagination parameters for requests.
 *
 * @category Pagination
 */
export interface PaginationParameters {
  /** The number of items to return (default: 100, max: 100) */
  page_size?: number;

  /**
   * The cursor value from a previous response.
   * Pass it to continue pagination.
   * The SDK treats `null` the same as omitted.
   */
  start_cursor?: string | null;
}

/**
 * Helper to create paginated response type.
 *
 * @category Pagination
 */
export type PaginatedList<T> = {
  object: 'list';
  results: T[];
  next_cursor: string | null;
  has_more: boolean;
  type: PaginatedListType;
  request_status?: RequestStatus;
};
