import type { EspoRecord } from '../../src/api';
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
