import * as z from 'zod';

/**
 * Notion parent object schemas.
 *
 * Parent objects identify the container of a page or block within Notion.
 * A parent can be a database, data source, page, workspace, or block.
 *
 * Notion API reference:
 * https://developers.notion.com/reference/parent-object
 */

/** Database parent.
 *
 * @category Shared Types
 */
export const databaseParentSchema = z.object({
  type: z.literal('database_id'),
  database_id: z.uuid(),
});

/** Data source parent. */
const dataSourceParentSchema = z.object({
  type: z.literal('data_source_id'),
  data_source_id: z.uuid(),
  database_id: z.uuid(),
});

/** Page parent. */
const pageParentSchema = z.object({
  type: z.literal('page_id'),
  page_id: z.uuid(),
});

/** Workspace parent. */
const workspaceParentSchema = z.object({
  type: z.literal('workspace'),
  workspace: z.literal(true),
});

/** Block parent. */
const blockParentSchema = z.object({
  type: z.literal('block_id'),
  block_id: z.uuid(),
});

/** Agent parent. */
const agentParentSchema = z.object({
  type: z.literal('agent_id'),
  agent_id: z.uuid(),
});

/**
 * The parent of an object. `type` names the kind of parent: a database, a data source, a page,
 * the workspace, a block, or an agent.
 *
 * @category Shared Types
 */
export const parentSchema = z.discriminatedUnion('type', [
  databaseParentSchema,
  dataSourceParentSchema,
  pageParentSchema,
  workspaceParentSchema,
  blockParentSchema,
  agentParentSchema,
]);

/**
 * The parent of an object. Check `type` to narrow it.
 *
 * @category Shared Types
 */
export type NotionParent = z.infer<typeof parentSchema>;
/**
 * A parent that is a database.
 *
 * @category Shared Types
 */
export type DatabaseParent = z.infer<typeof databaseParentSchema>;
/**
 * A parent that is a data source. It also holds the ID of the database.
 *
 * @category Shared Types
 */
export type DataSourceParent = z.infer<typeof dataSourceParentSchema>;
/**
 * A parent that is a page.
 *
 * @category Shared Types
 */
export type PageParent = z.infer<typeof pageParentSchema>;
/**
 * A parent that is the workspace. The object is at the top level.
 *
 * @category Shared Types
 */
export type WorkspaceParent = z.infer<typeof workspaceParentSchema>;
/**
 * A parent that is a block.
 *
 * @category Shared Types
 */
export type BlockParent = z.infer<typeof blockParentSchema>;
/**
 * A parent that is an agent.
 *
 * @category Shared Types
 */
export type AgentParent = z.infer<typeof agentParentSchema>;
