import type { Page } from '@playwright/test';
import { extraRoleId } from '../../src/extra-roles';
import { expect, test } from '../../src/fixtures';
import { AccountPage } from '../../src/pages/account-page';
import { ContactPage } from '../../src/pages/contact-page';
import { ListPage } from '../../src/pages/list-page';
import { Navigation } from '../../src/pages/navigation';
import { OpportunityPage } from '../../src/pages/opportunity-page';

const salesPages = [
  { type: 'Opportunity', nameField: 'name', open: (page: Page) => new OpportunityPage(page) },
  { type: 'Account', nameField: 'name', open: (page: Page) => new AccountPage(page) },
  { type: 'Contact', nameField: 'lastName', open: (page: Page) => new ContactPage(page) },
] as const;

for (const { type, nameField, open } of salesPages) {
  test.describe(`ROLE-06: ${type}`, { tag: '@critical' }, () => {
    test(`ROLE-06.4: a Salesperson finds the ${type} records of their own team only`, async ({
      pageAs,
      createRecord,
      shared,
      uniqueName,
    }) => {
      const search = uniqueName('ROLE-06');
      const recordA = await createRecord(type, { [nameField]: `${search} A`, teamsIds: [shared.teamAId] });
      const recordB = await createRecord(type, { [nameField]: `${search} B`, teamsIds: [shared.teamBId] });

      // The same search as both Users, so each one shows that it finds the record the other must not see.
      for (const [user, record] of [
        ['salespersonA', recordA],
        ['salespersonB', recordB],
      ] as const) {
        const list = new ListPage(await pageAs(user), type);
        await list.goto();
        await list.search(search);
        await expect(list.listedNames).toHaveText([record.name]);
      }
    });

    test(`ROLE-06.5: the page of a teammate's ${type} has no Edit button`, async ({ pageAs, createRecord, shared }) => {
      const teamsIds = [shared.teamAId];
      const own = await createRecord(type, { teamsIds, assignedUserId: shared.users.salespersonA.id });
      const teammates = await createRecord(type, { teamsIds, assignedUserId: shared.users.salesManagerA.id });

      for (const { record, canEdit } of [
        { record: own, canEdit: true },
        { record: teammates, canEdit: false },
      ]) {
        const recordPage = open(await pageAs('salespersonA'));
        await recordPage.goto(record.id);
        await expect(recordPage.field('name')).toContainText(record.name);
        await recordPage.openRecordActions();
        await expect(recordPage.recordActions.getByText('Duplicate', { exact: true })).toBeVisible();
        await expect(recordPage.editButton).toBeVisible({ visible: canEdit });
      }
    });
  });
}

test.describe('ROLE-07: a disabled scope or no role', { tag: '@critical' }, () => {
  const users: { label: string; rolesIds: () => string[]; shownTab: string }[] = [
    { label: 'a role that disables accounts', rolesIds: () => [extraRoleId('accountDisabled')], shownTab: 'Contact' },
    { label: 'no role', rolesIds: () => [], shownTab: 'Home' },
  ];

  for (const { label, rolesIds, shownTab } of users) {
    test(`ROLE-07.2: with ${label}, there is no Accounts tab and a direct link shows an error page`, async ({
      createUser,
      pageAs,
      createRecord,
    }) => {
      const account = await createRecord('Account');
      const links = ['/#Account', `/#Account/view/${account.id}`, '/#Account/create'] as const;

      // The control: the same tab and links for a User whose role allows accounts.
      const allowedPage = await pageAs(await createUser({ rolesIds: [extraRoleId('accountFull')] }));
      const accountPage = new AccountPage(allowedPage);
      await expect(new Navigation(allowedPage).tab('Account')).toBeVisible();
      await allowedPage.goto(links[0]);
      await expect(accountPage.createButton).toBeVisible();
      await allowedPage.goto(links[1]);
      await expect(accountPage.field('name')).toContainText(account.name);
      await allowedPage.goto(links[2]);
      await expect(accountPage.saveButton).toBeVisible();

      const page = await pageAs(await createUser({ rolesIds: rolesIds() }));
      const navigation = new Navigation(page);
      await expect(navigation.tab(shownTab)).toBeVisible();
      await expect(navigation.tab('Account')).toHaveCount(0);

      for (const link of links) {
        // Each link loads the application anew, so that the page of the link before is gone.
        await page.goto('about:blank');
        await page.goto(link);
        await expect(navigation.notFoundMessage, link).toBeVisible();
        await expect(page.getByText(account.name)).toBeHidden();
      }
    });
  }
});
