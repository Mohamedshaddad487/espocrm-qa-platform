import { randomInt } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { expect } from '../../src/fixtures';
import {
  emailOfLength,
  emails,
  expectBadAddressRefused,
  expectInvalid,
  idsStarting,
  ok,
  phones,
  read,
  test,
} from './rest-support';

// Every request under test belongs to a regular User who may create, read and edit all leads.
const role = 'leadAndAccountEditor';

/** The IDs of the leads whose last name starts with `prefix`, to compare with those that must be saved. */
const idsNamed = (api: APIRequestContext, prefix: string) => idsStarting(api, 'Lead', 'lastName', prefix);

const newEmail = () => `lead.${randomSuffix()}@example.com`;

type Entry = { primary: boolean; optOut: boolean; invalid: boolean } & Record<string, unknown>;

/** The email addresses and phone numbers of a lead as EspoCRM reads them back. */
async function entries(client: APIRequestContext, path: string) {
  const record = await read(client, path);
  return { record, emails: record.emailAddressData as Entry[], phones: record.phoneNumberData as Entry[] };
}

/**
 * Sends each value on create and on update, and checks that both are refused with the rule. Returns the
 * leads named `name` and the lead at `path` from before and after, which must be equal.
 */
async function sendRefused(
  user: APIRequestContext,
  api: APIRequestContext,
  { path, name }: { path: string; name: string },
  refused: [data: Record<string, unknown>, field: string, rule: string][],
) {
  // EspoCRM keeps no order for the entries that are not primary, so they are compared sorted.
  const sorted = (list: unknown) => (list as object[]).map((entry) => JSON.stringify(entry)).sort();
  const snapshot = async () => {
    const lead = await read(api, path);
    const { emailAddressData, phoneNumberData } = lead;
    return {
      saved: await idsNamed(api, name),
      lead: { ...lead, emailAddressData: sorted(emailAddressData), phoneNumberData: sorted(phoneNumberData) },
    };
  };
  const before = await snapshot();
  for (const [data, field, rule] of refused) {
    await expectInvalid(await user.post('Lead', { data: { lastName: `${name} refused`, ...data } }), field, rule);
    await expectInvalid(await user.put(path, { data }), field, rule);
  }
  return { before, after: await snapshot() };
}

/** A lead with these values, as the control of a test and as the record of its refused updates. */
async function createLead(user: APIRequestContext, data: Record<string, unknown>) {
  const { id } = await ok(await user.post('Lead', { data }));
  return `Lead/${id}`;
}

const identifying = [
  { field: 'lastName', value: () => `LEAD-05 ${randomSuffix()}` },
  { field: 'firstName', value: () => `LEAD-05 ${randomSuffix()}` },
  { field: 'emailAddress', value: newEmail },
  { field: 'phoneNumber', value: uniquePhoneNumber },
  { field: 'accountName', value: () => `LEAD-05 ${randomSuffix()}` },
];

for (const { field, value } of identifying) {
  test(`LEAD-05.1: a lead with only ${field} is saved and takes its name from it`, async ({ actAs }) => {
    const { api: user } = await actAs(role);
    const sent = value();

    const path = await createLead(user, { [field]: sent });

    expect(await read(user, path)).toMatchObject({ [field]: sent, name: sent });
  });
}

test('LEAD-05.2: a new lead with other fields but no name, email, phone or account name is refused', async ({
  actAs,
  api,
}) => {
  const { api: user } = await actAs(role);
  // Marks the leads of this test: they have no name to find them by.
  const website = `${randomSuffix()}.example.com`;
  const data = {
    website,
    salutationName: 'Dr.',
    title: 'Head of Sales',
    addressCity: 'Oslo',
    source: 'Web Site',
    opportunityAmount: 100,
    description: 'Met at a trade fair',
  };
  const saved = () => idsStarting(api, 'Lead', 'website', website);

  await expectInvalid(await user.post('Lead', { data }), 'name', 'required');
  expect(await saved()).toEqual([]);

  // The same data with an account name.
  const { id } = await ok(await user.post('Lead', { data: { ...data, accountName: `LEAD-05 ${randomSuffix()}` } }));
  expect(await saved()).toEqual([id]);
});

test('LEAD-06.1: valid email addresses are saved, up to 254 characters', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(role);
  const plain = `lead.${randomSuffix()}+tag@mail.example.com`;
  const longest = emailOfLength(254);

  for (const [sent, saved] of [[` ${plain} `, plain], [longest, longest]]) {
    const path = await createLead(user, { lastName: uniqueName('LEAD-06'), emailAddress: sent });
    expect((await read(user, path)).emailAddress).toBe(saved);
  }
});

test('LEAD-06.2: invalid email addresses are refused and nothing changes', async ({ actAs, api, uniqueName }) => {
  const { api: user } = await actAs(role);
  const name = uniqueName('LEAD-06');
  const path = await createLead(user, { lastName: name, emailAddress: newEmail() });
  const invalid = [
    'plain',
    'a@',
    '@example.com',
    'a b@example.com',
    'a@@example.com',
    'a@example..com',
    'a@localhost',
    'a@example.com,b@example.com',
    emailOfLength(255),
  ];

  const { before, after } = await sendRefused(user, api, { path, name }, [
    ...invalid.map((emailAddress): [Record<string, unknown>, string, string] => [
      { emailAddress },
      'emailAddress',
      'emailAddress',
    ]),
    // A second address is checked too.
    [emails(newEmail(), 'plain'), 'emailAddress', 'emailAddress'],
  ]);
  expect(after).toEqual(before);
});

test('LEAD-07.1: an international number is saved without its spaces and punctuation', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs(role);
  const [spaced, dashed, bracketed] = [uniquePhoneNumber(), uniquePhoneNumber(), uniquePhoneNumber()];
  const german = `+49151234${randomInt(10_000, 100_000)}`;
  const parts = (number: string) => [number.slice(2, 5), number.slice(5, 8), number.slice(8)] as const;
  const written = [
    [`+1 ${parts(spaced).join(' ')}`, spaced],
    [`+1-${parts(dashed).join('-')}`, dashed],
    [`+1 (${parts(bracketed)[0]}) ${parts(bracketed)[1]}.${parts(bracketed)[2]}`, bracketed],
    [german, german],
  ];

  for (const [sent, saved] of written) {
    const path = await createLead(user, { lastName: uniqueName('LEAD-07'), phoneNumber: sent });
    expect((await read(user, path)).phoneNumber).toBe(saved);
  }
});

test('LEAD-07.2: numbers without +, 9 or 11 digits after +1, +1 alone, abc and a final x are refused', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs(role);
  const name = uniqueName('LEAD-07');
  // A number of the United States has 10 digits after +1: the control of the two lengths below.
  const number = uniquePhoneNumber();
  const path = await createLead(user, { lastName: name, phoneNumber: number });
  const invalid = [
    number.slice(1),
    `(${number.slice(2, 5)}) ${number.slice(5)}`,
    `00${number.slice(1)}`,
    number.slice(0, -1),
    `${number}0`,
    '+1',
    'abc',
    `${number.slice(0, -1)}x`,
  ];

  const { before, after } = await sendRefused(
    user,
    api,
    { path, name },
    invalid.map((phoneNumber) => [{ phoneNumber }, 'phoneNumber', 'valid']),
  );
  expect(after).toEqual(before);
});

/** The longest value of each field. */
const limits = {
  title: 100,
  accountName: 255,
  website: 255,
  addressStreet: 255,
  addressCity: 100,
  addressState: 100,
  addressCountry: 100,
  addressPostalCode: 40,
};

/** Two bytes for each character, to show that the limit counts characters. A website takes `a`. */
const ofLength = (field: string, length: number) =>
  field === 'website' ? `x.${'a'.repeat(length - 2)}` : 'é'.repeat(length);

test('LEAD-08.1: each field is saved in full at its limit', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(role);
  const longest = Object.fromEntries(
    Object.entries(limits).map(([field, length]) => [field, ofLength(field, length)]),
  );

  const path = await createLead(user, { lastName: uniqueName('LEAD-08'), ...longest });

  expect(await read(user, path)).toMatchObject(longest);
});

test('LEAD-08.2: one character past a limit is refused and nothing changes', async ({ actAs, api, uniqueName }) => {
  const { api: user } = await actAs(role);
  const name = uniqueName('LEAD-08');
  const path = await createLead(user, { lastName: name });

  const { before, after } = await sendRefused(
    user,
    api,
    { path, name },
    Object.entries(limits).map(([field, length]) => [{ [field]: ofLength(field, length + 1) }, field, 'maxLength']),
  );
  expect(after).toEqual(before);
});

// Refused for every list: unknown, the wrong letter case and not a text.
const lists = [
  { field: 'status', options: ['New', 'Assigned', 'In Process', 'Converted', 'Recycled', 'Dead'], refused: ['', null] },
  {
    field: 'source',
    options: ['', 'Call', 'Email', 'Existing Customer', 'Partner', 'Public Relations', 'Web Site', 'Campaign', 'Other'],
    refused: [],
  },
  { field: 'salutationName', options: ['', 'Mr.', 'Ms.', 'Mrs.', 'Dr.'], refused: [] },
  // Some of the many industries, and the empty value.
  { field: 'industry', options: ['', 'Advertising', 'Education', 'Wholesale'], refused: [] },
];

for (const { field, options, refused } of lists) {
  test(`LEAD-09.1: ${field} accepts its options and refuses other values`, async ({ actAs, api, uniqueName }) => {
    const { api: user } = await actAs(role);
    const name = uniqueName('LEAD-09');
    const path = await createLead(user, { lastName: name });

    // Backwards, so that each update changes the value.
    for (const option of [...options].reverse()) {
      await ok(await user.put(path, { data: { [field]: option } }));
      expect((await read(api, path))[field]).toBe(option);
    }

    const invalid = ['Nope', options[1]!.toLowerCase(), 5, ...refused];
    const { before, after } = await sendRefused(
      user,
      api,
      { path, name },
      invalid.map((value) => [{ [field]: value }, field, 'valid']),
    );
    expect(after).toEqual(before);
  });
}

test('LEAD-10.1: each email address and phone number keeps its flags, and can be removed', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs(role);
  const addresses = [newEmail(), newEmail(), newEmail()] as const;
  const numbers = [uniquePhoneNumber(), uniquePhoneNumber(), uniquePhoneNumber()] as const;
  const flags = [
    { primary: true, optOut: false, invalid: false },
    { primary: false, optOut: true, invalid: false },
    { primary: false, optOut: false, invalid: true },
  ];
  const emailAddressData = addresses.map((emailAddress, i) => ({ emailAddress, ...flags[i] }));
  const types = ['Mobile', 'Office', 'Home'];
  const phoneNumberData = numbers.map((phoneNumber, i) => ({ phoneNumber, type: types[i], ...flags[i] }));

  const path = await createLead(user, { lastName: uniqueName('LEAD-10'), emailAddressData, phoneNumberData });
  let saved = await entries(user, path);
  // EspoCRM puts the primary entry first and keeps no order for the others.
  for (const [list, sent] of [[saved.emails, emailAddressData], [saved.phones, phoneNumberData]] as const) {
    expect(list).toHaveLength(sent.length);
    expect(list[0]).toMatchObject(sent[0]!);
    expect(list).toEqual(expect.arrayContaining(sent.map((entry) => expect.objectContaining(entry))));
  }
  expect(saved.record).toMatchObject({ emailAddress: addresses[0], phoneNumber: numbers[0] });

  // Make the second the primary one and remove the third.
  const second = <T extends object>(list: T[]) => list.slice(0, 2).map((entry, i) => ({ ...entry, primary: i === 1 }));
  await ok(
    await user.put(path, {
      data: { emailAddressData: second(emailAddressData), phoneNumberData: second(phoneNumberData) },
    }),
  );
  saved = await entries(user, path);
  expect(saved.record).toMatchObject({ emailAddress: addresses[1], phoneNumber: numbers[1] });
  expect(saved.emails.map((e) => [e.emailAddress, e.primary, e.optOut])).toEqual([
    [addresses[1], true, true],
    [addresses[0], false, false],
  ]);
  expect(saved.phones.map((p) => [p.phoneNumber, p.primary, p.optOut])).toEqual([
    [numbers[1], true, true],
    [numbers[0], false, false],
  ]);
});

test('LEAD-10.2: one entry is primary when a request marks none or two', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(role);

  for (const primary of [false, true]) {
    const data = {
      lastName: uniqueName('LEAD-10'),
      emailAddressData: [{ emailAddress: newEmail(), primary }, { emailAddress: newEmail(), primary }],
      phoneNumberData: [
        { phoneNumber: uniquePhoneNumber(), type: 'Mobile', primary },
        { phoneNumber: uniquePhoneNumber(), type: 'Office', primary },
      ],
    };
    const saved = await entries(user, await createLead(user, data));

    for (const [list, attribute] of [[saved.emails, 'emailAddress'], [saved.phones, 'phoneNumber']] as const) {
      expect(list).toHaveLength(2);
      expect(list.filter((entry) => entry.primary)).toEqual([list[0]]);
      expect(saved.record[attribute]).toBe(list[0]![attribute]);
    }
  }
});

test('LEAD-10.3: a lead takes up to 10 addresses and numbers, and an invalid second one is refused', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs(role);
  const name = uniqueName('LEAD-10');
  const addresses = (n: number) => Array.from({ length: n }, newEmail);
  const numbers = (n: number) =>
    Array.from({ length: n }, (): [string, string] => [uniquePhoneNumber(), 'Office']);
  const path = await createLead(user, { lastName: name, ...emails(...addresses(10)), ...phones(...numbers(10)) });
  const saved = await entries(user, path);
  expect([saved.emails.length, saved.phones.length]).toEqual([10, 10]);

  const { before, after } = await sendRefused(user, api, { path, name }, [
    [emails(...addresses(11)), 'emailAddress', 'maxCount'],
    [phones(...numbers(11)), 'phoneNumber', 'maxCount'],
    [emails(...addresses(1), 'plain'), 'emailAddress', 'emailAddress'],
    [phones(...numbers(1), ['abc', 'Mobile']), 'phoneNumber', 'valid'],
    // Not one of the types of a phone number.
    [phones([uniquePhoneNumber(), 'Pager']), 'phoneNumber', 'valid'],
  ]);
  expect(after).toEqual(before);
});

test('LEAD-11.1: zero and decimal amounts are saved, in US dollars', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(role);
  const amounts = [
    { sent: { opportunityAmount: 0 }, saved: 0 },
    { sent: { opportunityAmount: 0.01 }, saved: 0.01 },
    { sent: { opportunityAmount: 1234.56, opportunityAmountCurrency: 'USD' }, saved: 1234.56 },
    // A number written as text.
    { sent: { opportunityAmount: '10.5' }, saved: 10.5 },
  ];

  for (const { sent, saved } of amounts) {
    const path = await createLead(user, { lastName: uniqueName('LEAD-11'), ...sent });
    expect(await read(user, path)).toMatchObject({ opportunityAmount: saved, opportunityAmountCurrency: 'USD' });
  }
});

test('LEAD-11.2: negative amounts, three texts and an unlisted currency are refused', async ({ actAs, api, uniqueName }) => {
  const { api: user } = await actAs(role);
  const name = uniqueName('LEAD-11');
  const path = await createLead(user, { lastName: name, opportunityAmount: 100 });
  const usd = (opportunityAmount: unknown) => ({ opportunityAmount, opportunityAmountCurrency: 'USD' });

  const { before, after } = await sendRefused(user, api, { path, name }, [
    [usd(-0.01), 'opportunityAmount', 'min'],
    [usd(-1), 'opportunityAmount', 'min'],
    [usd('abc'), 'opportunityAmount', 'valid'],
    [usd('12abc'), 'opportunityAmount', 'valid'],
    [usd('1,5'), 'opportunityAmount', 'valid'],
    // The currency list of a new instance holds only USD.
    [{ opportunityAmount: 100, opportunityAmountCurrency: 'EUR' }, 'opportunityAmount', 'validCurrency'],
  ]);
  expect(after).toEqual(before);
});

test('LEAD-12.1: Do Not Call, website, address and description are saved as sent', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs(role);
  const data = {
    doNotCall: true,
    website: 'https://example.com/path?a=1',
    addressStreet: '1 Main Street\nSecond floor',
    addressCity: 'Oslo',
    addressState: 'Viken',
    addressPostalCode: '0150',
    addressCountry: 'Norway',
    description: 'First line\n\nSecond line: <b>& "quotes" = é',
  };

  const path = await createLead(user, { lastName: uniqueName('LEAD-12'), ...data });
  expect(await read(user, path)).toMatchObject(data);

  await ok(await user.put(path, { data: { doNotCall: false } }));
  expect((await read(user, path)).doNotCall).toBe(false);
});

test('LEAD-12.2: an invalid website, or < > or = in a part of the address, is refused', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs(role);
  const name = uniqueName('LEAD-12');

  const { path, before: unchanged } = await expectBadAddressRefused(user, api, ['Lead', 'lastName', 'address'], name);
  expect(await idsNamed(api, name)).toEqual([unchanged.id]);
  expect(await read(api, path)).toEqual(unchanged);

  await ok(await user.put(path, { data: { website: 'example.com' } }));
  const { before, after } = await sendRefused(
    user,
    api,
    { path, name },
    ['notaurl', 'exa mple.com', 'http://'].map((website) => [{ website }, 'website', 'valid']),
  );
  expect(after).toEqual(before);
});
