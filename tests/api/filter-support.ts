import type { APIRequestContext, APIResponse } from '@playwright/test';
import { read, type Page } from './rest-support';

/** One condition of a filter, or a group of conditions, as in `where` of the search parameters. */
export interface Condition {
  type: string;
  attribute?: string;
  value?: unknown;
  date?: true;
  dateTime?: true;
  timeZone?: string;
}

export interface SearchParams {
  where?: Condition[];
  textFilter?: string;
  primaryFilter?: string;
  boolFilterList?: string[];
}

/** The path of a list, with all search parameters as one JSON parameter. */
export function searchPath(entityType: string, params: Record<string, unknown>): string {
  return `${entityType}?searchParams=${encodeURIComponent(JSON.stringify(params))}`;
}

export function search(client: APIRequestContext, entityType: string, params: SearchParams): Promise<APIResponse> {
  return client.get(searchPath(entityType, { ...params }));
}

/**
 * The keys of the records that match, sorted. Only the records in `among` can be found, so records
 * of other tests cannot change the result. Every check should have keys that are left out.
 */
export async function matching<Key extends string>(
  client: APIRequestContext,
  entityType: string,
  among: Record<Key, { id: string }>,
  params: SearchParams,
): Promise<Key[]> {
  const entries = Object.entries(among) as [Key, { id: string }][];
  const where = [{ type: 'in', attribute: 'id', value: entries.map(([, { id }]) => id) }, ...(params.where ?? [])];
  const path = searchPath(entityType, { ...params, where, select: ['id'], maxSize: 200 });
  const found = new Set((await read<Page>(client, path)).list.map(({ id }) => id));
  return entries.filter(([, { id }]) => found.has(id)).map(([key]) => key).sort();
}

/** Creates one record for each key, all at the same time. */
export async function createSet<Key extends string>(
  createRecord: (entityType: string, data?: Record<string, unknown>) => Promise<{ id: string; name: string }>,
  entityType: string,
  data: Record<Key, Record<string, unknown>>,
): Promise<Record<Key, { id: string; name: string }>> {
  const entries = Object.entries(data) as [Key, Record<string, unknown>][];
  const created = await Promise.all(
    entries.map(async ([key, values]) => [key, await createRecord(entityType, values)] as const),
  );
  return Object.fromEntries(created) as Record<Key, { id: string; name: string }>;
}
