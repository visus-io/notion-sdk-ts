import { createHmac, timingSafeEqual } from 'node:crypto';
import { type NotionWebhookEvent, webhookEventSchema } from '../schemas/webhookEvent.schema';
import { NotionValidationError } from '../validation';

/**
 * Webhook signature and payload helpers.
 *
 * Notion signs webhook payloads with HMAC-SHA256. It signs the raw JSON request body
 * and keys the signature with the subscription's verification token. Notion sends the
 * signature in the `X-Notion-Signature` header as `sha256=<hex digest>`.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/webhooks
 */

function computeSignature(rawBody: string | Uint8Array, verificationToken: string): string {
  return `sha256=${createHmac('sha256', verificationToken).update(rawBody).digest('hex')}`;
}

/**
 * Sign a payload to generate test webhook signatures.
 *
 * @param body - The payload to sign. This function signs a string or a
 * `Uint8Array` (such as a `Buffer`) as-is. It converts anything else with
 * `JSON.stringify` first. This is safe because the caller controls the
 * serialization of their own payload.
 * @param verificationToken - The webhook subscription's verification token
 * @returns The `sha256=<hex digest>` signature
 *
 * @example
 * ```ts
 * const signature = webhook.sign(testEvent, verificationToken);
 * ```
 */
function sign(body: unknown, verificationToken: string): string {
  return computeSignature(
    typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
    verificationToken,
  );
}

/**
 * Verify an incoming webhook's `X-Notion-Signature` header via constant-time comparison.
 *
 * IMPORTANT: `rawBody` must be the exact raw request body that Notion sent. Do not use
 * `JSON.stringify(parsedBody)`. Re-serializing a parsed object can produce a different
 * byte sequence (key order, whitespace) than the original signed body, and this
 * silently breaks verification. Use your framework's raw-body access, for example
 * Express's `express.raw()` or `req.rawBody`. Do not use `req.body` after JSON
 * middleware parses it.
 *
 * @param rawBody - The exact raw request body Notion sent, as a string or as bytes
 * @param signatureHeader - The value of the `X-Notion-Signature` request header
 * @param verificationToken - The webhook subscription's verification token
 * @returns `true` if the signature is valid. Returns `false` for a mismatch,
 * malformed input, or an empty or missing `verificationToken`. This function never throws.
 *
 * @example
 * ```ts
 * const isValid = webhook.verifySignature(rawBody, req.headers['x-notion-signature'], verificationToken);
 * ```
 */
function verifySignature(
  rawBody: string | Uint8Array,
  signatureHeader: string | null | undefined,
  verificationToken: string,
): boolean {
  // An empty key still gives a valid HMAC, so anyone could forge a signature for it.
  if (!signatureHeader || !verificationToken) {
    return false;
  }

  const expected = Buffer.from(computeSignature(rawBody, verificationToken));
  const actual = Buffer.from(signatureHeader);

  // timingSafeEqual throws on mismatched buffer lengths, so guard explicitly.
  if (expected.length !== actual.length) {
    return false;
  }

  return timingSafeEqual(expected, actual);
}

/**
 * Parse the raw body of a webhook request into a typed event.
 *
 * IMPORTANT: This function does not verify the signature. Call `verifySignature()` first with
 * the same `rawBody`.
 *
 * Check `event.type` to narrow `entity` and `data`. An event type that this SDK does not know
 * has `type: 'unknown'`, and `unknown_type` holds the value from Notion.
 *
 * The one-time verification request is not an event. Parse it with `webhookVerificationSchema`.
 *
 * @param rawBody - The raw request body Notion sent, as a string or as bytes
 * @returns The validated event
 * @throws {NotionValidationError} If `rawBody` is not valid JSON
 * @throws {ZodError} If the JSON does not match the event schema
 * @see https://developers.notion.com/reference/webhooks-events-delivery
 *
 * @example
 * ```ts
 * const event = webhook.parseEvent(rawBody);
 *
 * if (event.type === 'page.content_updated') {
 *   console.log(event.entity.id, event.data.updated_blocks);
 * }
 * ```
 */
function parseEvent(rawBody: string | Uint8Array): NotionWebhookEvent {
  const text = typeof rawBody === 'string' ? rawBody : Buffer.from(rawBody).toString('utf8');

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new NotionValidationError('Webhook body is not valid JSON');
  }

  return webhookEventSchema.parse(json);
}

/**
 * Helpers for signing, verifying, and parsing Notion webhook payloads.
 *
 * @example
 * ```ts
 * import { webhook } from '@visus-io/notion-sdk-ts';
 *
 * const isValid = webhook.verifySignature(rawBody, req.headers['x-notion-signature'], verificationToken);
 * const event = isValid ? webhook.parseEvent(rawBody) : undefined;
 * ```
 *
 * @category Helpers
 */
export const webhook = {
  parseEvent,
  sign,
  verifySignature,
};
