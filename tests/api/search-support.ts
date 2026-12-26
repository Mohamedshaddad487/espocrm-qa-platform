import type { APIRequestContext } from '@playwright/test';
import { read, type Page } from './rest-support';

/** A record in the answer of the global search. */
export interface Found {
  id: string;
  name: string;
  _scope: string;
  status?: string;
  stage?: string;
}

/**
 * The IDs of the records that the text search of a list finds, sorted. Only the records in `among`
 * count, so records that other tests create at the same time cannot change the result.
 */
export async function textSearch(
  client: APIRequestContext,
  entityType: string,
  text: string,
  among: string[],
): Promise<string[]> {
  const query = new URLSearchParams({ q: text, select: 'id', 'where[0][type]': 'in', 'where[0][attribute]': 'id' });
  for (const id of among) query.append('where[0][value][]', id);
  const { list } = await read<Page>(client, `${entityType}?${query}`);
  return list.map(({ id }) => id).sort();
}

/** What the global search finds. Search for a text that only the test's own records hold. */
export async function globalSearch(client: APIRequestContext, text: string): Promise<Found[]> {
  const { list } = await read<{ list: Found[] }>(client, `GlobalSearch?${new URLSearchParams({ q: text })}`);
  return list;
}

export async function globalIds(client: APIRequestContext, text: string): Promise<string[]> {
  return (await globalSearch(client, text)).map(({ id }) => id).sort();
}

export const idsOf = (...records: { id: string }[]) => records.map(({ id }) => id).sort();
