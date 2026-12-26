import { expect, test } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { LeadPage } from '../../src/pages/lead-page';
import { writesOf } from '../../src/pages/record-page';
import { sessionFile } from '../../src/shared-state';
import { read } from '../api/rest-support';

test.use({ storageState: sessionFile('salespersonA') });

const savedLeadUrl = /#Lead\/view\/(\w+)$/;
const savedPath = (url: string) => `Lead/${savedLeadUrl.exec(url)![1]!}`;
const newEmail = () => `lead.${randomSuffix()}@example.com`;

test('LEAD-05.3: the form saves a lead with only an account name', async ({ page, api, uniqueName }) => {
  const leadPage = new LeadPage(page);
  const accountName = uniqueName('LEAD-05');
  await leadPage.gotoCreate();
  await leadPage.fillForm({ accountName });

  await leadPage.saveButton.click();

  await expect(page).toHaveURL(savedLeadUrl);
  await expect(leadPage.field('accountName')).toHaveText(accountName);
  expect(await read(api, savedPath(page.url()))).toMatchObject({ name: accountName, lastName: null });
});

// Each form refuses a value, sends nothing, and saves once the value is valid.
const refusedInForm = [
  {
    title: 'LEAD-06.3: the form refuses an invalid email address',
    field: 'emailAddress',
    invalid: () => 'plain',
    message: 'Email should be a valid email',
    valid: () => {
      const address = newEmail();
      return { entered: address, shown: address };
    },
  },
  {
    title: 'LEAD-07.3: the form refuses a short phone number',
    field: 'phoneNumber',
    invalid: () => '201555',
    message: 'Phone is invalid',
    valid: () => {
      // The form adds +1, the code of the country that it offers first.
      const digits = uniquePhoneNumber().slice(2);
      const shown = `+1 ${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)} Mobile`;
      return { entered: digits, shown };
    },
  },
  {
    title: 'LEAD-11.3: the form refuses a negative amount',
    field: 'opportunityAmount',
    invalid: () => '-1',
    message: "Opportunity Amount shouldn't be less than 0",
    valid: () => ({ entered: '1234.5', shown: '$1,234.50' }),
  },
] as const;

for (const { title, field, invalid, message, valid } of refusedInForm) {
  test(title, async ({ page, uniqueName }) => {
    const leadPage = new LeadPage(page);
    const writes = writesOf(page);
    await leadPage.gotoCreate();
    await leadPage.fillForm({ lastName: uniqueName('LEAD'), [field]: invalid() });

    await leadPage.saveButton.click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();

    const { entered, shown } = valid();
    const input = leadPage.field(field).locator('input:not([type="search"])').last();
    await input.clear();
    await leadPage.fillForm({ [field]: entered });
    await leadPage.saveButton.click();
    await expect(page).toHaveURL(savedLeadUrl);
    // Only the second attempt sent anything.
    expect(writes).toEqual(['POST /api/v1/Lead']);
    await page.reload();
    await expect(leadPage.field(field)).toHaveText(shown, { useInnerText: true });
  });
}

test('LEAD-09.2: the form offers the options of each list and saves the chosen ones', async ({
  page,
  admin,
  uniqueName,
}) => {
  const leadPage = new LeadPage(page);
  const industries = await read<string[]>(admin, 'Metadata?key=entityDefs.Account.fields.industry.options');
  const offered = {
    status: ['New', 'Assigned', 'In Process', 'Converted', 'Recycled', 'Dead'],
    // The empty option has no text.
    source: ['', 'Call', 'Email', 'Existing Customer', 'Partner', 'Public Relations', 'Web Site', 'Campaign', 'Other'],
    industry: [...industries].sort(),
    name: ['', 'Mr.', 'Ms.', 'Mrs.', 'Dr.'],
  };
  await leadPage.gotoCreate();
  const lastName = uniqueName('LEAD-09');
  await leadPage.fillForm({ lastName });

  for (const [field, options] of Object.entries(offered)) {
    await leadPage.field(field).locator('.selectize-input').click();
    const items = leadPage.field(field).locator('.option');
    await expect(items.first()).toBeVisible();
    expect((await items.allTextContents()).map((text) => text.trim()), field).toEqual(options);
    await leadPage.input('lastName').click();
  }

  await leadPage.chooseSalutation('Mrs.');
  await leadPage.fillForm({ status: 'In Process', source: 'Partner', industry: 'Education' });
  await leadPage.saveButton.click();
  await expect(page).toHaveURL(savedLeadUrl);
  await page.reload();
  await expect(leadPage.field('name')).toHaveText(`Mrs. ${lastName}`);
  await expect(leadPage.field('status')).toHaveText('In Process');
  await expect(leadPage.field('source')).toHaveText('Partner');
  await expect(leadPage.field('industry')).toHaveText('Education');
});

test('LEAD-10.4: choose the primary entry and the flags in the form, then remove an entry', async ({
  page,
  api,
  uniqueName,
}) => {
  const leadPage = new LeadPage(page);
  const [first, second] = [newEmail(), newEmail()];
  const [firstNumber, secondNumber] = [uniquePhoneNumber(), uniquePhoneNumber()];
  await leadPage.gotoCreate();
  await leadPage.fillForm({ lastName: uniqueName('LEAD-10'), emailAddress: first, phoneNumber: firstNumber });
  // EspoCRM allows another row once the current one has a value and has lost the focus.
  await leadPage.input('lastName').click();
  await leadPage.addRow('Email');
  await leadPage.emailRows.nth(1).locator('input.email-address').fill(second);
  await leadPage.addRow('Phone');
  await leadPage.phoneRows.nth(1).locator('input.phone-number').fill(secondNumber);
  for (const rows of [leadPage.emailRows, leadPage.phoneRows]) {
    await leadPage.rowButton(rows.nth(1), 'Primary').click();
    await leadPage.rowButton(rows.nth(0), 'Opted Out').click();
    await leadPage.rowButton(rows.nth(1), 'Invalid').click();
  }
  await leadPage.saveButton.click();
  await expect(page).toHaveURL(savedLeadUrl);
  const path = savedPath(page.url());

  const flags = (value: Record<string, unknown>) => expect.objectContaining(value);
  expect((await read(api, path)).emailAddressData).toEqual([
    flags({ emailAddress: second, primary: true, optOut: false, invalid: true }),
    flags({ emailAddress: first, primary: false, optOut: true, invalid: false }),
  ]);
  expect((await read(api, path)).phoneNumberData).toEqual([
    flags({ phoneNumber: secondNumber, primary: true, optOut: false, invalid: true }),
    flags({ phoneNumber: firstNumber, primary: false, optOut: true, invalid: false }),
  ]);
  await page.reload();
  const emailField = leadPage.field('emailAddress');
  await expect(emailField.getByTitle('Invalid')).toBeVisible();
  await expect(emailField.locator('.text-strikethrough')).toHaveText(first);
  const phoneField = leadPage.field('phoneNumber');
  await expect(phoneField.getByTitle('Invalid')).toBeVisible();
  await expect(phoneField.locator('.text-strikethrough')).toHaveCount(1);

  // Remove the primary entries: the others take over.
  await leadPage.editButton.click();
  await leadPage.rowButton(leadPage.emailRows.nth(0), 'Remove').click();
  await leadPage.rowButton(leadPage.phoneRows.nth(0), 'Remove').click();
  await leadPage.saveButton.click();
  await expect(leadPage.savedMessage).toBeVisible();
  await page.reload();
  await expect(emailField).toHaveText(first);
  expect(await read(api, path)).toMatchObject({ emailAddress: first, phoneNumber: firstNumber });
});

test('LEAD-12.3: the form saves website, address and description, and has no Do Not Call field', async ({
  page,
  api,
  uniqueName,
}) => {
  const leadPage = new LeadPage(page);
  await leadPage.gotoCreate();
  await leadPage.fillForm({
    lastName: uniqueName('LEAD-12'),
    website: 'https://example.com/path?a=1',
    addressStreet: '1 Main Street',
    addressCity: 'Oslo',
    addressState: 'Viken',
    addressPostalCode: '0150',
    addressCountry: 'Norway',
    description: 'First line\nSecond line',
  });
  await expect(leadPage.field('doNotCall')).toHaveCount(0);
  await leadPage.saveButton.click();
  await expect(page).toHaveURL(savedLeadUrl);
  const path = savedPath(page.url());
  await page.reload();

  // The form removes the protocol of a website: the lead definition sets `strip` for the field.
  await expect(leadPage.field('website')).toHaveText('example.com/path?a=1');
  await expect(leadPage.field('address')).toHaveText('1 Main Street Oslo, Viken 0150 Norway', { useInnerText: true });
  await expect(leadPage.field('description')).toHaveText('First line Second line', { useInnerText: true });
  await expect(leadPage.field('doNotCall')).toHaveCount(0);
  expect(await read(api, path)).toMatchObject({
    website: 'example.com/path?a=1',
    doNotCall: false,
    description: 'First line\nSecond line',
  });
});
