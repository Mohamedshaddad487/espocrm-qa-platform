import type { APIRequestContext, APIResponse } from '@playwright/test';
import { validationFailure } from '../../src/api';
import { expect } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { ok, read, test, where, type Page } from './rest-support';

/** How many accounts have exactly this value. */
async function count(api: APIRequestContext, attribute: string, value: string): Promise<number> {
  const query = where('equals', attribute, value).toString();
  return (await read<Page>(api, `Account?${query}`)).total;
}

/** The accounts whose name starts with `prefix`, to compare with those that must have been saved. */
async function idsNamed(api: APIRequestContext, prefix: string): Promise<string[]> {
  const query = where('startsWith', 'name', prefix).toString();
  return (await read<Page>(api, `Account?${query}&maxSize=50`)).list.map(({ id }) => id).sort();
}

/** A 400 that names the field and the broken rule. */
async function expectInvalid(response: APIResponse, field: string, rule: string): Promise<void> {
  await expect(response).toHaveStatus(400);
  expect(await response.json()).toMatchObject(validationFailure(field, rule));
}

const emails = (...list: string[]) => ({
  emailAddressData: list.map((emailAddress, i) => ({ emailAddress, primary: i === 0 })),
});
const phones = (...list: [string, string][]) => ({
  phoneNumberData: list.map(([phoneNumber, type], i) => ({ phoneNumber, type, primary: i === 0 })),
});

/** An address of exactly `length` characters, built from labels that are not too long by themselves. */
function emailOfLength(length: number): string {
  const start = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${randomSuffix()}`;
  return `${start}${'d'.repeat(length - start.length - '.com'.length)}.com`;
}

test('ACC-01.1: an account needs only a name, and can be changed and deleted', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountFull');
  const name = uniqueName('ACC-01');

  const { id } = await ok(await user.post('Account', { data: { name } }));
  const path = `Account/${id}`;
  expect(await read(user, path)).toMatchObject({ name });

  await ok(await user.put(path, { data: { name: `${name} changed` } }));
  expect(await read(user, path)).toMatchObject({ name: `${name} changed` });

  await ok(await user.delete(path));
  await expect(await user.get(path)).toHaveStatus(404);
});

test('ACC-01.2: an account without a name, or with < > or = in it, is refused', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountEditor');
  // Marks the accounts of this test, also those that would have no name.
  const sicCode = uniqueName('ACC');
  const name = uniqueName('ACC-01');
  const refused: [Record<string, unknown>, string][] = [
    [{}, 'required'],
    [{ name: '' }, 'required'],
    [{ name: '   ' }, 'required'],
    [{ name: null }, 'required'],
    [{ name: `${name} <b>` }, 'pattern'],
    [{ name: `${name} a=b` }, 'pattern'],
  ];

  for (const [data, rule] of refused) {
    await expectInvalid(await user.post('Account', { data: { sicCode, ...data } }), 'name', rule);
  }
  expect(await count(api, 'sicCode', sicCode)).toBe(0);

  const { id } = await ok(await user.post('Account', { data: { sicCode, name: `  ${name}  ` } }));
  expect(await count(api, 'sicCode', sicCode)).toBe(1);

  const path = `Account/${id}`;
  const before = await read(api, path);
  expect(before.name).toBe(name);
  for (const [data, rule] of refused.slice(1)) {
    await expectInvalid(await user.put(path, { data }), 'name', rule);
  }
  expect(await read(api, path)).toEqual(before);
});

test('ACC-01.3: a User who edits and deletes only their own accounts cannot change those of others', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
}) => {
  const { api: user, user: { id: userId } } = await actAs('accountChangesOwn');
  const other = await createRecord('Account');
  const own = await createRecord('Account', { assignedUserId: userId });
  const path = `Account/${other.id}`;
  // The User may read the account, so the refusals are about editing and deleting.
  await ok(await user.get(path));
  const before = await read(api, path);
  const data = { description: 'changed' };

  await expect(await user.put(path, { data })).toHaveStatus(403);
  await expect(await user.delete(path)).toHaveStatus(403);
  expect(await read(api, path)).toEqual(before);

  await ok(await user.put(`Account/${own.id}`, { data }));
  await ok(await user.delete(`Account/${own.id}`));
});

test('ACC-02.1: a name of 249 characters is saved and one of 250 is refused', async ({
  actAs,
  api,
}) => {
  const { api: user } = await actAs('accountEditor');
  // Two bytes each: the limit counts characters.
  const marker = `ACC-02 ${randomSuffix()} `;
  const longest = marker + 'é'.repeat(249 - marker.length);

  const { id } = await ok(await user.post('Account', { data: { name: longest } }));
  const path = `Account/${id}`;
  expect((await read(api, path)).name).toBe(longest);

  await expectInvalid(await user.post('Account', { data: { name: `${longest}x` } }), 'name', 'maxLength');
  const query = where('startsWith', 'name', marker).toString();
  expect((await read<Page>(api, `Account?${query}`)).total).toBe(1);

  const before = await read(api, path);
  await expectInvalid(await user.put(path, { data: { name: `${longest}x` } }), 'name', 'maxLength');
  expect(await read(api, path)).toEqual(before);
});

for (const [field, option] of [
  ['type', 'Customer'],
  ['industry', 'Banking'],
] as const) {
  test(`ACC-03.1: ${field} accepts only its options`, async ({ actAs, api, uniqueName }) => {
    const { api: user } = await actAs('accountEditor');
    const name = uniqueName('ACC-03');
    const { id } = await ok(await user.post('Account', { data: { name, [field]: option } }));
    const path = `Account/${id}`;
    const before = await read(api, path);
    expect(before[field]).toBe(option);

    // Unknown, the wrong letter case and not a text.
    for (const value of ['Nope', option.toLowerCase(), 5]) {
      const data = { name: `${name} refused`, [field]: value };
      await expectInvalid(await user.post('Account', { data }), field, 'valid');
      await expectInvalid(await user.put(path, { data: { [field]: value } }), field, 'valid');
    }
    expect(await read(api, path)).toEqual(before);
    expect(await idsNamed(api, name)).toEqual([id]);

    // The empty option.
    await ok(await user.put(path, { data: { [field]: '' } }));
    expect((await read(api, path))[field]).toBe('');
  });
}

test('ACC-03.2: a SIC code of 40 characters is saved and one of 41 is refused', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountEditor');
  const name = uniqueName('ACC-03');
  const longest = '1'.repeat(40);
  const { id } = await ok(await user.post('Account', { data: { name, sicCode: longest } }));
  const path = `Account/${id}`;
  const before = await read(api, path);
  expect(before.sicCode).toBe(longest);

  const data = { name: `${name} refused`, sicCode: `${longest}1` };
  await expectInvalid(await user.post('Account', { data }), 'sicCode', 'maxLength');
  expect(await idsNamed(api, name)).toEqual([id]);
  await expectInvalid(await user.put(path, { data: { sicCode: data.sicCode } }), 'sicCode', 'maxLength');
  expect(await read(api, path)).toEqual(before);
});

const contactData: {
  title: string;
  field: 'website' | 'emailAddress' | 'phoneNumber';
  valid: () => [sent: string, saved: string][];
  invalid: () => [value: string, rule: string][];
}[] = [
  {
    title: 'ACC-04.1: website accepts valid values and refuses the others',
    field: 'website',
    valid: () => [
      ['example.com', 'example.com'],
      [' https://example.com/a?b=1 ', 'https://example.com/a?b=1'],
      [`x.${'a'.repeat(253)}`, `x.${'a'.repeat(253)}`],
    ],
    invalid: () => [
      ['notaurl', 'valid'],
      ['exa mple.com', 'valid'],
      ['http://', 'valid'],
      [`x.${'a'.repeat(254)}`, 'maxLength'],
    ],
  },
  {
    title: 'ACC-04.2: emailAddress accepts valid values and refuses the others',
    field: 'emailAddress',
    valid: () => {
      const plain = `acc.${randomSuffix()}+tag@example.com`;
      const longest = emailOfLength(254);
      return [
        [` ${plain} `, plain],
        [longest, longest],
      ];
    },
    invalid: () => [
      ['plain', 'emailAddress'],
      ['a@', 'emailAddress'],
      ['@example.com', 'emailAddress'],
      ['a b@example.com', 'emailAddress'],
      ['a@localhost', 'emailAddress'],
      [emailOfLength(255), 'emailAddress'],
    ],
  },
  {
    title: 'ACC-04.3: phoneNumber accepts valid values and refuses the others',
    field: 'phoneNumber',
    valid: () => {
      const [plain, other] = [uniquePhoneNumber(), uniquePhoneNumber()];
      const spaced = `+1 ${other.slice(2, 5)}-${other.slice(5, 8)}-${other.slice(8)}`;
      return [
        [plain, plain],
        [spaced, other],
      ];
    },
    invalid: () => [
      ['12015550123', 'valid'],
      ['(201) 555-0123', 'valid'],
      ['+1201555012x', 'valid'],
      ['+1', 'valid'],
    ],
  },
];

for (const { title, field, valid, invalid } of contactData) {
  test(title, async ({
    actAs,
    api,
    uniqueName,
  }) => {
    const { api: user } = await actAs('accountEditor');
    const name = uniqueName('ACC-04');
    const accepted: string[] = [];
    let path = '';
    for (const [sent, saved] of valid()) {
      const data = { name: `${name} ${randomSuffix()}`, [field]: sent };
      const { id } = await ok(await user.post('Account', { data }));
      accepted.push(id);
      path = `Account/${id}`;
      expect((await read(api, path))[field]).toBe(saved);
    }
    const before = await read(api, path);

    for (const [value, rule] of invalid()) {
      const data = { name: `${name} refused`, [field]: value };
      await expectInvalid(await user.post('Account', { data }), field, rule);
      await expectInvalid(await user.put(path, { data: { [field]: value } }), field, rule);
    }
    expect(await idsNamed(api, name)).toEqual(accepted.sort());
    expect(await read(api, path)).toEqual(before);
  });
}

test('ACC-04.4: every entry of a list of email addresses or phone numbers is checked', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountEditor');
  const name = uniqueName('ACC-04');
  const addresses = (n: number) => Array.from({ length: n }, () => `acc.${randomSuffix()}@example.com`);
  const numbers = (n: number) =>
    Array.from({ length: n }, (): [string, string] => [uniquePhoneNumber(), 'Office']);
  const create = (suffix: string, data: object) =>
    user.post('Account', { data: { name: `${name} ${suffix}`, ...data } });

  const accepted = [
    (await ok(await create('emails', emails(...addresses(10))))).id,
    (await ok(await create('phones', phones(...numbers(10))))).id,
  ];

  const refused: [object, string, string][] = [
    [emails(...addresses(1), 'plain'), 'emailAddress', 'emailAddress'],
    [emails(...addresses(11)), 'emailAddress', 'maxCount'],
    [phones(...numbers(1), ['abc', 'Mobile']), 'phoneNumber', 'valid'],
    [phones([uniquePhoneNumber(), 'Home']), 'phoneNumber', 'valid'],
    [phones(...numbers(11)), 'phoneNumber', 'maxCount'],
  ];
  for (const [data, field, rule] of refused) {
    await expectInvalid(await create('refused', data), field, rule);
  }
  expect(await idsNamed(api, name)).toEqual(accepted.sort());
});

/** The longest value of each part of an address. */
const addressLimits = { Street: 255, City: 100, State: 100, Country: 100, PostalCode: 40 };

for (const kind of ['billing', 'shipping']) {
  test(`ACC-05.6: each part of the ${kind} address has a length limit`, async ({ actAs, api, uniqueName }) => {
    const { api: user } = await actAs('accountEditor');
    const name = uniqueName('ACC-05');
    const limits = Object.entries(addressLimits).map(([part, length]) => [`${kind}Address${part}`, length] as const);
    const longest = Object.fromEntries(limits.map(([field, length]) => [field, 'a'.repeat(length)]));

    const { id } = await ok(await user.post('Account', { data: { name, ...longest } }));
    const path = `Account/${id}`;
    const before = await read(api, path);
    expect(before).toMatchObject(longest);

    for (const [field, length] of limits) {
      const tooLong = { [field]: 'a'.repeat(length + 1) };
      const data = { name: `${name} refused`, ...longest, ...tooLong };
      await expectInvalid(await user.post('Account', { data }), field, 'maxLength');
      await expectInvalid(await user.put(path, { data: tooLong }), field, 'maxLength');
    }
    expect(await idsNamed(api, name)).toEqual([id]);
    expect(await read(api, path)).toEqual(before);
  });
}

test('ACC-06.1: an account with the name of another is refused', { tag: '@critical' }, async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountEditor');
  const name = uniqueName('ACC-06 Duplicate');
  const { id } = await ok(await user.post('Account', { data: { name } }));

  for (const same of [name, name.toUpperCase(), ` ${name} `]) {
    const response = await user.post('Account', { data: { name: same } });
    await expect(response).toHaveStatus(409);
    expect(response.headers()['x-status-reason']).toBe('duplicate');
    expect(await response.json()).toEqual([expect.objectContaining({ id, name })]);
  }
  expect(await count(api, 'name', name)).toBe(1);

  await ok(await user.post('Account', { data: { name: `${name} other` } }));
});

test('ACC-06.2: an account with the email address of another is refused', { tag: '@critical' }, async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountEditor');
  const email = `acc.${randomSuffix()}@example.com`;
  const { id } = await ok(await user.post('Account', { data: { name: uniqueName('ACC-06'), emailAddress: email } }));
  const name = uniqueName('ACC-06 other');

  for (const data of [
    { emailAddress: email },
    { emailAddress: email.toUpperCase() },
    emails(`first.${email}`, email),
  ]) {
    const response = await user.post('Account', { data: { name, ...data } });
    await expect(response).toHaveStatus(409);
    expect(await response.json()).toEqual([expect.objectContaining({ id })]);
  }
  expect(await idsNamed(api, name)).toEqual([]);

  const other = await ok(await user.post('Account', { data: { name, emailAddress: `other.${email}` } }));
  expect(await idsNamed(api, name)).toEqual([other.id]);
});

test('ACC-06.3: the same phone number or website is not a duplicate', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs('accountEditor');
  const shared = {
    phoneNumber: uniquePhoneNumber(),
    website: `${randomSuffix()}.example.com`,
  };
  const first = await ok(await user.post('Account', { data: { name: uniqueName('ACC-06'), ...shared } }));

  const response = await user.post('Account', { data: { name: uniqueName('ACC-06'), ...shared } });

  await expect(response).toHaveStatus(200);
  const second = (await response.json()) as { id: string };
  for (const { id } of [first, second]) expect(await read(user, `Account/${id}`)).toMatchObject(shared);
});

test('ACC-06.4: an existing account can be given the name and email address of another', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('accountEditor');
  const data = { name: uniqueName('ACC-06'), emailAddress: `acc.${randomSuffix()}@example.com` };
  await ok(await user.post('Account', { data }));
  const { id } = await ok(await user.post('Account', { data: { name: uniqueName('ACC-06') } }));
  // Creating another account with these values is refused.
  await expect(await user.post('Account', { data })).toHaveStatus(409);

  await ok(await user.put(`Account/${id}`, { data }));

  expect(await read(user, `Account/${id}`)).toMatchObject(data);
});

test('ACC-06.5: the email address of an account that a User may not read is not reported', { tag: '@critical' }, async ({
  actAs,
  createRecord,
  uniqueName,
}) => {
  const { api: ownOnly } = await actAs('accountCreatorOwn');
  const { api: readsAll } = await actAs('accountEditor');
  const emailAddress = `acc.${randomSuffix()}@example.com`;
  const { id } = await createRecord('Account', { emailAddress });
  const data = { name: uniqueName('ACC-06'), emailAddress };

  const refused = await readsAll.post('Account', { data });
  await expect(refused).toHaveStatus(409);
  expect(await refused.json()).toEqual([expect.objectContaining({ id })]);

  await ok(await ownOnly.post('Account', { data }));
});
