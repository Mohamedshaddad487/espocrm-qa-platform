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
 * A portal User can only use the API of their own portal, so pass its ID for them.
 */
export function openApi(
  headers: Record<string, string> = {},
  portalId?: string,
): Promise<APIRequestContext> {
  const root = portalId ? `portal-access/${portalId}/` : '';
  return request.newContext({ baseURL: `${env.baseURL}/api/v1/${root}`, extraHTTPHeaders: headers });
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

/** Opens a client for the administrator. */
export function openAdminApi(): Promise<APIRequestContext> {
  return openApi(passwordAuth(env.adminUserName, env.adminPassword));
}

/** Logs in through the API and returns a token that is independent of any browser session. */
export async function requestToken(userName: string, password: string, portalId?: string): Promise<string> {
  const api = await openApi(passwordAuth(userName, password), portalId);
  try {
    const { token } = await readJson<{ token?: string }>(await api.get('App/user'));
    if (!token) throw new Error(`EspoCRM returned no token for ${userName}.`);
    return token;
  } finally {
    await api.dispose();
  }
}

/** Tries to log in through the API with a password, and returns the status: 200, or 401 for a refusal. */
export async function logInStatus(userName: string, password: string, portalId?: string): Promise<number> {
  const api = await openApi(passwordAuth(userName, password), portalId);
  try {
    return (await api.get('App/user')).status();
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

/** Reads the body of a response, and throws with EspoCRM's reason if the request was refused. */
export async function readJson<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) throw new Error(await describeResponse(response));
  return (await response.json()) as T;
}

/** One line for failure messages. EspoCRM often gives the reason only in a header. */
export async function describeResponse(response: APIResponse): Promise<string> {
  const reason = response.headers()['x-status-reason'] ?? 'no reason header';
  const body = (await response.text()).slice(0, 500) || 'empty body';
  return `${response.url()} answered ${response.status()} (${reason}): ${body}`;
}

/** The part of a 400 answer that names the refused field and the broken rule. */
export function validationFailure(field: string, type: string) {
  return { messageTranslation: { label: 'validationFailure', data: { field, type } } };
}
