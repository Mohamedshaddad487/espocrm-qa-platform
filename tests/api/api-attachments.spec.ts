import type { APIRequestContext } from '@playwright/test';
import type { EspoRecord } from '../../src/api';
import { expect } from '../../src/fixtures';
import { ok, read, test, where } from './rest-support';

const documents = { data: { Document: { create: 'yes', read: 'own', edit: 'own' } } } as const;
const unknownId = 'aaaaaaaaaaaaaaaaa';
const MB = 1024 * 1024;

/** A small, valid PNG image. */
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const dataUrl = (type: string, content: string | Buffer) =>
  `data:${type};base64,${Buffer.from(content).toString('base64')}`;

/** The attributes of a text file for the file field of a document. */
const textFile = (name: string) => ({
  name: `${name}.txt`,
  type: 'text/plain',
  role: 'Attachment',
  relatedType: 'Document',
  field: 'file',
});

async function upload(user: APIRequestContext, name: string, content: string): Promise<EspoRecord> {
  return ok(await user.post('Attachment', { data: { ...textFile(name), file: dataUrl('text/plain', content) } }));
}

async function download(user: APIRequestContext, id: string): Promise<string> {
  const response = await user.get(`Attachment/file/${id}`);
  await expect(response).toHaveStatus(200);
  return response.text();
}

/** The documented form of a chunk is a data URL as the whole body. */
const sendChunk = (user: APIRequestContext, id: string, content: string) =>
  user.post(`Attachment/chunk/${id}`, {
    data: Buffer.from(dataUrl('application/octet-stream', content)),
    headers: { 'Content-Type': 'multipart/form-data' },
  });

test('API-07.1: upload a file, put it in a document and download it', { tag: '@smoke' }, async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs(documents);
  const name = uniqueName('API-07');
  const content = `content of ${name}`;

  const attachment = await upload(user, name, content);
  const data = { name, fileId: attachment.id, publishDate: '2030-01-15' };
  const { id } = await ok(await user.post('Document', { data }));

  expect(await read(user, `Attachment/${attachment.id}`)).toMatchObject({
    name: `${name}.txt`,
    size: content.length,
    relatedId: id,
  });
  expect(await read(user, `Document/${id}`)).toMatchObject({ fileId: attachment.id });
  const response = await user.get(`Attachment/file/${attachment.id}`);
  await expect(response).toHaveStatus(200);
  expect(await response.text()).toBe(content);
  expect(response.headers()['content-disposition']).toBe(`attachment; filename="${name}.txt"`);
  expect(response.headers()['content-type']).toContain('text/plain');
});

test('API-07.2: a copy has the same file and its own record', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(documents);
  const original = await upload(user, uniqueName('API-07'), 'to be copied');

  const data = { field: 'file', relatedType: 'Document' };
  const copy = await ok(await user.post(`Attachment/copy/${original.id}`, { data }));

  expect(copy.id).not.toBe(original.id);
  expect(await read(user, `Attachment/${copy.id}`)).toMatchObject({
    sourceId: original.id,
    name: original.name,
    size: original.size,
  });
  expect(await download(user, copy.id)).toBe('to be copied');
  expect(await download(user, original.id)).toBe('to be copied');
});

const splits = [
  { parts: 'two parts', chunks: ['0123456789', 'ABCDEF'] },
  { parts: 'one part of the whole size', chunks: ['0123456789ABCDEF'] },
];

for (const { parts, chunks } of splits) {
  test(`API-07.3: upload a file in ${parts}`, async ({ actAs, uniqueName }) => {
    const { api: user } = await actAs(documents);
    const content = chunks.join('');
    const data = { ...textFile(uniqueName('API-07')), isBeingUploaded: true, size: content.length };
    const { id } = await ok(await user.post('Attachment', { data }));

    for (const chunk of chunks) {
      expect(await read(user, `Attachment/${id}`)).toMatchObject({ isBeingUploaded: true });
      expect(await ok<boolean>(await sendChunk(user, id, chunk))).toBe(true);
    }

    expect(await read(user, `Attachment/${id}`)).toMatchObject({ isBeingUploaded: false, size: content.length });
    expect(await download(user, id)).toBe(content);
    // A finished upload takes no further part.
    await expect(await sendChunk(user, id, 'more')).toHaveStatus(403);
    expect(await download(user, id)).toBe(content);
  });
}

test('API-07.4: a file of a post is downloaded by those who may read the record', { tag: '@critical' }, async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const access = { data: { Account: { read: 'own', edit: 'own', stream: 'own' } } } as const;
  const { api: owner, user } = await actAs(access);
  const { api: stranger } = await actAs(access);
  const account = await createRecord('Account', { assignedUserId: user.id });
  const data = { name: `${uniqueName('API-07')}.txt`, type: 'text/plain', parentType: 'Note', field: 'attachments' };

  const file = await ok(await owner.post('Attachment', { data: { ...data, file: dataUrl('text/plain', 'note') } }));
  await ok(
    await owner.post('Note', {
      data: { type: 'Post', parentType: 'Account', parentId: account.id, post: 'file', attachmentsIds: [file.id] },
    }),
  );

  expect(await download(owner, file.id)).toBe('note');
  await expect(await stranger.get(`Attachment/${file.id}`)).toHaveStatus(403);
  await expect(await stranger.get(`Attachment/file/${file.id}`)).toHaveStatus(403);
});

test('API-07.5: a User who may not read the document gets neither its file nor a copy', { tag: '@critical' }, async ({
  actAs,
  admin,
  apiAs,
  createPortalUser,
  uniqueName,
}) => {
  const { api: owner } = await actAs(documents);
  const { api: stranger } = await actAs(documents);
  const portal = await apiAs(await createPortalUser({ Document: { read: 'own' } }));
  const name = uniqueName('API-07');
  const { id } = await upload(owner, name, 'private');
  await ok(await owner.post('Document', { data: { name, fileId: id, publishDate: '2030-01-15' } }));
  const before = await read(admin, `Attachment/${id}`);
  const copy = { field: 'file', relatedType: 'Document' };
  const ownName = uniqueName('API-07');

  for (const user of [stranger, portal]) {
    await expect(await user.get(`Attachment/${id}`)).toHaveStatus(403);
    await expect(await user.get(`Attachment/file/${id}`)).toHaveStatus(403);
  }
  await expect(await stranger.post(`Attachment/copy/${id}`, { data: copy })).toHaveStatus(403);
  await expect(await stranger.put(`Attachment/${id}`, { data: { name: 'taken.txt' } })).toHaveStatus(403);
  await expect(await stranger.delete(`Attachment/${id}`)).toHaveStatus(403);
  // Nor can they get at the file by putting it in a document of their own.
  const data = { name: ownName, fileId: id, publishDate: '2030-01-15' };
  await expect(await stranger.post('Document', { data })).toHaveStatus(403);

  expect(await read(admin, `Attachment/${id}`)).toEqual(before);
  expect(await read(admin, `Document?${where('equals', 'name', ownName).toString()}`)).toMatchObject({ total: 0 });
  expect(await download(owner, id)).toBe('private');
  await ok(await owner.post(`Attachment/copy/${id}`, { data: copy }));
});

test('API-07.6: a User cannot send a part of an upload of someone else', { tag: '@critical' }, async ({
  actAs,
  uniqueName,
}) => {
  const { api: owner } = await actAs(documents);
  const { api: stranger } = await actAs(documents);
  const data = { ...textFile(uniqueName('API-07')), isBeingUploaded: true, size: 4 };
  const { id } = await ok(await owner.post('Attachment', { data }));

  await expect(await sendChunk(stranger, id, 'evil')).toHaveStatus(403);

  await ok(await sendChunk(owner, id, 'good'));
  expect(await download(owner, id)).toBe('good');
});

test('API-07.7: upload and copy are refused without access to the type of the parent', async ({
  actAs,
  admin,
  uniqueName,
}) => {
  const { api: user } = await actAs(documents);
  const { api: noDocuments } = await actAs({ data: { Account: { read: 'own' } } });
  const name = uniqueName('API-07');
  const data = { ...textFile(name), file: dataUrl('text/plain', 'x') };
  const { id } = await upload(user, uniqueName('API-07'), 'x');
  const emailCopy = { field: 'attachments', parentType: 'Email' };

  await expect(await noDocuments.post('Attachment', { data })).toHaveStatus(403);
  await expect(await user.post(`Attachment/copy/${id}`, { data: emailCopy })).toHaveStatus(403);

  const named = `Attachment?${where('equals', 'name', `${name}.txt`).toString()}`;
  expect(await read(admin, named)).toMatchObject({ total: 0 });
  await ok(await user.post('Attachment', { data }));
  expect(await read(admin, named)).toMatchObject({ total: 1 });
});

/** Uploads that are refused, and what differs in the one that is accepted. */
const refused = [
  { fault: 'no name', status: 400, change: { name: undefined } },
  { fault: 'no field and no parent', status: 400, change: { field: undefined, relatedType: undefined } },
  { fault: 'a field that takes no file', status: 403, change: { field: 'name' } },
  { fault: 'the role of an export file', status: 403, change: { role: 'Export File' } },
  { fault: 'an HTML file', status: 403, change: { name: 'page.html', type: 'text/html' } },
  { fault: 'a program', status: 403, change: { name: 'program.exe', type: 'application/x-msdownload' } },
  { fault: 'an HTML file declared as text', status: 403, change: { name: 'page.html' } },
];

for (const { fault, status, change } of refused) {
  test(`API-07.8: an upload with ${fault} is refused`, async ({ actAs, admin, uniqueName }) => {
    const { api: user, user: { id: userId } } = await actAs(documents);
    const good = { ...textFile(uniqueName('API-07')), file: dataUrl('text/plain', 'x') };
    // A refused upload would be the only attachment that this new User has created.
    const own = `Attachment?${where('equals', 'createdById', userId).toString()}`;

    await expect(await user.post('Attachment', { data: { ...good, ...change } })).toHaveStatus(status);

    expect(await read(admin, own)).toMatchObject({ total: 0 });
    await ok(await user.post('Attachment', { data: good }));
    expect(await read(admin, own)).toMatchObject({ total: 1 });
  });
}

test('API-07.9: an image field takes a real image only', async ({ actAs, admin }) => {
  const { api: user, user: { id: userId } } = await actAs({ data: { User: { read: 'own', edit: 'own' } } });
  const own = `Attachment?${where('equals', 'createdById', userId).toString()}`;
  const image = { name: 'a.png', type: 'image/png', role: 'Attachment', relatedType: 'User', field: 'avatar' };

  for (const change of [
    { name: 'a.txt', type: 'text/plain', file: dataUrl('text/plain', 'x') },
    { type: 'image/jpeg', file: dataUrl('image/png', png) },
    { file: dataUrl('image/png', 'not an image') },
  ]) {
    await expect(await user.post('Attachment', { data: { ...image, ...change } })).toHaveStatus(403);
  }

  expect(await read(admin, own)).toMatchObject({ total: 0 });
  await ok(await user.post('Attachment', { data: { ...image, file: dataUrl('image/png', png) } }));
});

/** The default limits, in MB: `inlineAttachmentUploadMaxSize` and `attachmentUploadMaxSize`. */
const limits = [
  { kind: 'an inline image', megabytes: 20, attachment: { name: 'a.png', type: 'image/png', role: 'Inline Attachment', relatedType: 'KnowledgeBaseArticle', field: 'body' } },
  { kind: 'a file', megabytes: 256, attachment: textFile('limit') },
];

for (const { kind, megabytes, attachment } of limits) {
  test(`API-07.10: the declared size of ${kind} may be ${megabytes} MB and no more`, async ({ actAs, admin }) => {
    const all = { create: 'yes', read: 'all', edit: 'all' } as const;
    const { api: user, user: { id: userId } } = await actAs({ data: { Document: all, KnowledgeBaseArticle: all } });
    const own = `Attachment?${where('equals', 'createdById', userId).toString()}`;
    const data = { ...attachment, isBeingUploaded: true };

    const response = await user.post('Attachment', { data: { ...data, size: megabytes * MB + 1 } });
    await expect(response).toHaveStatus(403);
    expect(await read(admin, own)).toMatchObject({ total: 0 });

    await ok(await user.post('Attachment', { data: { ...data, size: megabytes * MB } }));
  });
}

test('API-07.11: the content of an inline image may be 20 MB and no more', async ({ actAs, admin }) => {
  const all = { create: 'yes', read: 'all', edit: 'all' } as const;
  const { api: user, user: { id: userId } } = await actAs({ data: { KnowledgeBaseArticle: all } });
  const own = `Attachment?${where('equals', 'createdById', userId).toString()}`;
  // An image with zeros after it, so that it has exactly the wanted size and is still a PNG.
  const image = (size: number) => ({
    ...limits[0]!.attachment,
    file: dataUrl('image/png', Buffer.concat([png, Buffer.alloc(size - png.length)])),
  });

  await expect(await user.post('Attachment', { data: image(20 * MB + 1) })).toHaveStatus(400);
  expect(await read(admin, own)).toMatchObject({ total: 0 });

  const saved = await ok(await user.post('Attachment', { data: image(20 * MB) }));
  expect(saved).toMatchObject({ size: 20 * MB });
});

const missing: { fault: string; status: number; method: 'get' | 'post'; path: string; data?: Record<string, string> }[] = [
  { fault: 'the file of an unknown attachment', status: 404, method: 'get', path: `Attachment/file/${unknownId}` },
  { fault: 'a copy of an unknown attachment', status: 404, method: 'post', path: `Attachment/copy/${unknownId}`, data: { field: 'file', relatedType: 'Document' } },
  { fault: 'a copy without a field', status: 400, method: 'post', path: 'Attachment/copy/ID', data: { relatedType: 'Document' } },
  { fault: 'a copy without a parent type', status: 400, method: 'post', path: 'Attachment/copy/ID', data: { field: 'file' } },
];

for (const { fault, status, method, path, data } of missing) {
  test(`API-07.12: ${fault} is refused`, async ({ actAs, admin, uniqueName }) => {
    const { api: user, user: { id: userId } } = await actAs(documents);
    const { id } = await upload(user, uniqueName('API-07'), 'x');
    const url = path.replace('ID', id);

    const response = await user[method](url, { data });

    await expect(response).toHaveStatus(status);
    expect(await read(admin, `Attachment?${where('equals', 'createdById', userId).toString()}`)).toMatchObject({
      total: 1,
    });
    expect(await download(user, id)).toBe('x');
  });
}

test('API-07.13: a part of an upload that is not a data URL is refused', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(documents);
  const data = { ...textFile(uniqueName('API-07')), isBeingUploaded: true, size: 4 };
  const { id } = await ok(await user.post('Attachment', { data }));
  const headers = { 'Content-Type': 'multipart/form-data' };

  await expect(await user.post(`Attachment/chunk/${id}`, { data: Buffer.from('good'), headers })).toHaveStatus(400);
  await expect(await sendChunk(user, unknownId, 'good')).toHaveStatus(404);

  await ok(await sendChunk(user, id, 'good'));
  expect(await download(user, id)).toBe('good');
});
