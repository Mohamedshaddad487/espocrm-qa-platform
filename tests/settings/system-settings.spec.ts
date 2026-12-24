import { expect, test } from '../../src/fixtures';
import { readSettings } from '../../src/settings';
import { sessionFile } from '../../src/shared-state';

// "Records per page" is harmless, and its effect shows in every list of every User.
const setting = 'recordsPerPage';

test.describe('A changed setting works for everyone', () => {
  test.use({ storageState: sessionFile('salespersonA') });

  test('ENV-04.1: a list shows as many records as the setting allows', async ({
    page,
    admin,
    shared,
    createRecord,
  }) => {
    const rows = page.locator('tr[data-id]');
    const first = await createRecord('Lead', { teamsIds: [shared.teamAId] });
    const second = await createRecord('Lead', { teamsIds: [shared.teamAId] });

    await page.goto('/#Lead');
    await expect(rows.filter({ hasText: first.name })).toBeVisible();
    await expect(rows.filter({ hasText: second.name })).toBeVisible();

    await expect(await admin.put('Settings', { data: { [setting]: 1 } })).toHaveStatus(200);
    await page.reload();
    // One row per page is the limit under test, not a total: there are at least two leads.
    await expect(rows).toHaveCount(1);
  });
});

test.describe('Limits of a setting', () => {
  for (const value of [1, 200]) {
    test(`ENV-04.2: ${value} records per page is saved`, async ({ admin }) => {
      await expect(await admin.put('Settings', { data: { [setting]: value } })).toHaveStatus(200);
      expect((await readSettings(admin))[setting]).toBe(value);
    });
  }

  for (const value of [0, 201]) {
    test(`ENV-04.2: ${value} records per page is refused`, async ({ admin, shared }) => {
      await expect(await admin.put('Settings', { data: { [setting]: value } })).toHaveStatus(400);
      expect((await readSettings(admin))[setting]).toBe(shared.settings[setting]);
    });
  }
});

test.describe('Only the administrator changes settings', () => {
  // The same request as the administrator is accepted: see "1 records per page is saved".
  const data = { [setting]: 1 };

  test('ENV-04.3: a regular User is refused', async ({ admin, apiAs, shared }) => {
    const user = await apiAs('salesManagerA');
    await expect(await user.put('Settings', { data })).toHaveStatus(403);
    expect((await readSettings(admin))[setting]).toBe(shared.settings[setting]);
  });

  test('ENV-04.3: a portal User is refused', async ({ admin, apiAs, createPortalUser, shared }) => {
    const portalUser = await apiAs(await createPortalUser({}));
    await expect(await portalUser.get('App/user')).toHaveStatus(200);
    await expect(await portalUser.put('Settings', { data })).toHaveStatus(403);
    expect((await readSettings(admin))[setting]).toBe(shared.settings[setting]);
  });
});

test.describe('A failed test leaves no changed setting', () => {
  // The second test means nothing without the first.
  test.describe.configure({ mode: 'serial' });

  test('ENV-04.4: change a setting, then fail on purpose', async ({ admin, shared }) => {
    await expect(await admin.put('Settings', { data: { [setting]: 1 } })).toHaveStatus(200);
    expect((await readSettings(admin))[setting]).toBe(1);

    // From here on the test must fail. A problem above still counts as a normal failure.
    test.fail();
    expect((await readSettings(admin))[setting]).toBe(shared.settings[setting]);
  });

  test('ENV-04.4: the setting has its old value again', async ({ admin, shared }) => {
    expect(shared.settings[setting]).not.toBe(1);
    expect((await readSettings(admin))[setting]).toBe(shared.settings[setting]);
  });
});
