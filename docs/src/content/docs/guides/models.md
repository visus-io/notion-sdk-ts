---
title: Models
description: Page, Block, Database, DataSource, User, Comment, FileUpload, Agent, Session, and other model classes.
sidebar:
  order: 2
---

All API methods return model instances with typed properties and helper methods. Every model validates raw API data through its Zod schema on construction.

## Table of Contents

- [Page](#page)
- [Block](#block)
- [Database](#database)
- [DataSource](#datasource)
- [User](#user)
- [Comment](#comment)
- [FileUpload](#fileupload)
- [AsyncTask](#asynctask)
- [CustomEmoji](#customemoji)
- [View](#view)
- [Agent](#agent)
- [Session](#session)
- [RichText Utility](#richtext-utility)

---

## Page

The `Page` model represents a Notion page.

### Properties

```typescript
const page = await notion.pages.retrieve('page-id');

page.id; // UUID
page.url; // Notion URL
page.publicUrl; // Public URL (if shared)
page.createdTime; // Date
page.lastEditedTime; // Date
page.inTrash; // boolean
page.isArchived; // boolean
page.isLocked; // boolean
page.properties; // Record of property values
```

> **Note:** There is no `page.parent` getter. Use the parent methods below, or read
> `page.toJSON().parent`.

> **Note:** There is no `page.archived` getter. Use `page.inTrash` to check trash status instead.
> `isArchived` is a separate, independent flag. It is distinct from trash status.

### Methods

```typescript
// Get page title as plain text
page.getTitle(); // "My Page Title"

// Get specific property value
page.getProperty('Name');
page.getProperty('Status');

// Check parent type
page.isInDatabase(); // true if parent is a database or a data source
page.isInDataSource(); // true if parent is a data source
page.isSubpage(); // true if parent is a page
page.getParentDataSourceId(); // data source ID, or null
page.getParentDatabaseId(); // database ID, or null

// Get raw validated data
page.toJSON();
```

### Markdown Content

`pages.create()` accepts a `markdown` string as an alternative to `properties`/`children`.
`pages.getMarkdown()` and `pages.updateMarkdown()` read and write a page's content as markdown
directly, instead of a block tree. `updateMarkdown()` returns an `AsyncTask` handle instead of the
finished content when `allow_async: true` triggers asynchronous processing; poll it with
`notion.asyncTasks.poll()`. A partial `update_content` edit returns a `warnings` array. It lists
each edit that did not match. The SDK uses Notion-flavored Markdown (`markdown_version: 'v2'`). To
insert content next to a heading or another block, use `insert_content` with an `after_content` or
`before_content` position. See
[Working with Markdown Content](/guides/common-use-cases/#working-with-markdown-content) for a
full example.

### Example Usage

```typescript
const page = await notion.pages.retrieve('page-id');

console.log(`Title: ${page.getTitle()}`);
console.log(`URL: ${page.url}`);
console.log(`Created: ${page.createdTime}`);
console.log(`In trash: ${page.inTrash}`);

if (page.isInDatabase()) {
  console.log('This page is in a database');
}

// Access properties
if (page.properties.Status?.type === 'status') {
  console.log(`Status: ${page.properties.Status.status?.name}`);
}
```

---

## Block

The `Block` model represents any Notion block. The schema has 36 block types. See
[Helpers](/guides/helpers/#block-builder) for the block types that have a dedicated factory
function.

### Properties

```typescript
const block = await notion.blocks.retrieve('block-id');

block.id; // UUID
block.type; // 'paragraph' | 'heading_1' | 'heading_2' | ...
block.hasChildren; // boolean
block.createdTime; // Date
block.lastEditedTime; // Date
block.inTrash; // boolean
```

### Methods

```typescript
// Type guards
block.isTextBlock(); // paragraph, heading, list item, and more
block.isHeading(); // heading_1, heading_2, heading_3, heading_4
block.canHaveChildren(); // toggle, column, synced_block, tab, table, and more

// Extract text content
block.getPlainText(); // Extract all text from the block

// Get raw validated data
block.toJSON();
```

### Example Usage

```typescript
const blocks = await notion.blocks.children.list('page-id');

for (const block of blocks.results) {
  console.log(`Type: ${block.type}`);

  if (block.isTextBlock()) {
    console.log(`Text: ${block.getPlainText()}`);
  }

  if (block.isHeading()) {
    console.log('This is a heading block');
  }

  if (block.hasChildren) {
    console.log('This block has children');
  }
}
```

### Accessing Block Content

The `Block` model exposes only the fields common to every block type. To read a
block-type-specific field, such as `paragraph` or `code`, call `block.toJSON()`
first. This returns the raw, schema-validated block object.

```typescript
const block = await notion.blocks.retrieve('block-id');
const data = block.toJSON();

// Paragraph block
if (data.type === 'paragraph') {
  console.log(data.paragraph?.rich_text);
  console.log(data.paragraph?.color);
}

// Heading block
if (data.type === 'heading_1') {
  console.log(data.heading_1?.rich_text);
  console.log(data.heading_1?.is_toggleable);
}

// Code block
if (data.type === 'code') {
  console.log(data.code?.rich_text);
  console.log(data.code?.language);
  console.log(data.code?.caption);
}

// Image block
if (data.type === 'image' && data.image) {
  if (data.image.type === 'external') {
    console.log(data.image.external?.url);
  } else if (data.image.type === 'file') {
    console.log(data.image.file?.url);
  }
}
```

---

## Database

The `Database` model represents a Notion database.

### Properties

```typescript
const db = await notion.databases.retrieve('database-id');

db.id; // UUID
db.title; // NotionRichText
db.description; // NotionRichText
db.dataSources; // DataSourceRef[]
db.url; // Notion URL
db.publicUrl; // Public URL (if shared)
db.isInline; // boolean
db.parent; // Parent reference
db.icon; // Icon object (if set)
db.cover; // Cover object (if set)
db.createdTime; // Date
db.lastEditedTime; // Date
db.inTrash; // boolean
db.isLocked; // boolean
db.showDataSourceTitle; // boolean | undefined
```

> **Note:** There is no `db.archived` getter. Use `db.inTrash` to check trash status instead.

### Methods

```typescript
// Get title and description as plain text
db.getTitle(); // "My Database"
db.getDescription(); // "Database description"

// Check database type
db.isFullPage(); // true if not inline

// Check parent type
db.hasPageParent();
db.hasWorkspaceParent();

// Get raw validated data
db.toJSON();
```

### Example Usage

```typescript
const db = await notion.databases.retrieve('database-id');

console.log(`Title: ${db.getTitle()}`);
console.log(`URL: ${db.url}`);
console.log(`Is inline: ${db.isInline}`);
console.log(`Data sources: ${db.dataSources.length}`);

// Access first data source
const dataSourceId = db.dataSources[0].id;
const dataSourceName = db.dataSources[0].name;

console.log(`Primary data source: ${dataSourceName} (${dataSourceId})`);
```

---

## DataSource

The `DataSource` model represents a database data source. This model was added in API version
2025-09-03.

### Properties

```typescript
const ds = await notion.dataSources.retrieve('data-source-id');

ds.id; // UUID
ds.title; // NotionRichText
ds.description; // NotionRichText
ds.properties; // Property configurations
ds.parent; // Parent database reference
ds.createdTime; // Date
ds.lastEditedTime; // Date
ds.inTrash; // boolean
ds.syncMetadata; // SyncMetadata | undefined (synced data sources only)
```

A `syncMetadata.health` value of `null` means that Notion could not get the health. It does not
mean that the sync is unhealthy.

> **Note:** There is no `ds.archived` getter. Use `ds.inTrash` to check trash status instead.

### Methods

```typescript
// Get title and description as plain text
ds.getTitle(); // Plain-text version of ds.title
ds.getDescription(); // Description or empty string

// Get parent database ID
ds.getParentDatabaseId(); // Database ID

// Property methods
ds.getProperty('Name'); // Get specific property config
ds.getPropertyNames(); // Get all property names
ds.hasProperty('Status'); // Check if property exists

// Get raw validated data
ds.toJSON();
```

### Example Usage

```typescript
const db = await notion.databases.retrieve('database-id');
const dataSourceId = db.dataSources[0].id;

const ds = await notion.dataSources.retrieve(dataSourceId);

console.log(`Name: ${ds.getTitle()}`);
console.log(`Properties: ${ds.getPropertyNames().join(', ')}`);

// Check for specific property
if (ds.hasProperty('Status')) {
  const statusProp = ds.getProperty('Status');
  console.log('Status property exists:', statusProp);
}

// Update data source properties
await notion.dataSources.update(dataSourceId, {
  properties: {
    'New Field': { number: {} },
  },
});
```

---

## User

The `User` model represents a Notion user. A user is either a person or a bot.

### Properties

```typescript
const user = await notion.users.retrieve('user-id');

user.id; // UUID
user.type; // 'person' | 'bot' | undefined
user.name; // string | undefined
user.avatarUrl; // string | null | undefined
user.agentId; // string | undefined (Custom Agents only)
```

### Methods

```typescript
// Type guards
user.isPerson(); // true if type === 'person'
user.isBot(); // true if type === 'bot'
user.isCustomAgent(); // true if the bot user is a Custom Agent

// Person-specific
user.getEmail(); // Email (person users only)

// Bot-specific
user.getBotInfo(); // Bot workspace info

// Get raw validated data
user.toJSON();
```

### Example Usage

```typescript
const user = await notion.users.retrieve('user-id');

console.log(`Name: ${user.name}`);
console.log(`Avatar: ${user.avatarUrl}`);

if (user.isPerson()) {
  console.log(`Email: ${user.getEmail()}`);
} else if (user.isBot()) {
  const botInfo = user.getBotInfo();
  console.log(`Bot workspace: ${botInfo?.workspace_name}`);
}

// List all users
const users = await notion.users.list();
for (const u of users.results) {
  console.log(`${u.name} (${u.type})`);
}
```

---

## Comment

The `Comment` model represents a comment on a page or block.

### Properties

```typescript
const comments = await notion.comments.list('page-id');
const comment = comments.results[0];

comment.id; // UUID
comment.discussionId; // UUID
comment.richText; // NotionRichText
comment.createdTime; // Date
comment.createdBy; // User reference
comment.parent; // Parent reference
comment.attachments; // File attachments
comment.displayName; // Custom display name (if set)
comment.propertyId; // Page property ID (comments on a page property only)
```

### Methods

```typescript
// Get comment text
comment.getPlainText(); // Plain text content

// Get display name (custom or from user)
comment.getDisplayName(); // Resolved display name

// Check for attachments and custom name
comment.hasAttachments();
comment.hasCustomDisplayName();

// Check parent type
comment.hasPageParent();
comment.hasBlockParent();

// Get raw validated data
comment.toJSON();
```

### Example Usage

```typescript
const comments = await notion.comments.list('page-id');

for (const comment of comments.results) {
  console.log(`${comment.getDisplayName()}: ${comment.getPlainText()}`);
  console.log(`Created: ${comment.createdTime}`);

  if (comment.hasAttachments()) {
    console.log(`Attachments: ${comment.attachments?.length}`);
  }
}

// Create a comment
await notion.comments.create({
  parent: { page_id: 'page-id' },
  rich_text: [{ type: 'text', text: { content: 'Great work!' } }],
});
```

---

## FileUpload

The `FileUpload` model represents an uploaded file.

### Properties

```typescript
const upload = await notion.fileUploads.retrieve('upload-id');

upload.id; // UUID
upload.status; // 'pending' | 'uploaded' | 'expired' | 'failed'
upload.filename; // string | null
upload.contentType; // string | null: MIME type
upload.contentLength; // number | null: bytes
upload.uploadUrl; // string | undefined: set only for a pending upload
upload.completeUrl; // string | undefined: set only for a pending multi-part upload
upload.fileImportResult; // FileImportResult | undefined: set only for an import from an external URL
```

### Methods

```typescript
// Status checks
upload.isPending(); // status === 'pending'
upload.isUploaded(); // status === 'uploaded'
upload.isExpired(); // status === 'expired'
upload.isFailed(); // status === 'failed'

// Get raw validated data
upload.toJSON();
```

### Example Usage

```typescript
import { readFileSync } from 'fs';

// One-step upload
const upload = await notion.fileUploads.uploadFile(
  'document.pdf',
  readFileSync('./document.pdf'),
  'application/pdf',
);

console.log(`Upload status: ${upload.status}`);
console.log(`File ID: ${upload.id}`);

if (upload.isUploaded()) {
  // Use the file in a page
  await notion.blocks.children.append('page-id', {
    children: [
      {
        type: 'pdf',
        pdf: { type: 'file_upload', file_upload: { id: upload.id } },
      },
    ],
  });
}

// Check upload status later
const status = await notion.fileUploads.retrieve(upload.id);
console.log(`Current status: ${status.status}`);
```

---

## AsyncTask

The `AsyncTask` model represents a long-running operation, for example an async markdown write.
You must poll this operation until it reaches a terminal status.

### Properties

```typescript
const task = await notion.asyncTasks.retrieve('task-id');

task.id; // string
task.status; // 'queued' | 'running' | 'retrying' | 'succeeded' | 'failed'
task.statusUrl; // URL that can be polled for status
task.createdTime; // Date
task.operation; // { surface: 'rest' | 'mcp', name: string }
task.pollAfterSeconds; // number | undefined: minimum seconds to wait before polling again
task.result; // unknown: present only when status === 'succeeded'
task.error; // present only when status === 'failed'
```

### Methods

```typescript
task.isSucceeded(); // status === 'succeeded'
task.isFailed(); // status === 'failed'
task.isTerminal(); // isSucceeded() || isFailed()
```

### Example Usage

```typescript
const task = await notion.asyncTasks.poll('task-id', { timeoutMs: 60_000 });

if (task.isSucceeded()) {
  console.log(task.result);
} else if (task.isFailed()) {
  console.error(task.error);
}
```

---

## CustomEmoji

The `CustomEmoji` model represents a custom emoji available in the workspace.

### Properties

```typescript
const emojis = await notion.customEmojis.list();
const emoji = emojis.results[0];

emoji.id; // string
emoji.name; // string
emoji.url; // string: the emoji's image URL
```

### Example Usage

```typescript
const emojis = await notion.customEmojis.list({ name: 'party-parrot' });

for (const emoji of emojis.results) {
  console.log(`${emoji.name}: ${emoji.url}`);
}
```

Reference a custom emoji as an icon with the [`icon.customEmoji(id)`](/guides/helpers/#icon-helpers) helper.

---

## View

The `View` model represents how a database or data source displays its rows. Examples: table,
board, and calendar.

### Properties

```typescript
const view = await notion.views.retrieve('view-id');

view.id; // string
view.parent; // Parent reference
view.dataSourceId; // string | null: null for dashboard views
view.name; // string
view.type; // 'table' | 'board' | 'list' | 'calendar' | 'timeline' | 'gallery' | 'form' | 'chart' | 'map' | 'dashboard'
view.filter; // Record<string, unknown> | null | undefined
view.sorts; // Record<string, unknown>[] | null | undefined
view.quickFilters; // Record<string, unknown> | null | undefined
view.configuration; // Per-layout configuration, if any
view.createdTime; // Date
view.lastEditedTime; // Date
view.createdBy; // User reference
view.lastEditedBy; // User reference
view.url; // Notion URL
view.dashboardViewId; // string | undefined: set if this view is a dashboard widget
```

### Methods

```typescript
view.isWidgetView(); // true if this view is a widget embedded in a dashboard
```

### Example Usage

```typescript
const views = await notion.views.list({ data_source_id: 'data-source-id' });

for (const view of views.results) {
  console.log(`${view.name} (${view.type})`);
}

const query = await notion.views.queries.create('view-id', {
  filter: { property: 'Status', status: { equals: 'Done' } },
});

for (const page of query.results) {
  console.log(page.getTitle());
}
```

---

## Agent

The `Agent` model represents a Custom Agent or the personal agent (Notion AI). See
[Agents, Sessions, and Skills](/guides/agents/).

### Properties

```typescript
const agent = await notion.agents.retrieve('agent-id', { verbose: true });

agent.id; // string: a UUID, or 'notion_ai' for the personal agent
agent.name; // string
agent.agentType; // string: 'custom_agent', 'autofill_custom_agent', 'notion_ai', or 'external'
agent.status; // 'active' | 'disabled' | 'deleted', or a status that Notion adds later
agent.pauseReason; // string | null | undefined: why Notion paused the agent
agent.description; // string | null | undefined
agent.model; // { mode: 'auto' } | { mode: 'pinned', id } | undefined
agent.instructions; // string | null | undefined: set only with verbose: true
agent.creditLimit; // number | 'hidden' | null | undefined: null means no limit
agent.isFavorited; // boolean | null | undefined: null for a connection token
agent.createdTime; // Date | null: null for the personal agent
agent.lastEditedTime; // Date | null
agent.lastRunAt; // Date | 'hidden' | null
```

Notion returns `'hidden'` for some fields when the token has no edit access to the agent.

### Methods

```typescript
agent.isPersonalAgent(); // true for Notion AI
agent.isActive(); // true if status is 'active'
agent.isDeleted(); // true if the agent is soft-deleted
```

---

## Session

The `Session` model represents a chat with an agent. `sessions.send()`, `sessions.retrieve()`,
`sessions.query()`, `sessions.cancel()`, and `sessions.poll()` return it.

### Properties

```typescript
const session = await notion.sessions.retrieve('session-id');

session.id; // string
session.agentId; // string
session.title; // string
session.status; // 'queued' | 'in_progress' | 'requires_action' | 'completed' | 'failed' | 'canceled' | 'terminated', or a status that Notion adds later
session.requiredActions; // RequiredAction[]: empty when there are none
session.error; // { code, message, retryable } | undefined
session.creditsUsed; // number | null | undefined: not in the send and cancel responses
session.createdAt; // Date
session.updatedAt; // Date
```

### Methods

```typescript
session.isRunning(); // true for 'queued' and 'in_progress'
session.requiresAction(); // true for 'requires_action'
session.isTurnOver(); // true for 'completed', 'failed', 'canceled', and 'terminated'
```

Session events and stream envelopes are not models. They are plain objects with the
`SessionEvent` and `SessionStreamEnvelope` types.

---

## RichText Utility

The `RichText` utility class parses and converts Notion rich text to other formats.

### Constructor

```typescript
import { RichText } from '@visus-io/notion-sdk-ts';

const page = await notion.pages.retrieve('page-id');
const name = page.properties.Name;

const rt = new RichText(name?.type === 'title' ? name.title : []);
```

### Methods

```typescript
// Convert to different formats
rt.toPlainText(); // "Project Documentation"
rt.toMarkdown(); // "**Project** Documentation"
rt.toHTML(); // "<strong>Project</strong> Documentation"

// Link detection
rt.hasLinks(); // boolean
rt.getLinks(); // string[] of all URLs

// Get raw data
rt.toJSON(); // Raw NotionRichText
```

### Supported Conversions

| Format   | Bold       | Italic   | Strikethrough | Underline | Code         | Link          |
| -------- | ---------- | -------- | ------------- | --------- | ------------ | ------------- |
| Markdown | `**text**` | `*text*` | `~~text~~`    | --        | `` `text` `` | `[text](url)` |
| HTML     | `<strong>` | `<em>`   | `<s>`         | `<u>`     | `<code>`     | `<a href="">` |

### Example Usage

```typescript
import { RichText } from '@visus-io/notion-sdk-ts';

const page = await notion.pages.retrieve('page-id');

// Check the type of a property before you read its value
const name = page.properties.Name;
const rt = new RichText(name?.type === 'title' ? name.title : []);

console.log('Plain text:', rt.toPlainText());
console.log('Markdown:', rt.toMarkdown());
console.log('HTML:', rt.toHTML());

if (rt.hasLinks()) {
  console.log('Links:', rt.getLinks());
}

// Use with any rich text property
const description = page.properties.Description;
if (description?.type === 'rich_text') {
  console.log(new RichText(description.rich_text).toMarkdown());
}
```

### Working with Block Text

```typescript
import { RichText } from '@visus-io/notion-sdk-ts';

const blocks = await notion.blocks.children.list('page-id');

for (const block of blocks.results) {
  const data = block.toJSON();
  if (data.type === 'paragraph' && data.paragraph) {
    const rt = new RichText(data.paragraph.rich_text);
    console.log('Plain:', rt.toPlainText());
    console.log('HTML:', rt.toHTML());
  }
}
```

---

## Related Pages

- **[Helpers](/guides/helpers/)**: how to create data with helper functions.
- **[API Reference](/api/)**: API methods that return models.
- **[TypeScript Support](/guides/typescript-support/)**: type definitions for models.
- **[Common Use Cases](/guides/common-use-cases/)**: practical examples that use models.
