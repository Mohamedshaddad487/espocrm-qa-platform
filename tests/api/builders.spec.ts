import { expect, test } from '../../src/fixtures';
import { recordTypes } from '../../src/roles';

test.describe('Record builder', () => {
  for (const type of recordTypes) {
    test(`ENV-05.1: two new records of type ${type} have their own names`, async ({ api, createRecord }) => {
      const first = await createRecord(type);
      const second = await createRecord(type);

      for (const { id, name } of [first, second]) {
        const saved = await api.get(`${type}/${id}`);
        await expect(saved).toHaveStatus(200);
        expect(await saved.json()).toMatchObject({ id, name });
      }
      expect(first.name).toContain(type);
      expect(second.name).not.toBe(first.name);
    });
  }

  test('ENV-05.2: a refused record stops the test with the reason', async ({ createRecord }) => {
    await expect(createRecord('Opportunity', { closeDate: null })).rejects.toThrow(/400.*closeDate.*required/);
  });
});

test.describe('Role and User builders', { tag: '@critical' }, () => {
  test('ENV-05.3: a new User may do what the new role allows, and no more', async ({
    api,
    apiAs,
    createRecord,
    createRole,
    createUser,
    uniqueName,
  }) => {
    const role = await createRole({
      data: { Account: { read: 'all', edit: 'all' }, Case: { read: 'all', edit: 'no' } },
    });
    const newUser = await createUser({ rolesIds: [role.id] });
    expect(newUser.name).toMatch(/^User /);
    const user = await apiAs(newUser);
    const description = uniqueName('Changed');

    const account = await createRecord('Account');
    await expect(await user.put(`Account/${account.id}`, { data: { description } })).toHaveStatus(200);

    const supportCase = await createRecord('Case', { description: 'Original' });
    await expect(await user.get(`Case/${supportCase.id}`)).toHaveStatus(200);
    await expect(await user.put(`Case/${supportCase.id}`, { data: { description } })).toHaveStatus(403);
    const saved = await api.get(`Case/${supportCase.id}`);
    expect(await saved.json()).toMatchObject({ description: 'Original' });
  });

  test('ENV-05.4: a new portal User reaches the cases of their own contact only', async ({
    api,
    apiAs,
    createPortalUser,
    createRecord,
    uniqueName,
  }) => {
    const portalUser = await createPortalUser({ Case: { read: 'contact', edit: 'contact' } });
    const portal = await apiAs(portalUser);
    const description = uniqueName('Changed');

    const ownCase = await createRecord('Case', { contactId: portalUser.contactId });
    await expect(await portal.put(`Case/${ownCase.id}`, { data: { description } })).toHaveStatus(200);

    const otherContact = await createRecord('Contact');
    const otherCase = await createRecord('Case', { contactId: otherContact.id, description: 'Original' });
    await expect(await portal.get(`Case/${otherCase.id}`)).toHaveStatus(403);
    await expect(await portal.put(`Case/${otherCase.id}`, { data: { description } })).toHaveStatus(403);
    const saved = await api.get(`Case/${otherCase.id}`);
    expect(await saved.json()).toMatchObject({ description: 'Original' });
  });
});
