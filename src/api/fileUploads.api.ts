import type { NotionClient } from '../client';
import {
  fileUploadSchema,
  type NotionFileUpload,
  type PaginatedList,
  type PaginationParameters,
} from '../schemas';
import { FileUpload } from '../models';
import { TRUSTED } from '../models/base.model';
import { LIMITS, NotionValidationError, validateNumberRange } from '../validation';
import { BaseAPI } from './base.api';
import { byteLengthOf, type FileData, toBlob } from './fileData';

/** The part size that Notion recommends for a multi-part upload, in bytes (10 MiB). */
const PART_SIZE_BYTES = 10 * 1_024 * 1_024;

/**
 * Options for a file that you send in one request. The maximum size is 20 MiB.
 *
 * @category File Uploads
 */
export interface InitiateSinglePartUploadOptions {
  /** The upload mode. `single_part` is the default. */
  mode?: 'single_part';

  /** The filename */
  filename: string;

  /** The MIME type of the file */
  content_type: string;

  /** The size of the file in bytes */
  content_length?: number;
}

/**
 * Options for a file that you send in parts. Use this mode for a file larger than 20 MiB.
 *
 * @category File Uploads
 */
export interface InitiateMultiPartUploadOptions {
  /** The upload mode */
  mode: 'multi_part';

  /** The filename */
  filename: string;

  /** The number of parts to send, from 1 to 10,000 */
  number_of_parts: number;

  /** The MIME type of the file. Omit it when the filename has an extension. */
  content_type?: string;
}

/**
 * Options for a file that Notion imports from a public URL.
 *
 * @category File Uploads
 */
export interface InitiateExternalUrlUploadOptions {
  /** The upload mode */
  mode: 'external_url';

  /** The filename */
  filename: string;

  /** The public HTTPS URL of the file */
  external_url: string;

  /** The MIME type of the file. Omit it when the filename has an extension. */
  content_type?: string;
}

/**
 * Options for initiating a file upload. `mode` sets how Notion gets the file.
 *
 * @category File Uploads
 */
export type InitiateFileUploadOptions =
  | InitiateSinglePartUploadOptions
  | InitiateMultiPartUploadOptions
  | InitiateExternalUrlUploadOptions;

/**
 * Options for listing file uploads.
 *
 * @category File Uploads
 */
export interface ListFileUploadsOptions extends PaginationParameters {
  /** Return only the file uploads with this status */
  status?: NotionFileUpload['status'];
}

export type { FileData } from './fileData';

/**
 * FileUploads API client for uploading files to Notion.
 *
 * @category File Uploads
 */
export class FileUploadsAPI extends BaseAPI<NotionFileUpload, FileUpload> {
  protected config = {
    schema: fileUploadSchema,
    ModelClass: FileUpload,
    listType: 'file_upload' as const,
  };

  constructor(protected readonly client: NotionClient) {
    super(client);
  }

  /**
   * Initiate a file upload.
   *
   * - `single_part` (default): send the file with one `upload()` call.
   * - `multi_part`: send each part with `upload()` and its part number. Then call `complete()`.
   *   Each part must be 5 MiB to 20 MiB. The last part can be smaller.
   * - `external_url`: Notion imports the file. Call `retrieve()` until the status is not
   *   `pending`.
   *
   * @param options - The upload mode and the file metadata
   * @returns The file upload object
   * @throws {NotionValidationError} If `number_of_parts` is not an integer from 1 to 10,000.
   *
   * @see https://developers.notion.com/reference/create-file
   */
  async initiate(options: InitiateFileUploadOptions): Promise<FileUpload> {
    if (options.mode === 'multi_part') {
      const { number_of_parts: parts } = options;
      validateNumberRange(parts, 1, LIMITS.FILE_UPLOAD_PARTS, 'number_of_parts');
      if (!Number.isInteger(parts)) {
        throw new NotionValidationError(`number_of_parts must be an integer (got ${parts})`);
      }
    }

    const response = await this.client.request<NotionFileUpload>({
      method: 'POST',
      path: '/file_uploads',
      body: options,
    });

    const parsed = fileUploadSchema.parse(response);
    return new FileUpload(parsed, TRUSTED);
  }

  /**
   * Upload file data to the upload URL from initiate(). Sends `multipart/form-data`
   * through the configured `NotionClient`.
   *
   * @param uploadUrl - The upload URL from initiate()
   * @param fileData - The file data to upload
   * @param contentType - The MIME type of the file
   * @param partNumber - The 1-based part number, for a multi-part upload of a file
   * larger than 20 MB. Pass a positive integer.
   * @throws {NotionValidationError} If `partNumber` is not a positive integer.
   * @throws {NotionAPIError} If the upload endpoint returns an error response.
   *
   * @see https://developers.notion.com/reference/upload-file
   */
  async upload(
    uploadUrl: string,
    fileData: FileData,
    contentType: string,
    partNumber?: number,
  ): Promise<void> {
    const form = new FormData();
    form.append('file', toBlob(fileData, contentType));

    if (partNumber !== undefined) {
      if (!Number.isInteger(partNumber) || partNumber < 1) {
        throw new NotionValidationError(
          `partNumber must be a positive integer (got ${partNumber})`,
        );
      }
      form.append('part_number', String(partNumber));
    }

    await this.client.sendFileUpload(uploadUrl, form);
  }

  /**
   * Complete a multi-part file upload after you send all of the parts. Notion completes a
   * single-part upload itself, so a single-part upload has no complete URL.
   *
   * @param completeUrl - The complete URL from initiate()
   * @returns The completed file upload object
   *
   * @see https://developers.notion.com/reference/complete-file-upload
   */
  async complete(completeUrl: string): Promise<FileUpload> {
    const response = await this.client.request<NotionFileUpload>({
      method: 'POST',
      path: FileUploadsAPI.toRequestPath(completeUrl),
      body: {},
    });

    const parsed = fileUploadSchema.parse(response);
    return new FileUpload(parsed, TRUSTED);
  }

  /**
   * Extract the request path from a complete URL.
   * Accept absolute URLs, for example `https://api.notion.com/v1/file_uploads/.../complete`.
   * Accept relative paths too, for example `/v1/file_uploads/.../complete` or the path alone.
   */
  private static toRequestPath(completeUrl: string): string {
    let path: string;

    try {
      path = new URL(completeUrl).pathname;
    } catch {
      path = completeUrl;
    }

    return path.replace(/^\/v1/, '');
  }

  /**
   * Helper method to upload a file in one call.
   * This combines the initiate and upload steps. It then completes a multi-part upload, or
   * retrieves the final status of a single-part upload.
   *
   * The SDK sends a file larger than 20 MiB in parts of 10 MiB, one after the other. Notion
   * accepts a file of this size only in a paid workspace.
   *
   * @param filename - The filename
   * @param fileData - The file data
   * @param contentType - The MIME type
   * @returns The completed file upload object
   * @throws {NotionValidationError} If Notion returns no upload URL.
   */
  async uploadFile(filename: string, fileData: FileData, contentType: string): Promise<FileUpload> {
    const contentLength = byteLengthOf(fileData);

    // Step 1: Initiate upload
    const isMultiPart = contentLength > LIMITS.FILE_UPLOAD_PART_BYTES;
    const numberOfParts = Math.ceil(contentLength / PART_SIZE_BYTES);
    const fileUpload = await this.initiate(
      isMultiPart
        ? {
            mode: 'multi_part',
            filename,
            content_type: contentType,
            number_of_parts: numberOfParts,
          }
        : { filename, content_type: contentType, content_length: contentLength },
    );

    // Step 2: Upload file
    if (!fileUpload.uploadUrl) {
      throw new NotionValidationError(`File upload ${fileUpload.id} has no upload URL`);
    }
    if (isMultiPart) {
      const blob = toBlob(fileData, contentType);
      for (let part = 1; part <= numberOfParts; part++) {
        const end = part * PART_SIZE_BYTES;
        const chunk = blob.slice(end - PART_SIZE_BYTES, end, contentType);
        await this.upload(fileUpload.uploadUrl, chunk, contentType, part);
      }
    } else {
      await this.upload(fileUpload.uploadUrl, fileData, contentType);
    }

    // Step 3: Complete a multi-part upload. Notion completes a single-part upload itself.
    return fileUpload.completeUrl
      ? this.complete(fileUpload.completeUrl)
      : this.retrieve(fileUpload.id);
  }

  /**
   * List the file uploads of the current connection (paginated). The most recent is first.
   *
   * @param options - Status filter and pagination options
   * @returns Paginated list of file uploads
   *
   * @see https://developers.notion.com/reference/list-file-uploads
   */
  async list(options?: ListFileUploadsOptions): Promise<PaginatedList<FileUpload>> {
    return this.listResources('/file_uploads', {
      ...(options?.status ? { status: options.status } : {}),
      ...this.buildPaginationQuery(options),
    });
  }

  /**
   * Get the status of a file upload.
   *
   * @param fileUploadId - The ID of the file upload
   * @returns The file upload object with current status
   *
   * @see https://developers.notion.com/reference/retrieve-file-upload
   */
  async retrieve(fileUploadId: string): Promise<FileUpload> {
    const response = await this.client.request<NotionFileUpload>({
      method: 'GET',
      path: `/file_uploads/${fileUploadId}`,
    });

    const parsed = fileUploadSchema.parse(response);
    return new FileUpload(parsed, TRUSTED);
  }
}
