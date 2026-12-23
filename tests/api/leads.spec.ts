import type { EspoRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';

test('L1: create a lead through the API', { tag: '@smoke' }, async ({ api, uniqueName }) => {
  const lastName = uniqueName('L1');

  const created = await api.post('Lead', { data: { lastName } });
  await expect(created).toHaveStatus(200);
  const { id } = (await created.json()) as EspoRecord;

  const saved = await api.get(`Lead/${id}`);
  await expect(saved).toHaveStatus(200);
  expect(await saved.json()).toMatchObject({ id, lastName, status: 'New' });
});
