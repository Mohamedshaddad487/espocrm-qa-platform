import type { Page } from '@playwright/test';
import { readJson, type EspoRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';
import { LeadConversionPage } from '../../src/pages/lead-conversion-page';
import { LeadPage } from '../../src/pages/lead-page';
import { sessionFile } from '../../src/shared-state';

test.use({ storageState: sessionFile('salespersonA') });

test('C1: convert a lead to an account, a contact and an opportunity', { tag: ['@smoke', '@critical'] }, async ({
  page,
  api,
  shared,
  createRecord,
  uniqueName,
}) => {
  const leadPage = new LeadPage(page);
  const conversionPage = new LeadConversionPage(page);
  const accountName = uniqueName('C1 account');
  const opportunityName = uniqueName('C1 opportunity');
  const lead = await createRecord('Lead', {
    firstName: 'Ada',
    accountName,
    teamsIds: [shared.teamAId],
    assignedUserId: shared.users.salespersonA.id,
  });
  const readRecord = async (entityType: string, id: unknown) => {
    const response = await api.get(`${entityType}/${String(id)}`);
    await expect(response).toHaveStatus(200);
    return (await response.json()) as EspoRecord;
  };

  await leadPage.goto(lead.id);
  await leadPage.convertButton.click();
  await conversionPage.select('Account');
  await conversionPage.select('Contact');
  await conversionPage.select('Opportunity');
  await conversionPage.fillOpportunity({ name: opportunityName, amount: '12500', closeDate: '2030-01-31' });
  await conversionPage.convertButton.click();
  // Back on the page of the lead, which opens once EspoCRM has answered.
  await expect(leadPage.field('status')).toHaveText('Converted');

  const converted = await readRecord('Lead', lead.id);
  expect(converted.status).toBe('Converted');
  // The names show that the lead points to the records of this conversion.
  const account = await readRecord('Account', converted.createdAccountId);
  expect(account.name).toBe(accountName);
  const contact = await readRecord('Contact', converted.createdContactId);
  expect(contact).toMatchObject({ name: lead.name, accountId: account.id });
  const opportunity = await readRecord('Opportunity', converted.createdOpportunityId);
  expect(opportunity).toMatchObject({
    name: opportunityName,
    amount: 12500,
    closeDate: '2030-01-31',
    accountId: account.id,
    contactsIds: [contact.id],
  });
});

test('M4: a second form of a converted lead warns, and Cancel changes nothing', async ({
  page,
  context,
  api,
  shared,
  createRecord,
  uniqueName,
}) => {
  // Two forms and up to eight page loads.
  test.setTimeout(60_000);
  const accountName = uniqueName('M4 account');
  const opportunityName = uniqueName('M4 opportunity');
  const lead = await createRecord('Lead', {
    firstName: 'Ada',
    accountName,
    teamsIds: [shared.teamAId],
    assignedUserId: shared.users.salespersonA.id,
  });
  const readRecord = async (entityType: string, id: unknown) =>
    readJson<EspoRecord>(await api.get(`${entityType}/${String(id)}`));
  /** The IDs of all records with this name. A second conversion would add one. */
  const idsByName = async (entityType: string, name: string) => {
    const where = { 'where[0][type]': 'equals', 'where[0][attribute]': 'name', 'where[0][value]': name };
    const { list } = await readJson<{ list: EspoRecord[] }>(await api.get(entityType, { params: where }));
    return list.map(({ id }) => id);
  };

  const openForm = async (tab: Page) => {
    const leadPage = new LeadPage(tab);
    const form = new LeadConversionPage(tab);
    await leadPage.goto(lead.id);
    await leadPage.convertButton.click();
    // Drawn from the lead as it is now, so before the conversion in the other tab.
    await expect(form.checkbox('Opportunity')).toBeVisible();
    return { leadPage, form };
  };
  const convert = async (form: LeadConversionPage) => {
    await form.select('Account');
    await form.select('Contact');
    await form.select('Opportunity');
    await form.fillOpportunity({ name: opportunityName, amount: '12500', closeDate: '2030-01-31' });
    await form.convertButton.click();
  };
  const first = await openForm(page);
  const second = await openForm(await context.newPage());

  await convert(first.form);
  await expect(first.leadPage.field('status')).toHaveText('Converted');
  const converted = await readRecord('Lead', lead.id);
  const account = await readRecord('Account', converted.createdAccountId);
  const contact = await readRecord('Contact', converted.createdContactId);
  const opportunity = await readRecord('Opportunity', converted.createdOpportunityId);
  const expectConvertedPage = async (leadPage: LeadPage) => {
    await expect(leadPage.field('status')).toHaveText('Converted');
    const links = leadPage.convertedTo.getByRole('link');
    await expect(links).toHaveText([accountName, lead.name, opportunityName]);
    await expect(links.nth(0)).toHaveAttribute('href', `#Account/view/${account.id}`);
    await expect(links.nth(1)).toHaveAttribute('href', `#Contact/view/${contact.id}`);
    await expect(links.nth(2)).toHaveAttribute('href', `#Opportunity/view/${opportunity.id}`);
    // The buttons are drawn, and Convert is not one of them.
    await expect(leadPage.editButton).toBeVisible();
    await expect(leadPage.convertButton).toBeHidden();
  };
  await expectConvertedPage(first.leadPage);

  await convert(second.form);
  const warning = second.form.duplicateWarning;
  await expect(warning).toBeVisible();
  const duplicates = warning.locator('td').getByRole('link');
  await expect(duplicates).toHaveCount(2);
  await expect(duplicates.and(warning.locator(`[href="#Account/view/${account.id}"]`))).toHaveText(accountName);
  await expect(duplicates.and(warning.locator(`[href="#Contact/view/${contact.id}"]`))).toHaveText(lead.name);
  await warning.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(warning).toBeHidden();

  await second.leadPage.goto(lead.id);
  await expectConvertedPage(second.leadPage);
  expect(await readRecord('Lead', lead.id)).toEqual(converted);
  expect(await readRecord('Account', account.id)).toEqual(account);
  expect(await readRecord('Contact', contact.id)).toEqual(contact);
  expect(await readRecord('Opportunity', opportunity.id)).toEqual(opportunity);
  expect(await idsByName('Account', accountName)).toEqual([account.id]);
  expect(await idsByName('Contact', lead.name)).toEqual([contact.id]);
  expect(await idsByName('Opportunity', opportunityName)).toEqual([opportunity.id]);
});
