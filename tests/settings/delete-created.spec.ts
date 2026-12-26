import type { APIRequestContext } from '@playwright/test';
import { createRecord as create } from '../../src/api';
import { expect, test } from '../../src/fixtures';
import { LeadPage } from '../../src/pages/lead-page';
import { read } from '../api/rest-support';

// "Allow to remove created records" counts for every User, so these tests run alone. The role of
// Salesperson A may create leads and may not delete them.

test.beforeEach(async ({ admin }) => {
  await expect(await admin.put('Settings', { data: { aclAllowDeleteCreated: true } })).toHaveStatus(200);
});

/** A new lead of team A that this shared User creates and is assigned to. */
function createOwnLead(user: APIRequestContext, userId: string, teamId: string, lastName: string) {
  return create(user, 'Lead', { lastName, assignedUserId: userId, teamsIds: [teamId] });
}

test('ROLE-10.2: with the setting on, a User deletes a record that they have just created', async ({
  apiAs,
  shared,
  uniqueName,
}) => {
  const salesperson = await apiAs('salespersonA');
  const { id } = await createOwnLead(salesperson, shared.users.salespersonA.id, shared.teamAId, uniqueName('ROLE-10'));

  await expect(await salesperson.delete(`Lead/${id}`)).toHaveStatus(200);
  await expect(await salesperson.get(`Lead/${id}`)).toHaveStatus(404);
});

test("ROLE-10.3: neither another User's record nor one assigned to someone else can be deleted", async ({
  apiAs,
  api,
  createRecord,
  shared,
  uniqueName,
}) => {
  const salesperson = await apiAs('salespersonA');
  const userId = shared.users.salespersonA.id;
  const others = await createRecord('Lead', { assignedUserId: userId, teamsIds: [shared.teamAId] });
  const given = await createOwnLead(salesperson, userId, shared.teamAId, uniqueName('ROLE-10'));
  const assignTo = async (assignedUserId: string) => {
    await expect(await api.put(`Lead/${given.id}`, { data: { assignedUserId } })).toHaveStatus(200);
  };
  await assignTo(shared.users.salesManagerA.id);

  for (const { id } of [others, given]) {
    const before = await read(api, `Lead/${id}`);
    await expect(await salesperson.delete(`Lead/${id}`)).toHaveStatus(403);
    expect(await read(api, `Lead/${id}`)).toEqual(before);
  }

  // Assigned to the creator again, the same request is accepted.
  await assignTo(userId);
  await expect(await salesperson.delete(`Lead/${given.id}`)).toHaveStatus(200);
});

test('ROLE-10.4: a record can be deleted only for the set time after its creation', async ({
  admin,
  api,
  apiAs,
  shared,
  uniqueName,
}) => {
  const setPeriod = async (period: unknown) => {
    const data = { aclAllowDeleteCreatedThresholdPeriod: period };
    await expect(await admin.put('Settings', { data })).toHaveStatus(200);
  };
  const installed = shared.settings.aclAllowDeleteCreatedThresholdPeriod;
  expect(installed).toBe('24 hours');
  // Waiting a day is not possible, so the test shortens the period.
  await setPeriod('3 seconds');
  const salesperson = await apiAs('salespersonA');
  const { id } = await createOwnLead(salesperson, shared.users.salespersonA.id, shared.teamAId, uniqueName('ROLE-10'));
  // EspoCRM had saved the lead by now. The extra two seconds allow for its times in whole seconds.
  const created = Date.now();
  const before = await read(api, `Lead/${id}`);
  await expect.poll(() => Date.now(), { timeout: 10_000 }).toBeGreaterThan(created + 5_000);

  await expect(await salesperson.delete(`Lead/${id}`)).toHaveStatus(403);
  expect(await read(api, `Lead/${id}`)).toEqual(before);

  // Within the installed period, the same record can be deleted.
  await setPeriod(installed);
  await expect(await salesperson.delete(`Lead/${id}`)).toHaveStatus(200);
});

test('ROLE-10.5: the page offers Remove only for a record that the User has created', async ({
  apiAs,
  pageAs,
  createRecord,
  shared,
  uniqueName,
}) => {
  const salesperson = await apiAs('salespersonA');
  const userId = shared.users.salespersonA.id;
  const own = await createOwnLead(salesperson, userId, shared.teamAId, uniqueName('ROLE-10'));
  const others = await createRecord('Lead', { assignedUserId: userId, teamsIds: [shared.teamAId] });
  const leadPage = new LeadPage(await pageAs('salespersonA'));
  const remove = leadPage.recordActions.getByText('Remove', { exact: true });

  await leadPage.goto(others.id);
  await expect(leadPage.field('name')).toHaveText(others.name);
  await leadPage.openRecordActions();
  await expect(leadPage.recordActions.getByText('Duplicate', { exact: true })).toBeVisible();
  await expect(remove).toBeHidden();

  const page = await pageAs('salespersonA');
  const ownPage = new LeadPage(page);
  await ownPage.goto(own.id);
  await expect(ownPage.field('name')).toContainText(String(own.lastName));
  await ownPage.openRecordActions();
  await ownPage.recordActions.getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect.poll(async () => (await salesperson.get(`Lead/${own.id}`)).status()).toBe(404);
});
