import { expect, test } from '../../src/fixtures';
import { LeadPage } from '../../src/pages/lead-page';
import { ListPage } from '../../src/pages/list-page';
import { sessionFile } from '../../src/shared-state';

test.use({ storageState: sessionFile('salespersonA') });

const savedLeadUrl = /#Lead\/view\/\w+$/;

test('L2: create a lead in the UI', { tag: ['@smoke', '@critical'] }, async ({ page, uniqueName }) => {
  const leadPage = new LeadPage(page);
  const lastName = uniqueName('L2');
  const accountName = uniqueName('Account');
  const emailAddress = `${lastName.replaceAll(' ', '.').toLowerCase()}@example.com`;

  await new ListPage(page, 'Lead').goto();
  await leadPage.createButton.click();
  await leadPage.fillForm({
    firstName: 'Ada',
    lastName,
    accountName,
    emailAddress,
    phoneNumber: '+12015550123',
    title: 'Head of Sales',
    website: 'example.com/ada',
    addressStreet: '1 Main Street',
    addressCity: 'Springfield',
    addressState: 'Illinois',
    addressPostalCode: '62701',
    addressCountry: 'United States',
    source: 'Web Site',
    opportunityAmount: '12500',
    industry: 'Education',
    description: 'Met at a trade fair',
  });
  await leadPage.saveButton.click();
  await expect(page).toHaveURL(savedLeadUrl);

  // Load the lead again, so that the values come from EspoCRM and not from the form.
  await page.reload();
  const savedValues = {
    name: `Ada ${lastName}`,
    accountName,
    emailAddress,
    phoneNumber: '+1 201-555-0123 Mobile',
    title: 'Head of Sales',
    website: 'example.com/ada',
    address: '1 Main Street Springfield, Illinois 62701 United States',
    source: 'Web Site',
    opportunityAmount: '$12,500.00',
    industry: 'Education',
    description: 'Met at a trade fair',
  };
  for (const [field, value] of Object.entries(savedValues)) {
    await expect(leadPage.field(field), field).toHaveText(value, { useInnerText: true });
  }
});

test('L4: the form shows that the name is required and saves nothing', async ({ page, uniqueName }) => {
  const leadPage = new LeadPage(page);
  const lastName = uniqueName('L4');
  // Every request that could save something, whatever its address.
  const writeRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') {
      writeRequests.push(`${request.method()} ${request.url()} ${request.postData()}`);
    }
  });

  await new ListPage(page, 'Lead').goto();
  await leadPage.createButton.click();
  await leadPage.saveButton.click();
  await expect(leadPage.nameRequiredMessage).toBeVisible();

  // The same form is saved once it has a name, and only that attempt sent anything to save.
  await leadPage.fillForm({ lastName });
  await leadPage.saveButton.click();
  await expect(page).toHaveURL(savedLeadUrl);
  expect(writeRequests).toEqual([expect.stringMatching(new RegExp(`^POST .*/api/v1/Lead .*"${lastName}"`))]);
});
