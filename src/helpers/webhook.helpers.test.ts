import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';
import { webhook } from './webhook.helpers';
import { buildWebhookEvent } from '../testUtils/fixtures';
import { NotionValidationError } from '../validation';

describe('webhook helpers', () => {
  const verificationToken = 'test-verification-token';
  const body = buildWebhookEvent('page.created', { workspace_name: 'Café 日本' });
  const rawBody = JSON.stringify(body);

  describe('sign', () => {
    it('should produce a signature matching an independently-computed HMAC', () => {
      const expected = `sha256=${createHmac('sha256', verificationToken).update(rawBody).digest('hex')}`;

      const signature = webhook.sign(body, verificationToken);

      expect(signature).toBe(expected);
    });

    it('should sign a raw string body as-is without re-serializing', () => {
      const expected = `sha256=${createHmac('sha256', verificationToken).update(rawBody).digest('hex')}`;

      const signature = webhook.sign(rawBody, verificationToken);

      expect(signature).toBe(expected);
    });
  });

  // ---------------------------------------------------------------------------
  // Byte bodies
  // ---------------------------------------------------------------------------

  describe('byte bodies', () => {
    const bytes = new TextEncoder().encode(rawBody);

    it('should sign a Buffer and a Uint8Array the same as the string', () => {
      const expected = webhook.sign(rawBody, verificationToken);

      expect(webhook.sign(Buffer.from(rawBody), verificationToken)).toBe(expected);
      expect(webhook.sign(bytes, verificationToken)).toBe(expected);
    });

    it('should verify a Buffer and a Uint8Array', () => {
      const signature = webhook.sign(rawBody, verificationToken);

      expect(webhook.verifySignature(Buffer.from(rawBody), signature, verificationToken)).toBe(
        true,
      );
      expect(webhook.verifySignature(bytes, signature, verificationToken)).toBe(true);
    });
  });

  describe('parseEvent', () => {
    it('should parse a string, a Buffer, and a Uint8Array', () => {
      expect(webhook.parseEvent(rawBody)).toEqual(body);
      expect(webhook.parseEvent(Buffer.from(rawBody))).toEqual(body);
      expect(webhook.parseEvent(new TextEncoder().encode(rawBody))).toEqual(body);
    });

    it('should throw NotionValidationError for invalid JSON', () => {
      expect(() => webhook.parseEvent('{"id":')).toThrow(NotionValidationError);
      expect(() => webhook.parseEvent('')).toThrow(/not valid JSON/);
    });

    it('should throw ZodError for JSON that is not an event', () => {
      expect(() => webhook.parseEvent('{}')).toThrow(ZodError);
    });

    it('should throw ZodError for the one-time verification request', () => {
      expect(() => webhook.parseEvent('{"verification_token":"secret_test"}')).toThrow(ZodError);
    });
  });

  describe('verifySignature', () => {
    it('should return true for a signature produced by sign() with the same token/body', () => {
      const signature = webhook.sign(body, verificationToken);

      expect(webhook.verifySignature(rawBody, signature, verificationToken)).toBe(true);
    });

    it('should return false for a signature generated with a different token', () => {
      const signature = webhook.sign(body, 'other-token');

      expect(webhook.verifySignature(rawBody, signature, verificationToken)).toBe(false);
    });

    it('should return false when the body has been tampered with', () => {
      const signature = webhook.sign(body, verificationToken);
      const tamperedBody = JSON.stringify({ ...body, workspace_name: 'tampered' });

      expect(webhook.verifySignature(tamperedBody, signature, verificationToken)).toBe(false);
    });

    it('should return false for an empty token, even if the signature matches', () => {
      const signature = `sha256=${createHmac('sha256', '').update(rawBody).digest('hex')}`;

      expect(webhook.verifySignature(rawBody, signature, '')).toBe(false);
    });

    it('should return false (not throw) for a missing token', () => {
      const signature = webhook.sign(body, verificationToken);
      const missingToken = undefined as unknown as string;

      expect(webhook.verifySignature(rawBody, signature, missingToken)).toBe(false);
    });

    it('should return false (not throw) for a null header', () => {
      expect(webhook.verifySignature(rawBody, null, verificationToken)).toBe(false);
    });

    it('should return false (not throw) for an undefined header', () => {
      expect(webhook.verifySignature(rawBody, undefined, verificationToken)).toBe(false);
    });

    it('should return false (not throw) for an empty string header', () => {
      expect(webhook.verifySignature(rawBody, '', verificationToken)).toBe(false);
    });

    it('should return false (not throw) for a signature of a different length', () => {
      expect(webhook.verifySignature(rawBody, 'sha256=short', verificationToken)).toBe(false);
    });
  });
});
