# Architecture

`@visus-io/notion-sdk-ts` wraps the full Notion REST API. It uses Zod v4 for runtime validation.
It provides object-oriented model classes and helper factories. The SDK has one runtime
dependency: `zod`. It uses the built-in `fetch` function in Node 22 and later. The SDK uses Notion
API version `2026-12-01`. You cannot change this version.

```
Notion (facade) --> *API classes (endpoint logic + Zod parsing) --> NotionClient (HTTP + retry)
                                     |
                              Zod schemas (validation)
                                     |
                              Model classes (OOP wrappers)
```

`Notion` is the public entry point. It creates one `NotionClient` for HTTP transport. It creates
one API class for each Notion resource. Each API class is a `readonly` property, such as `pages`,
`blocks`, `dataSources`, or `sessions`. Read `src/notion.ts` for the full list.

## Project Structure

```
src/
  index.ts              -- Barrel re-export of everything
  notion.ts             -- Notion facade class
  client.ts             -- HTTP client with retry logic and server-sent event streaming
  sse.ts                -- Server-sent events parser (parseSseStream)
  sleep.ts              -- Internal abort-aware sleep helper
  errors.ts             -- 4 error classes (API, Network, Timeout, Validation)
  validation.ts         -- LIMITS constants and validation functions
  api/                  -- API endpoint modules (one per Notion resource)
  schemas/              -- Zod schemas and inferred types
  models/               -- OOP model classes wrapping parsed data
  helpers/              -- Factory functions and builders, one file per domain
```

Test files stay in the same directory as their source files. Each test file has the suffix
`.test.ts`. Example: `block.model.test.ts` stays next to `block.model.ts`.

## Patterns for Each Layer

### Schemas (`src/schemas/`)

- Define sub-schemas as private `const` variables. Combine them into one exported schema.
- Always export the inferred type together with the schema:
  `export const fooSchema = z.object({...}); export type Foo = z.infer<typeof fooSchema>;`
- Use `z.discriminatedUnion('type', [...])` for polymorphic objects. Examples: parent, rich text,
  file, mentions, and page properties.
- Use `z.enum([...] as const)` for closed string sets. Examples: colors, code languages, and block
  types.
- Use `openEnumSchema(VALUES)` from `shared.schema.ts` for a response value that Notion can
  extend, such as a session status. Its type is `OpenEnum<T>`: the documented values for
  autocomplete, plus any other string. A new value from Notion does not fail the parse.
- Use `z.iso.datetime()` for date-time values. Use `z.uuid()` for UUIDs. Use `z.url()` for URLs.
- Use generic schema factories for patterns that repeat. Example: `paginatedListSchema(resultSchema)`.

### API Modules (`src/api/`)

- An API class that wraps responses in a model extends `BaseAPI<TResponse, TModel>` in
  `base.api.ts`. An API class that returns plain parsed objects does not extend it.
- `BaseAPI` holds `protected readonly client: NotionClient`. It provides these protected methods:
  `retrieveResource`, `createResource`, `updateResource`, `deleteResource`, `listResources`, and
  `parsePaginatedList`.
- Each constructor calls `super(client)`.
- Each method is `async`. Each method takes a typed options interface. Each method returns a
  model instance.
- The request flow has 5 steps:
  1. Validate the inputs.
  2. Build the request body.
  3. Call `this.client.request<T>()`.
  4. Parse the response with Zod.
  5. Wrap the result in a model.
- Client-side validation runs before the request. It uses `validateArrayLength()` and
  `validateStringLength()`.
- Paginated responses use `paginatedListSchema(itemSchema)`. This schema maps each result through
  a model constructor.
- Convenience methods wrap common patterns. Example: `trash(id)` calls
  `update(id, { in_trash: true })`.
- Sub-resources use object literals with arrow functions. Example:
  `readonly children = { list: async (...) => {...} }`.
- Add JSDoc comments with `@param`, `@returns`, and `@see` tags. The `@see` tag links to the
  Notion API documentation.

### Models (`src/models/`)

- Extend the abstract class `BaseModel<T>`. Its constructor takes `data` and a `schema`. It
  validates the data with `schema.parse(data)`. An API module that already parsed the data can
  pass the `TRUSTED` token to skip the second parse.
- The `toJSON(): T` method makes a deep clone with `structuredClone(this.data)`.
- Define 2 abstract getters: `object` and `id`.
- Expose data as getter properties. Convert snake_case API fields to camelCase.
- Getters convert date-time strings to `Date` objects.
- Use boolean methods for type checks. Examples: `isTextBlock()`, `isPerson()`, and
  `isInDatabase()`.
- Use text extraction methods. Examples: `getPlainText()` and `getTitle()`.

### Helpers (`src/helpers/`)

- Export helpers as namespace objects, such as `block`, `richText`, `filter`, `sort`, and `prop`.
  Read `src/helpers/index.ts` for the full list.
- `richText` uses `Object.assign(createFn, { mentionPage, mentionDatabase, ... })`. This makes
  `richText` callable and gives it static methods.
- `RichTextBuilder` provides a chainable API. The `.build()` method produces a `NotionRichText`.
- All text-accepting helpers accept the `RichTextInput` union:
  `string | RichTextBuilder | NotionRichText`. Each helper resolves this input with
  `resolveRichText()`.
- Helpers validate inputs immediately. They use `validateStringLength()` and
  `validateArrayLength()`. They throw `NotionValidationError` before any API call.
- Filter helpers return builders with chainable methods. Each builder produces a
  `FilterCondition`. Compound filters use `filter.and()` and `filter.or()`.
- Sort helpers return builders. Each builder has 2 terminal methods: `.ascending()` and
  `.descending()`.
- Pagination helpers automate cursor-based pagination for Notion list endpoints. Notion limits
  each query to 10,000 results. `iterateAllDataSourceRows` and `collectAllDataSourceRows` work
  around this limit. They split the query into `created_time` windows.

## Errors and Retries (`src/errors.ts`, `src/client.ts`)

The SDK has 4 error classes. Each class extends `Error` and sets `this.name`:

- `NotionAPIError`: an HTTP error response.
- `NotionNetworkError`: a connectivity failure.
- `NotionRequestTimeoutError`: the request exceeded the timeout.
- `NotionValidationError`: a client-side check failed. The SDK throws it before it sends the
  request.

The client retries each error that `NotionAPIError.isRetryable()` reports. The configuration
guide (`docs/src/content/docs/guides/configuration.md`) describes the exact retry policy.

### Write Safety

A `5xx` response can arrive after Notion applied a write. When you add a write method, decide
if a repeat is safe:

- If a repeat after a `504` is not safe, set `RequestOptions.retryOnGatewayTimeout` to `false`.
- If the write must not run twice, set `RequestOptions.retryOnServerError` to `false`. The client
  still retries a `429` and a `529`, because Notion did not process the request.
- A replay, or a request that targets one specific item, can keep the retry.

## Authentication (`src/client.ts`, `src/api/oauth.api.ts`)

Each request sends the integration token as a Bearer token. `RequestOptions.authorization`
replaces this header for one request. A string replaces the token, and `null` removes the header.
Only `OAuthAPI` uses this option. It sends HTTP Basic credentials, or no header for a token
exchange. `OAuthAPI` returns plain parsed objects and does not extend `BaseAPI`.

## Streaming (`src/client.ts`, `src/sse.ts`)

`NotionClient.stream()` sends a request and yields each server-sent event. It retries only
before the response starts. `parseSseStream()` in `sse.ts` turns decoded text chunks into frames.
`NotionClient.requestMultipart()` sends a `multipart/form-data` body. Read the JSDoc of
`sessions.stream()` for the resume behavior.

## Size Limits (`src/validation.ts`)

The `LIMITS` constant in `validation.ts` defines the Notion size limits. The SDK enforces these
limits before it sends a request, except the payload limits. It exports the payload limits for
reference only. Limit categories:

- Rich text
- URLs
- Email and phone
- Multi-select, relation, and people arrays
- Comment attachments
- Payload blocks and bytes (not enforced)
- Agent session messages, metadata, and query options
- Meeting note titles
- File upload parts
- Skill archive bytes

Read `validation.ts` for the exact values. Do not rely on this document for exact values.
