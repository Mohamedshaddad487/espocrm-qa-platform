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

/** The part of a 400 answer that names the refused field and the broken rule. */
function validationFailure(field: string, type: string) {
  return { messageTranslation: { label: 'validationFailure', data: { field, type } } };
}

test.describe('L4: a lead without a name is refused', () => {
  const withoutName = [
    { title: 'no data at all', data: {} },
    { title: 'other data, but no name', data: { title: 'Head of Sales' } },
  ];

  for (const { title, data } of withoutName) {
    test(`L4: ${title}`, async ({ api, uniqueName }) => {
      const refused = await api.post('Lead', { data });
      await expect(refused).toHaveStatus(400);
      expect(await refused.json()).toMatchObject(validationFailure('name', 'required'));

      // Only the name was missing.
      const withName = { ...data, lastName: uniqueName('L4') };
      await expect(await api.post('Lead', { data: withName })).toHaveStatus(200);
    });
  }
});

test.describe('L5: the first and the last name have a limit of 100 characters each', () => {
  const ofLength = (name: string, length: number) => name.padEnd(length, 'x');

  for (const field of ['firstName', 'lastName']) {
    test(`L5: ${field} with 100 characters is saved in full`, async ({ api, uniqueName }) => {
      const data = { lastName: uniqueName('L5'), [field]: ofLength(uniqueName('L5'), 100) };

      const created = await api.post('Lead', { data });
      await expect(created).toHaveStatus(200);
      const { id } = (await created.json()) as EspoRecord;

      const saved = await api.get(`Lead/${id}`);
      await expect(saved).toHaveStatus(200);
      expect(await saved.json()).toMatchObject(data);
    });

    test(`L5: ${field} with 101 characters is refused`, async ({ api, uniqueName }) => {
      const data = { lastName: uniqueName('L5'), [field]: ofLength(uniqueName('L5'), 101) };

      const refused = await api.post('Lead', { data });
      await expect(refused).toHaveStatus(400);
      expect(await refused.json()).toMatchObject(validationFailure(field, 'maxLength'));
    });
  }

  test('L5: both names with 100 characters are saved in full', async ({ api, uniqueName }) => {
    const firstName = ofLength(uniqueName('L5'), 100);
    const lastName = ofLength(uniqueName('L5'), 100);

    const created = await api.post('Lead', { data: { firstName, lastName } });
    await expect(created).toHaveStatus(200);
    const { id } = (await created.json()) as EspoRecord;

    const saved = await api.get(`Lead/${id}`);
    await expect(saved).toHaveStatus(200);
    expect(await saved.json()).toMatchObject({ firstName, lastName, name: `${firstName} ${lastName}` });
  });
});
