import { BaseModel, type TRUSTED } from './base.model';
import { type FileImportResult, fileUploadSchema, type NotionFileUpload } from '../schemas';

/**
 * FileUpload model class with helper methods.
 *
 * @category File Uploads
 */
export class FileUpload extends BaseModel<NotionFileUpload> {
  constructor(data: NotionFileUpload, trusted?: typeof TRUSTED) {
    super(data, fileUploadSchema, trusted);
  }

  /**
   * Returns "file_upload" - the object type.
   */
  get object(): 'file_upload' {
    return this.data.object;
  }

  /**
   * Returns the file upload ID.
   */
  get id(): string {
    return this.data.id;
  }

  /**
   * Returns the created time as a Date object.
   */
  get createdTime(): Date {
    return new Date(this.data.created_time);
  }

  /**
   * Returns the expiry time as a Date object (or null if not set).
   */
  get expiryTime(): Date | null {
    return this.data.expiry_time ? new Date(this.data.expiry_time) : null;
  }

  /**
   * Returns the upload status.
   */
  get status(): 'pending' | 'uploaded' | 'expired' | 'failed' {
    return this.data.status;
  }

  /**
   * Returns the filename (or null if not set).
   */
  get filename(): string | null {
    return this.data.filename;
  }

  /**
   * Returns the content type (MIME type).
   */
  get contentType(): string | null {
    return this.data.content_type;
  }

  /**
   * Returns the content length in bytes.
   */
  get contentLength(): number | null {
    return this.data.content_length;
  }

  /**
   * Returns the URL to upload the file. Only a pending upload has this URL.
   */
  get uploadUrl(): string | undefined {
    return this.data.upload_url;
  }

  /**
   * Returns the URL to complete the upload. Only a pending multi-part upload has this URL.
   */
  get completeUrl(): string | undefined {
    return this.data.complete_url;
  }

  /**
   * Returns the file import result. Only an import from an external URL has this result.
   */
  get fileImportResult(): FileImportResult | undefined {
    return this.data.file_import_result;
  }

  /**
   * Checks if the upload is pending.
   */
  isPending(): boolean {
    return this.data.status === 'pending';
  }

  /**
   * Checks if the upload is complete.
   */
  isUploaded(): boolean {
    return this.data.status === 'uploaded';
  }

  /**
   * Checks if the upload has expired.
   */
  isExpired(): boolean {
    return this.data.status === 'expired';
  }

  /**
   * Checks if the upload has failed.
   */
  isFailed(): boolean {
    return this.data.status === 'failed';
  }
}
