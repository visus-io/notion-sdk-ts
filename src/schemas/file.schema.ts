import * as z from 'zod';
import { notionDateStringSchema } from './shared.schema';

/**
 * Notion file object schemas.
 *
 * Files can be Notion-hosted (uploaded through the UI), API-uploaded (via the file upload
 * API), or externally hosted (with a URL). This schema applies to page and block icons,
 * covers, and file attachments.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/file-object
 */

/** Notion-hosted file. */
const notionFileSchema = z.object({
  type: z.literal('file'),
  file: z.object({
    url: z.url(),
    expiry_time: notionDateStringSchema,
  }),
});

/** API-uploaded file. */
const fileUploadSchema = z.object({
  type: z.literal('file_upload'),
  file_upload: z.object({
    id: z.uuid(),
  }),
});

/** Externally hosted file. */
const externalFileSchema = z.object({
  type: z.literal('external'),
  external: z.object({
    url: z.url(),
  }),
});

/**
 * A file object: a file that Notion hosts, an API upload, or an external URL.
 *
 * @category File Uploads
 */
export const fileSchema = z.discriminatedUnion('type', [
  notionFileSchema,
  fileUploadSchema,
  externalFileSchema,
]);

/**
 * A file object: {@link NotionHostedFile}, {@link UploadedFile}, or {@link ExternalFile}.
 *
 * @category File Uploads
 */
export type NotionFile = z.infer<typeof fileSchema>;
/**
 * A file that Notion hosts. Its URL is temporary and expires at `expiry_time`.
 *
 * @category File Uploads
 */
export type NotionHostedFile = z.infer<typeof notionFileSchema>;
/**
 * A reference to a file upload, by its ID.
 *
 * @category File Uploads
 */
export type UploadedFile = z.infer<typeof fileUploadSchema>;
/**
 * A file that is available at an external URL. Notion does not host it.
 *
 * @category File Uploads
 */
export type ExternalFile = z.infer<typeof externalFileSchema>;
