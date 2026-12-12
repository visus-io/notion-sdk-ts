import * as z from 'zod';
import { notionDateStringSchema, openEnumSchema } from './shared.schema';

/**
 * The result of a file import from an external URL.
 *
 * @category File Uploads
 */
export const fileImportResultSchema = z.discriminatedUnion('type', [
  z.looseObject({
    type: z.literal('success'),
    imported_time: z.iso.datetime({ offset: true }),
    success: z.looseObject({}),
  }),
  z.looseObject({
    type: z.literal('error'),
    imported_time: z.iso.datetime({ offset: true }),
    error: z.looseObject({
      type: openEnumSchema([
        'validation_error',
        'internal_system_error',
        'download_error',
        'upload_error',
      ]),
      code: z.string().trim(),
      message: z.string().trim(),
      parameter: z.string().trim().nullable(),
      status_code: z.int().nullable(),
    }),
  }),
]);
/**
 * The result of a file import from an external URL.
 *
 * @category File Uploads
 */
export type FileImportResult = z.infer<typeof fileImportResultSchema>;

/**
 * Notion file upload object schema.
 *
 * File uploads represent files uploaded to Notion through the API. Each file upload has
 * a temporary upload URL. Each file upload has one of these states: pending, uploaded,
 * expired, or failed.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/file-upload
 *
 * @category File Uploads
 */
export const fileUploadSchema = z.object({
  object: z.literal('file_upload'),
  id: z.uuid(),
  created_time: notionDateStringSchema,
  expiry_time: notionDateStringSchema.nullable(),
  status: z.enum(['pending', 'uploaded', 'expired', 'failed']),
  filename: z.string().trim().nullable(),
  content_type: z.string().trim().nullable(),
  content_length: z.number().nullable(),
  /** Only a `pending` file upload has this field. */
  upload_url: z.string().trim().optional(),
  /** Only a `pending` multi-part file upload has this field. */
  complete_url: z.string().trim().optional(),
  /** Only an import from an external URL has this field, after the import ends. */
  file_import_result: fileImportResultSchema.optional(),
});

/**
 * A file upload object, as Notion returns it.
 *
 * @category File Uploads
 */
export type NotionFileUpload = z.infer<typeof fileUploadSchema>;
