import type { APIRequestContext, APIResponse } from '@playwright/test';
import { apiKeyAuth, openApi, passwordAuth, tokenAuth } from '../../src/api';
import { env } from '../../src/env';
import { expect } from '../../src/fixtures';
import { ok, read, test, where } from './rest-support';

// The tables here are the table of docs/test-cases/api-records.md (API-04). `ID` in a path or
// a reason stands for the record that the test prepared, and `TAG` in a body for its unique name.

const unknownId = 'aaaaaaaaaaaaaaaaa';

interface ErrorCase {
  name: string;
  method: 'get' | 'post' | 'put' | 'delete' | 'patch';
  path: string;
  data?: object;
  /** A body that is sent as it is, so that it need not be an object. */
  raw?: string;
  contentType?: string;
  /** The `X-Status-Reason` header. Left out where EspoCRM sends none. */
  reason?: string;
  /** A part of a JSON body, or a text that an HTML body holds. Left out where the body is empty. */
  body?: Record<string, unknown> | string;
}

function send(client: APIRequestContext, request: ErrorCase, id: string, tag: string): Promise<APIResponse> {
  const fill = (text: string) => text.replaceAll('ID', id).replaceAll('TAG', tag);
  const body = request.raw === undefined ? request.data && fill(JSON.stringify(request.data)) : fill(request.raw);
  return client[request.method](fill(request.path), {
    data: body === undefined ? undefined : Buffer.from(body),
    headers: body === undefined ? {} : { 'Content-Type': request.contentType ?? 'application/json' },
  });
}

async function expectError(response: APIResponse, status: number, { reason, body }: ErrorCase, id: string) {
  await expect(response).toHaveStatus(status);
  expect(response.headers()['x-status-reason']).toBe(reason?.replace('ID', id));
  const text = await response.text();
  if (typeof body === 'object') expect(JSON.parse(text)).toMatchObject(body);
  else if (body) expect(text).toContain(body);
  else expect(text).toBe('');
}

const failure = (field: string, type: string, entityType = 'Opportunity') => ({
  reason: `Field validation failure; entityType: ${entityType}, field: ${field}, type: ${type}.`,
  body: { messageTranslation: { label: 'validationFailure', data: { field, type } } },
});
const notAnObject = { reason: 'Body is not a JSON object.' };

/** Each refused request, and the request that differs from it only in the fault. */
const badRequests: (ErrorCase & { good: Partial<ErrorCase> })[] = [
  { name: 'an emptied required field', method: 'put', path: 'Opportunity/ID', data: { name: null }, ...failure('name', 'required'), good: { data: { name: 'TAG' } } },
  { name: 'an unknown option', method: 'put', path: 'Opportunity/ID', data: { stage: 'Nope' }, ...failure('stage', 'valid'), good: { data: { stage: 'Proposal' } } },
  { name: 'the wrong JSON type', method: 'put', path: 'Opportunity/ID', data: { amount: { value: 5 } }, ...failure('amount', 'valid'), good: { data: { amount: 5 } } },
  { name: 'a JSON string as the body', method: 'put', path: 'Opportunity/ID', raw: '"description"', ...notAnObject, good: { raw: '{"description":"x"}' } },
  { name: 'a JSON number as the body', method: 'put', path: 'Opportunity/ID', raw: '5', ...notAnObject, good: { raw: '{"amount":5}' } },
  { name: 'null as the body', method: 'put', path: 'Opportunity/ID', raw: 'null', ...notAnObject, good: { raw: '{}' } },
  { name: 'a body that is not declared as JSON', method: 'post', path: 'Account', data: { name: 'TAG', sicCode: 'TAG' }, contentType: 'text/plain', ...failure('name', 'required', 'Account'), good: { contentType: 'application/json' } },
  { name: 'a missing required field on create', method: 'post', path: 'Account', data: { sicCode: 'TAG' }, ...failure('name', 'required', 'Account'), good: { data: { name: 'TAG', sicCode: 'TAG' } } },
  { name: 'an unknown search condition', method: 'get', path: 'Opportunity?where[0][type]=nope&where[0][attribute]=name', reason: "Unknown where item type 'nope'.", good: { path: 'Opportunity?maxSize=1' } },
  { name: 'an unknown sort attribute', method: 'get', path: 'Opportunity?orderBy=nope', reason: "Order by non-existing field 'nope'.", good: { path: 'Opportunity?orderBy=name&maxSize=1' } },
];

for (const request of badRequests) {
  // The accepted form of a create saves one record.
  const saved = request.method === 'post' ? 1 : 0;

  test(`API-04.1: 400 for ${request.name}`, async ({ actAs, api, createRecord, uniqueName }) => {
    const { api: user } = await actAs('opportunityAndAccountEditor');
    const { id } = await createRecord('Opportunity');
    const before = await read(api, `Opportunity/${id}`);
    const tag = uniqueName('API-04');
    // A refused create would have saved the tag in this field.
    const created = `Account?${where('equals', 'sicCode', tag).toString()}`;

    await expectError(await send(user, request, id, tag), 400, request, id);

    expect(await read(api, `Opportunity/${id}`)).toEqual(before);
    expect(await read(api, created)).toMatchObject({ total: 0 });
    await ok(await send(user, { ...request, ...request.good }, id, tag));
    // The search finds what a create saves.
    expect(await read(api, created)).toMatchObject({ total: saved });
  });
}

const rename: ErrorCase = { name: 'update', method: 'put', path: 'Account/ID', data: { description: 'changed' } };

const badCredentials = [
  { name: 'no credentials', headers: () => ({}) },
  { name: 'an unknown API key', headers: () => apiKeyAuth('0'.repeat(32)) },
  { name: 'a wrong password', headers: (userName: string) => passwordAuth(userName, `${env.userPassword}x`) },
  { name: 'a wrong token', headers: (userName: string) => tokenAuth(userName, '0'.repeat(32)) },
];

for (const { name, headers } of badCredentials) {
  test(`API-04.2: 401 for ${name}`, async ({ actAs, api, createRecord }) => {
    const { api: user, user: { userName } } = await actAs('accountEditor');
    const { id } = await createRecord('Account');
    const before = await read(api, `Account/${id}`);
    const stranger = await openApi(headers(userName));

    await expectError(await send(stranger, rename, id, ''), 401, rename, id);
    await stranger.dispose();

    expect(await read(api, `Account/${id}`)).toEqual(before);
    await ok(await send(user, rename, id, ''));
  });
}

/**
 * `control` sends the accepted form: the administrator where the fault is the sender, and the same
 * User where `good` removes the fault from the request.
 */
const forbidden: (ErrorCase & { control: 'admin' | 'user'; good?: Partial<ErrorCase> })[] = [
  { ...rename, name: 'a record that the User may not edit', reason: 'No edit access.', control: 'admin' },
  { name: 'a type without access', method: 'get', path: 'Lead', reason: 'No read access.', control: 'admin' },
  { name: 'a type for administrators', method: 'get', path: 'ScheduledJob', reason: "No access to 'ScheduledJob'.", control: 'admin' },
  {
    name: 'a link to a record that does not exist',
    method: 'post',
    path: 'Contact',
    data: { lastName: 'TAG', accountId: unknownId },
    reason: "Can't relate with non-existing record. entity type: Contact, link: account.",
    body: { messageTranslation: { label: 'cannotRelateNonExisting' } },
    control: 'user',
    good: { data: { lastName: 'TAG', accountId: 'ID' } },
  },
];

for (const request of forbidden) {
  test(`API-04.3: 403 for ${request.name}`, { tag: '@critical' }, async ({
    actAs,
    admin,
    api,
    createRecord,
    uniqueName,
  }) => {
    const { api: user } = await actAs('accountReadContactCreate');
    const { id } = await createRecord('Account');
    const before = await read(api, `Account/${id}`);
    const tag = uniqueName('API-04');
    const contacts = `Contact?${where('equals', 'lastName', tag).toString()}`;

    await expectError(await send(user, request, id, tag), 403, request, id);

    expect(await read(api, `Account/${id}`)).toEqual(before);
    expect(await read(api, contacts)).toMatchObject({ total: 0 });
    await ok(await send({ admin, user }[request.control], { ...request, ...request.good }, id, tag));
  });
}

const gone = { reason: `Record ${unknownId} does not exist.` };

/** `good` is the same request without its fault. */
const notFound: (ErrorCase & { status?: number; good: Partial<ErrorCase> })[] = [
  { name: 'reading an unknown record', method: 'get', path: `Account/${unknownId}`, ...gone, good: { path: 'Account/ID' } },
  { name: 'updating an unknown record', method: 'put', path: `Account/${unknownId}`, data: { description: 'x' }, reason: `Record ${unknownId} not found.`, good: { path: 'Account/ID' } },
  { name: 'deleting an unknown record', method: 'delete', path: `Account/${unknownId}`, reason: `Record ${unknownId} not found.`, good: { path: 'Account/ID' } },
  { name: 'an unknown entity type', method: 'get', path: 'NoSuchType', reason: "Controller 'NoSuchType' does not exist.", good: { path: 'Account?maxSize=1' } },
  { name: 'an unknown action', method: 'post', path: 'Account/action/noSuchAction', data: { id: 'ID' }, reason: "Action POST 'noSuchAction' does not exist in controller 'Account'.", good: { path: 'Account/action/getDuplicateAttributes' } },
  { name: 'an unknown route', method: 'get', path: 'Account/ID/contacts/more/parts', body: '<h1>404 Not Found</h1>', good: { path: 'Account/ID' } },
  { name: 'a method that the route does not have (405)', method: 'delete', path: 'Account', status: 405, body: '<h1>405 Method Not Allowed</h1>', good: { method: 'get' } },
];

for (const request of notFound) {
  const status = request.status ?? 404;

  test(`API-04.4: ${status} for ${request.name}`, async ({ actAs, api, createRecord }) => {
    const { api: user } = await actAs('accountFull');
    const { id } = await createRecord('Account');
    const before = await read(api, `Account/${id}`);

    await expectError(await send(user, request, id, ''), status, request, id);

    expect(await read(api, `Account/${id}`)).toEqual(before);
    await ok(await send(user, { ...request, ...request.good }, id, ''));
  });
}

test('API-04.5: 409 for a change of a locked record', async ({ actAs, admin, api, createRecord }) => {
  const { api: user } = await actAs('accountFull');
  const locked = await createRecord('Account');
  const free = await createRecord('Account');
  await ok(await admin.post('Action', { data: { action: 'lock', entityType: 'Account', id: locked.id } }));
  const before = await read(api, `Account/${locked.id}`);
  const update: ErrorCase = {
    ...rename,
    reason: 'cannotModifyLockedRecord',
    body: { messageTranslation: { label: 'cannotModifyLockedRecord' } },
  };
  const remove: ErrorCase = {
    name: 'delete',
    method: 'delete',
    path: 'Account/ID',
    reason: 'cannotRemoveLockedRecord',
    body: { messageTranslation: { label: 'cannotRemoveLockedRecord' } },
  };

  await expectError(await send(user, update, locked.id, ''), 409, update, locked.id);
  await expectError(await send(user, remove, locked.id, ''), 409, remove, locked.id);

  expect(await read(api, `Account/${locked.id}`)).toEqual(before);
  await ok(await send(user, update, free.id, ''));
  await ok(await send(user, remove, free.id, ''));
});

// The other two reasons for a 409, `duplicate` and `modified`, are tested with API-05.
