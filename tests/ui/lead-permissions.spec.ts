import { expect, test } from '../../src/fixtures';
import { LeadPage } from '../../src/pages/lead-page';

test('P3: a Salesperson finds the leads of their own team only', { tag: '@critical' }, async ({
  pageAs,
  createRecord,
  shared,
  uniqueName,
}) => {
  const search = uniqueName('P3');
  const leadA = await createRecord('Lead', { lastName: `${search} A`, teamsIds: [shared.teamAId] });
  const leadB = await createRecord('Lead', { lastName: `${search} B`, teamsIds: [shared.teamBId] });

  // The same search as both Users, so each one shows that it finds the lead the other one must not see.
  for (const [user, ownLead] of [
    ['salespersonA', leadA],
    ['salespersonB', leadB],
  ] as const) {
    await test.step(`${user} finds only ${ownLead.name}`, async () => {
      const leadPage = new LeadPage(await pageAs(user));
      await leadPage.gotoList();
      await leadPage.search(search);
      await expect(leadPage.listedNames).toHaveText([ownLead.name]);
    });
  }
});

test.describe('P4: a Salesperson edits only the leads assigned to them', { tag: '@critical' }, () => {
  test('P4: the edit of their own lead is saved', async ({ pageAs, createRecord, shared, uniqueName }) => {
    const { id } = await createRecord('Lead', {
      teamsIds: [shared.teamAId],
      assignedUserId: shared.users.salespersonA.id,
    });
    const title = uniqueName('P4');
    const page = await pageAs('salespersonA');
    const leadPage = new LeadPage(page);

    await leadPage.goto(id);
    await leadPage.editButton.click();
    await leadPage.fillForm({ title });
    await leadPage.saveButton.click();
    await expect(leadPage.savedMessage).toBeVisible();

    // Load the lead again, so that the value comes from EspoCRM and not from the form.
    await page.reload();
    await expect(leadPage.field('title')).toHaveText(title);
  });

  test("P4: a teammate's lead has no Edit option", async ({ pageAs, createRecord, shared, uniqueName }) => {
    const search = uniqueName('P4');
    const teamsIds = [shared.teamAId];
    const ownLead = await createRecord('Lead', {
      lastName: `${search} own`,
      teamsIds,
      assignedUserId: shared.users.salespersonA.id,
    });
    const teammatesLead = await createRecord('Lead', {
      lastName: `${search} teammate`,
      teamsIds,
      assignedUserId: shared.users.salesManagerA.id,
    });

    for (const { lead, canEdit } of [
      { lead: ownLead, canEdit: true },
      { lead: teammatesLead, canEdit: false },
    ]) {
      await test.step(`${lead.name}: Edit is ${canEdit ? 'offered' : 'missing'}`, async () => {
        const leadPage = new LeadPage(await pageAs('salespersonA'));

        await leadPage.goto(lead.id);
        await expect(leadPage.field('name')).toHaveText(lead.name);
        await leadPage.openRecordActions();
        await expect(leadPage.recordActions.getByText('Duplicate', { exact: true })).toBeVisible();
        await expect(leadPage.editButton).toBeVisible({ visible: canEdit });

        await leadPage.gotoList();
        await leadPage.search(search);
        await expect(leadPage.listedNames).toHaveCount(2);
        await leadPage.openRowActions(lead.id);
        const rowActions = leadPage.rowActions(lead.id);
        await expect(rowActions.getByText('View', { exact: true })).toBeVisible();
        await expect(rowActions.getByText('Edit', { exact: true })).toBeVisible({ visible: canEdit });
      });
    }
  });
});

test.describe('P5: only the Sales Manager is offered to remove a lead', { tag: '@critical' }, () => {
  const users = [
    { user: 'salesManagerA', canRemove: true },
    { user: 'salespersonA', canRemove: false },
  ] as const;

  for (const { user, canRemove } of users) {
    const result = canRemove ? 'offered' : 'missing';

    test(`P5: Remove is ${result} on the page of a lead for ${user}`, async ({ pageAs, createRecord, shared }) => {
      const lead = await createRecord('Lead', {
        teamsIds: [shared.teamAId],
        assignedUserId: shared.users.salespersonA.id,
      });
      const leadPage = new LeadPage(await pageAs(user));

      await leadPage.goto(lead.id);
      await expect(leadPage.field('name')).toHaveText(lead.name);
      await leadPage.openRecordActions();
      await expect(leadPage.recordActions.getByText('Duplicate', { exact: true })).toBeVisible();
      await expect(leadPage.recordActions.getByText('Remove', { exact: true })).toBeVisible({
        visible: canRemove,
      });
    });

    test(`P5: Remove is ${result} in the lead list for ${user}`, async ({ pageAs, createRecord, shared }) => {
      const lead = await createRecord('Lead', {
        teamsIds: [shared.teamAId],
        assignedUserId: shared.users[user].id,
      });
      const leadPage = new LeadPage(await pageAs(user));

      await leadPage.gotoList();
      await leadPage.search(lead.name);
      await expect(leadPage.listedNames).toHaveText([lead.name]);

      await leadPage.openRowActions(lead.id);
      const rowActions = leadPage.rowActions(lead.id);
      await expect(rowActions.getByText('Edit', { exact: true })).toBeVisible();
      await expect(rowActions.getByText('Remove', { exact: true })).toBeVisible({ visible: canRemove });

      await leadPage.openBulkActions(lead.id);
      await expect(leadPage.bulkActions.getByText('Follow', { exact: true })).toBeVisible();
      await expect(leadPage.bulkActions.getByText('Remove', { exact: true })).toBeVisible({
        visible: canRemove,
      });
    });
  }
});
