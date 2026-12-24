import { request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { env } from './env';

/** Any EspoCRM record. Fields other than these depend on the entity type. */
export interface EspoRecord {
  id: string;
  name: string;
  [field: string]: unknown;
}

/**
 * Opens a client for the EspoCRM REST API that sends the given headers with every request.
 * Paths are relative to the API root, for example `api.get('Lead')`.
 */
export function openApi(headers: Record<string, string> = {}): Promise<APIRequestContext> {
  return request.newContext({ baseURL: `${env.baseURL}/api/v1/`, extraHTTPHeaders: headers });
}

/** Headers for an API User. */
export function apiKeyAuth(apiKey: string): Record<string, string> {
  return { 'X-Api-Key': apiKey };
}

/** Headers for the administrator or a regular User, with their password. */
export function passwordAuth(userName: string, password: string): Record<string, string> {
  return { 'Espo-Authorization': Buffer.from(`${userName}:${password}`).toString('base64') };
}

/** Headers for the administrator or a regular User, with a token from `requestToken`. */
export function tokenAuth(userName: string, token: string): Record<string, string> {
  return { ...passwordAuth(userName, token), 'Espo-Authorization-By-Token': 'true' };
}

/** Logs in through the API and returns a token that is independent of any browser session. */
export async function requestToken(userName: string, password: string): Promise<string> {
  const api = await openApi(passwordAuth(userName, password));
  try {
    const { token } = await readJson<{ token?: string }>(await api.get('App/user'));
    if (!token) throw new Error(`EspoCRM returned no token for ${userName}.`);
    return token;
  } finally {
    await api.dispose();
  }
}

/** Creates a record for test preparation, and throws if EspoCRM refuses it. */
export async function createRecord(
  api: APIRequestContext,
  entityType: string,
  data: Record<string, unknown>,
): Promise<EspoRecord> {
  return readJson<EspoRecord>(await api.post(entityType, { data }));
}

async function readJson<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) throw new Error(await describeResponse(response));
  return (await response.json()) as T;
}

/** One line for failure messages. EspoCRM often gives the reason only in a header. */
export async function describeResponse(response: APIResponse): Promise<string> {
  const reason = response.headers()['x-status-reason'] ?? 'no reason header';
  const body = (await response.text()).slice(0, 500) || 'empty body';
  return `${response.url()} answered ${response.status()} (${reason}): ${body}`;
}
