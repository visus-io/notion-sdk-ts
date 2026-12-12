import * as z from 'zod';
import { requiredActionSchema, sessionErrorSchema, sessionStatusSchema } from './session.schema';

/**
 * Session event schemas.
 *
 * A session event is one durable record in the history of a session: a user message, an agent
 * message, agent thinking, a tool call, a tool result, or a status change. Query them with
 * `sessions.events.query()`. A streamed `event.committed` envelope has the same shape.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/notion-agent-apis/query-session-events
 */

/**
 * The session event types that this SDK knows. Notion can add new types.
 *
 * @category Agents
 */
export const SESSION_EVENT_TYPES = [
  'user.message',
  'agent.message',
  'agent.thinking',
  'agent.tool_use',
  'agent.tool_result',
  'session.status',
] as const;
/**
 * A session event type that this SDK knows: one of {@link SESSION_EVENT_TYPES}.
 *
 * @category Agents
 */
export type SessionEventType = (typeof SESSION_EVENT_TYPES)[number];

const baseEventShape = {
  object: z.literal('session_event'),
  id: z.string().trim(),
  session_id: z.string().trim(),
  sequence: z.int(),
  created_at: z.string().trim(),
};

const textContentSchema = z.looseObject({
  type: z.literal('text'),
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- message text must preserve whitespace from Notion API
  text: z.string(),
});

const fileContentSchema = z.looseObject({
  type: z.literal('file'),
  name: z.string().trim(),
  content_type: z.string().trim(),
  url: z.string().trim(),
  expiry_time: z.string().trim().optional(),
});

const KNOWN_CONTENT_TYPES: ReadonlySet<string> = new Set(['text', 'file']);

/**
 * A content type that this SDK does not know yet. A known type never matches this schema.
 * The output sets `type` to `'unknown'` and keeps the original value in `unknown_type`.
 */
const unknownContentSchema = z
  .looseObject({
    type: z
      .string()
      .trim()
      .refine((type) => !KNOWN_CONTENT_TYPES.has(type), {
        error: 'Known content types must match their own schema',
      }),
  })
  .transform(({ type, ...rest }) => ({ ...rest, type: 'unknown' as const, unknown_type: type }));

/**
 * One content item of a message event. A content type that Notion adds later has
 * `type: 'unknown'`, and `unknown_type` holds the value from Notion.
 *
 * @category Agents
 */
export const sessionEventContentSchema = z.union([
  z.discriminatedUnion('type', [textContentSchema, fileContentSchema]),
  unknownContentSchema,
]);
/**
 * One content item of a message event: text, a file, or an unknown type.
 *
 * @category Agents
 */
export type SessionEventContent = z.infer<typeof sessionEventContentSchema>;

const eventCreatorSchema = z.looseObject({
  id: z.string().trim(),
  type: z.string().trim(),
});

const userMessageEventSchema = z.looseObject({
  ...baseEventShape,
  type: z.literal('user.message'),
  content: z.array(sessionEventContentSchema),
  created_by: eventCreatorSchema.nullish(),
  // eslint-disable-next-line zod/prefer-string-schema-with-trim -- metadata values must round-trip unchanged
  metadata: z.record(z.string(), z.string()).nullish(),
});

const agentMessageEventSchema = z.looseObject({
  ...baseEventShape,
  type: z.literal('agent.message'),
  content: z.array(sessionEventContentSchema),
  created_by: eventCreatorSchema.nullish(),
  metadata: z.looseObject({ model: z.string().trim() }).nullish(),
});

const agentThinkingEventSchema = z.looseObject({
  ...baseEventShape,
  type: z.literal('agent.thinking'),
  content: z.array(sessionEventContentSchema),
});

const agentToolUseEventSchema = z.looseObject({
  ...baseEventShape,
  type: z.literal('agent.tool_use'),
  tool_name: z.string().trim(),
});

const agentToolResultEventSchema = z.looseObject({
  ...baseEventShape,
  type: z.literal('agent.tool_result'),
  tool_use_id: z.string().trim(),
  tool_name: z.string().trim(),
  is_error: z.boolean(),
});

const sessionStatusEventSchema = z.looseObject({
  ...baseEventShape,
  type: z.literal('session.status'),
  /** Any session status. Notion can add new values. */
  status: sessionStatusSchema,
  required_actions: z.array(requiredActionSchema).optional(),
  error: sessionErrorSchema.optional(),
});

const knownSessionEventSchema = z.discriminatedUnion('type', [
  userMessageEventSchema,
  agentMessageEventSchema,
  agentThinkingEventSchema,
  agentToolUseEventSchema,
  agentToolResultEventSchema,
  sessionStatusEventSchema,
]);

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set(SESSION_EVENT_TYPES);

/**
 * An event type that this SDK does not know yet. A known type never matches this schema.
 * The output sets `type` to `'unknown'` and keeps the original value in `unknown_type`, so a
 * check such as `event.type === 'agent.message'` narrows the union.
 */
const unknownSessionEventSchema = z
  .looseObject({
    ...baseEventShape,
    type: z
      .string()
      .trim()
      .refine((type) => !KNOWN_EVENT_TYPES.has(type), {
        error: 'Known session event types must match their own schema',
      }),
  })
  .transform(({ type, ...rest }) => ({ ...rest, type: 'unknown' as const, unknown_type: type }));

/**
 * Session event. An event type that Notion adds later parses with the base fields only. Its
 * `type` is `'unknown'` and `unknown_type` holds the value from Notion.
 *
 * @category Agents
 */
export const sessionEventSchema = z.union([knownSessionEventSchema, unknownSessionEventSchema]);
/**
 * One event in the history of a session. Check `type` to narrow it.
 *
 * @category Agents
 */
export type SessionEvent = z.infer<typeof sessionEventSchema>;
