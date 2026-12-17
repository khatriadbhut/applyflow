import { sqliteTable, text, primaryKey } from 'drizzle-orm/sqlite-core';
export const records = sqliteTable('records', {
  owner: text('owner').notNull(), id: text('id').notNull(), kind: text('kind').notNull(), data: text('data').notNull(), updated: text('updated').notNull(),
}, t => [primaryKey({ columns: [t.owner, t.kind, t.id] })]);
export const deliveries = sqliteTable('deliveries', {
  owner: text('owner').notNull(), jobId: text('job_id').notNull(), status: text('status').notNull(), providerId: text('provider_id'), updated: text('updated').notNull(),
}, t => [primaryKey({ columns: [t.owner, t.jobId] })]);
