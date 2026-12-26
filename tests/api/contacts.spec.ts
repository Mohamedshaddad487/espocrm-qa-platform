import type { APIRequestContext } from '@playwright/test';
import { expect } from '../../src/fixtures';
import { randomSuffix, uniquePhoneNumber } from '../../src/names';
import { emails, expectBadAddressRefused, expectInvalid, idsStarting, ok, phones, read, test, where, type Page } from './rest-support';

/** How many contacts have exactly this value. */
async function count(api: APIRequestContext, attribute: string, value: string): Promise<number> {
  return (await read<Page>(api, `Contact?${where('equals', attribute, value).toString()}`)).total;
}

/** The contacts whose last name starts with `prefix`, to compare with those that must have been saved. */
const idsNamed = (api: APIRequestContext, prefix: string) => idsStarting(api, 'Contact', 'lastName', prefix);

const newEmail = () => `con.${randomSuffix()}@example.com`;

type Entry = { primary: boolean; optOut: boolean; invalid: boolean } & Record<string, unknown>;

/** The email addresses and phone numbers of a contact as EspoCRM reads them back. */
async function entries(client: APIRequestContext, path: string) {
  const record = await read(client, path);
  return {
    record,
    emails: record.emailAddressData as Entry[],
    phones: record.phoneNumberData as Entry[],
  };
}

test('CON-01.1: a contact needs only a last name, and can be changed and deleted', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactFull');
  const lastName = uniqueName('CON-01');

  const { id } = await ok(await user.post('Contact', { data: { lastName } }));
  const path = `Contact/${id}`;
  expect(await read(user, path)).toMatchObject({ lastName, name: lastName });

  await ok(await user.put(path, { data: { lastName: `${lastName} changed` } }));
  expect(await read(user, path)).toMatchObject({ name: `${lastName} changed` });

  await ok(await user.delete(path));
  await expect(await user.get(path)).toHaveStatus(404);
});

test('CON-01.2: nothing else counts instead of the last name', async ({ actAs, api, createRecord, uniqueName }) => {
  const { api: user } = await actAs('contactEditorAccountReader');
  const account = await createRecord('Account');
  // Marks the contacts of this test, which would have no last name.
  const firstName = uniqueName('CON');
  const lastName = uniqueName('CON-01');
  const data = { firstName, emailAddress: newEmail(), phoneNumber: uniquePhoneNumber(), accountId: account.id };
  const refused: [Record<string, unknown>, string][] = [
    [{}, 'required'],
    [{ lastName: '' }, 'required'],
    [{ lastName: '   ' }, 'required'],
    [{ lastName: null }, 'required'],
    [{ lastName: `${lastName} <b>` }, 'pattern'],
    [{ lastName: `${lastName} a=b` }, 'pattern'],
  ];

  for (const [change, rule] of refused) {
    await expectInvalid(await user.post('Contact', { data: { ...data, ...change } }), 'lastName', rule);
  }
  expect(await count(api, 'firstName', firstName)).toBe(0);

  // The same data with a last name. The spaces around the name are cut off.
  const { id } = await ok(await user.post('Contact', { data: { ...data, lastName: `  ${lastName}  ` } }));
  expect(await count(api, 'firstName', firstName)).toBe(1);

  const path = `Contact/${id}`;
  const before = await read(api, path);
  expect(before.lastName).toBe(lastName);
  for (const [change, rule] of refused.slice(1)) {
    await expectInvalid(await user.put(path, { data: change }), 'lastName', rule);
  }
  expect(await read(api, path)).toEqual(before);
});

test('CON-01.3: a User who edits and deletes only their own contacts cannot change those of others', { tag: '@critical' }, async ({
  actAs,
  api,
  createRecord,
}) => {
  const { api: user, user: { id: userId } } = await actAs('contactChangesOwn');
  const other = await createRecord('Contact');
  const own = await createRecord('Contact', { assignedUserId: userId });
  const path = `Contact/${other.id}`;
  // The User may read the contact, so the refusals are about editing and deleting.
  await ok(await user.get(path));
  const before = await read(api, path);
  const data = { description: 'changed' };

  await expect(await user.put(path, { data })).toHaveStatus(403);
  await expect(await user.delete(path)).toHaveStatus(403);
  expect(await read(api, path)).toEqual(before);

  await ok(await user.put(`Contact/${own.id}`, { data }));
  await ok(await user.delete(`Contact/${own.id}`));
});

test('CON-02.1: first, middle and last name have at most 100 characters each', async ({ actAs, api }) => {
  const { api: user } = await actAs('contactEditor');
  // Two bytes each: the limit counts characters.
  const marker = `CON-02 ${randomSuffix()} `;
  const longest = marker + 'é'.repeat(100 - marker.length);
  const names = { firstName: 'é'.repeat(100), middleName: 'é'.repeat(100), lastName: longest };

  const { id } = await ok(await user.post('Contact', { data: names }));
  const path = `Contact/${id}`;
  const before = await read(api, path);
  expect(before).toMatchObject(names);

  for (const [field, value] of Object.entries(names)) {
    const data = { ...names, [field]: `${value}é` };
    await expectInvalid(await user.post('Contact', { data }), field, 'maxLength');
    await expectInvalid(await user.put(path, { data: { [field]: `${value}é` } }), field, 'maxLength');
  }
  expect(await idsNamed(api, marker)).toEqual([id]);
  expect(await read(api, path)).toEqual(before);
});

test('CON-02.2: the salutation is one of its options or empty', async ({ actAs, admin, api, uniqueName }) => {
  const { api: user } = await actAs('contactEditor');
  const key = 'entityDefs.Contact.fields.salutationName.options';
  const options = await read<string[]>(admin, `Metadata?key=${key}`);
  expect(options).toEqual(['', 'Mr.', 'Ms.', 'Mrs.', 'Dr.']);
  const lastName = uniqueName('CON-02');

  const { id } = await ok(await user.post('Contact', { data: { lastName } }));
  const path = `Contact/${id}`;
  for (const salutationName of [...options].reverse()) {
    await ok(await user.put(path, { data: { salutationName } }));
    expect((await read(api, path)).salutationName).toBe(salutationName);
  }

  const before = await read(api, path);
  // Unknown, the wrong letter case and not a text.
  for (const salutationName of ['Sir', 'mr.', 5]) {
    const data = { lastName: `${lastName} refused`, salutationName };
    await expectInvalid(await user.post('Contact', { data }), 'salutationName', 'valid');
    await expectInvalid(await user.put(path, { data: { salutationName } }), 'salutationName', 'valid');
  }
  expect(await idsNamed(api, lastName)).toEqual([id]);
  expect(await read(api, path)).toEqual(before);
});

test('CON-02.3: the name is the first and last name, without the salutation and the middle name', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const lastName = uniqueName('CON-02');
  const data = { salutationName: 'Dr.', firstName: 'Ada', middleName: 'Bea', lastName };

  const { id } = await ok(await user.post('Contact', { data }));
  const path = `Contact/${id}`;
  expect(await read(user, path)).toMatchObject({ ...data, name: `Ada ${lastName}` });

  await ok(await user.put(path, { data: { firstName: '' } }));
  expect((await read(user, path)).name).toBe(lastName);
});

test('CON-03.1: each email address and phone number keeps its flags, and can be removed', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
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

  const data = { lastName: uniqueName('CON-03'), emailAddressData, phoneNumberData };
  const { id } = await ok(await user.post('Contact', { data }));
  const path = `Contact/${id}`;
  let saved = await entries(user, path);
  // EspoCRM puts the primary entry first and keeps no order for the others.
  for (const [list, sent] of [[saved.emails, emailAddressData], [saved.phones, phoneNumberData]] as const) {
    expect(list).toHaveLength(sent.length);
    expect(list[0]).toMatchObject(sent[0]!);
    expect(list).toEqual(expect.arrayContaining(sent.map((entry) => expect.objectContaining(entry))));
  }
  expect(saved.record).toMatchObject({ emailAddress: addresses[0], phoneNumber: numbers[0] });

  // Make the second the primary one and remove the third.
  const second = <T extends object>(list: T[]) =>
    list.slice(0, 2).map((entry, i) => ({ ...entry, primary: i === 1 }));
  await ok(await user.put(path, {
    data: { emailAddressData: second(emailAddressData), phoneNumberData: second(phoneNumberData) },
  }));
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

  // Remove the primary one, and do not mark the one that is left: it takes over.
  await ok(await user.put(path, {
    data: {
      emailAddressData: [{ ...emailAddressData[0]!, primary: false }],
      phoneNumberData: [{ ...phoneNumberData[0]!, primary: false }],
    },
  }));
  saved = await entries(user, path);
  expect(saved.record).toMatchObject({ emailAddress: addresses[0], phoneNumber: numbers[0] });
  expect(saved.emails).toEqual([expect.objectContaining(emailAddressData[0]!)]);
  expect(saved.phones).toEqual([expect.objectContaining(phoneNumberData[0]!)]);

  await ok(await user.put(path, { data: { emailAddressData: [], phoneNumberData: [] } }));
  saved = await entries(user, path);
  expect(saved.record).toMatchObject({ emailAddress: null, phoneNumber: null });
  expect([saved.emails, saved.phones]).toEqual([[], []]);
});

test('CON-03.2: with no primary entry the first one is primary, with two the last one', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const [first, second] = [newEmail(), newEmail()];
  const [firstNumber, secondNumber] = [uniquePhoneNumber(), uniquePhoneNumber()];
  const marked = (primary: boolean) => ({
    emailAddressData: [first, second].map((emailAddress) => ({ emailAddress, primary })),
    phoneNumberData: [firstNumber, secondNumber].map((phoneNumber) => ({ phoneNumber, type: 'Mobile', primary })),
  });
  const primaryOf = async (path: string) => {
    const { record, emails: emailList, phones: phoneList } = await entries(user, path);
    // Exactly one of each is marked.
    expect([...emailList, ...phoneList].filter((entry) => entry.primary)).toHaveLength(2);
    return [record.emailAddress, record.phoneNumber];
  };

  // `other` is the entry that is not primary after the create, and `otherPair` its values.
  for (const [primary, expected, other, otherPair] of [
    [false, [first, firstNumber], 1, [second, secondNumber]],
    [true, [second, secondNumber], 0, [first, firstNumber]],
  ] as const) {
    const { id } = await ok(await user.post('Contact', {
      headers: { 'X-Skip-Duplicate-Check': 'true' },
      data: { lastName: uniqueName('CON-03'), ...marked(primary) },
    }));
    const path = `Contact/${id}`;
    expect(await primaryOf(path)).toEqual(expected);

    // The same in an update, after the other entry was the primary one.
    const swapped = {
      emailAddressData: [first, second].map((emailAddress, i) => ({ emailAddress, primary: i === other })),
      phoneNumberData: [firstNumber, secondNumber].map((phoneNumber, i) => ({
        phoneNumber,
        type: 'Mobile',
        primary: i === other,
      })),
    };
    await ok(await user.put(path, { data: swapped }));
    expect(await primaryOf(path)).toEqual(otherPair);
    await ok(await user.put(path, { data: marked(primary) }));
    // With none marked, the first of the list takes over again.
    expect(await primaryOf(path)).toEqual(expected);
  }
});

test('CON-03.3: a wrong entry or an eleventh one refuses the whole list', async ({ actAs, api, uniqueName }) => {
  const { api: user } = await actAs('contactEditor');
  const lastName = uniqueName('CON-03');
  const addresses = (n: number) => Array.from({ length: n }, newEmail);
  const numbers = (n: number) =>
    Array.from({ length: n }, (): [string, string] => [uniquePhoneNumber(), 'Office']);
  const create = (suffix: string, data: object) =>
    user.post('Contact', { data: { lastName: `${lastName} ${suffix}`, ...data } });

  const accepted = [
    (await ok(await create('emails', emails(...addresses(10))))).id,
    (await ok(await create('phones', phones(...numbers(10))))).id,
  ];
  const path = `Contact/${accepted[0]!}`;
  const before = await read(api, path);

  const refused: [object, string, string][] = [
    [emails(...addresses(1), 'plain'), 'emailAddress', 'emailAddress'],
    [emails(...addresses(11)), 'emailAddress', 'maxCount'],
    [phones(...numbers(1), ['abc', 'Mobile']), 'phoneNumber', 'valid'],
    [phones(...numbers(11)), 'phoneNumber', 'maxCount'],
  ];
  for (const [data, field, rule] of refused) {
    await expectInvalid(await create('refused', data), field, rule);
    await expectInvalid(await user.put(path, { data }), field, rule);
  }
  expect(await idsNamed(api, lastName)).toEqual(accepted.sort());
  expect(await read(api, path)).toEqual(before);
});

test('CON-03.4: a flag set on one contact shows on another with the same address and number', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const emailAddress = newEmail();
  const phoneNumber = uniquePhoneNumber();
  const lists = (flags: object) => ({
    emailAddressData: [{ emailAddress, primary: true, ...flags }],
    phoneNumberData: [{ phoneNumber, type: 'Mobile', primary: true, ...flags }],
  });
  const create = async () =>
    `Contact/${(await ok(await user.post('Contact', {
      headers: { 'X-Skip-Duplicate-Check': 'true' },
      data: { lastName: uniqueName('CON-03'), ...lists({}) },
    }))).id}`;
  const [one, other] = [await create(), await create()];
  const flagged = (value: boolean) => ({
    emailAddressIsOptedOut: value,
    emailAddressIsInvalid: value,
    phoneNumberIsOptedOut: value,
    phoneNumberIsInvalid: value,
  });
  expect(await read(user, other)).toMatchObject(flagged(false));

  await ok(await user.put(one, { data: lists({ optOut: true, invalid: true }) }));

  expect(await read(user, other)).toMatchObject(flagged(true));
});

const address = {
  addressStreet: '1 Main Street',
  addressCity: 'Oslo',
  addressState: 'Viken',
  addressCountry: 'Norway',
  addressPostalCode: '0150',
};

test('CON-04.1: address, Do Not Call and description are saved and changed', async ({ actAs, uniqueName }) => {
  const { api: user } = await actAs('contactEditor');
  const lastName = uniqueName('CON-04');
  // Longer than a plain text field: a description has no length limit.
  const description = `${'Text.\n'.repeat(2000)}end`;

  const { id } = await ok(await user.post('Contact', { data: { lastName, ...address, description } }));
  const path = `Contact/${id}`;
  expect(await read(user, path)).toMatchObject({ ...address, description, doNotCall: false });

  await ok(await user.put(path, { data: { doNotCall: true, description: '', addressCity: '' } }));
  // An emptied text is read back as null.
  expect(await read(user, path)).toMatchObject({
    ...address,
    addressCity: null,
    description: null,
    doNotCall: true,
  });

  await ok(await user.put(path, { data: { doNotCall: false } }));
  expect((await read(user, path)).doNotCall).toBe(false);
});

/** The longest value of each part of an address. */
const addressLimits = {
  addressStreet: 255,
  addressCity: 100,
  addressState: 100,
  addressCountry: 100,
  addressPostalCode: 40,
};

test('CON-04.2: each part of the address has a length limit', async ({ actAs, api, uniqueName }) => {
  const { api: user } = await actAs('contactEditor');
  const lastName = uniqueName('CON-04');
  const longest = Object.fromEntries(
    Object.entries(addressLimits).map(([field, length]) => [field, 'a'.repeat(length)]),
  );

  const { id } = await ok(await user.post('Contact', { data: { lastName, ...longest } }));
  const path = `Contact/${id}`;
  const before = await read(api, path);
  expect(before).toMatchObject(longest);

  for (const [field, length] of Object.entries(addressLimits)) {
    const tooLong = { [field]: 'a'.repeat(length + 1) };
    const data = { lastName: `${lastName} refused`, ...longest, ...tooLong };
    await expectInvalid(await user.post('Contact', { data }), field, 'maxLength');
    await expectInvalid(await user.put(path, { data: tooLong }), field, 'maxLength');
  }
  expect(await idsNamed(api, lastName)).toEqual([id]);
  expect(await read(api, path)).toEqual(before);
});

test('CON-04.6: a city, state, country or postal code with < > or = is refused', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const lastName = uniqueName('CON-04');

  const { path, before } = await expectBadAddressRefused(user, api, ['Contact', 'lastName', 'address'], lastName);

  expect(await idsNamed(api, lastName)).toEqual([before.id]);
  expect(await read(api, path)).toEqual(before);
});

type Names = { firstName: string; lastName: string; emailAddress: string };

/** A 409 that names exactly the contact with this ID, and nothing else. */
async function expectDuplicate(user: APIRequestContext, data: object, id: string): Promise<void> {
  const response = await user.post('Contact', { data });
  await expect(response).toHaveStatus(409);
  expect(response.headers()['x-status-reason']).toBe('duplicate');
  expect(await response.json()).toEqual([expect.objectContaining({ id })]);
}

test('CON-05.1: a contact with the first and last name of another is refused', { tag: '@critical' }, async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const firstName = uniqueName('CON');
  const lastName = uniqueName('CON-05');
  const { id } = await ok(await user.post('Contact', { data: { firstName, lastName } }));

  for (const same of [
    { firstName, lastName },
    { firstName: firstName.toUpperCase(), lastName: lastName.toUpperCase() },
    { firstName: ` ${firstName} `, lastName: ` ${lastName} ` },
    { firstName, lastName, salutationName: 'Dr.', middleName: 'Bea' },
  ]) {
    await expectDuplicate(user, same, id);
  }
  expect(await idsNamed(api, lastName)).toEqual([id]);

  // Only one of the two names is the same, or they are swapped.
  for (const data of [
    { firstName: `${firstName} other`, lastName },
    { firstName, lastName: `${lastName} other` },
    { firstName: lastName, lastName: firstName },
  ]) {
    await ok(await user.post('Contact', { data }));
  }
});

test('CON-05.2: without a first name, a contact matches only one that has none either', async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const lastName = uniqueName('CON-05');
  const named = await ok(await user.post('Contact', { data: { firstName: 'Ada', lastName } }));
  const { id } = await ok(await user.post('Contact', { data: { lastName } }));

  await expectDuplicate(user, { lastName }, id);

  expect(await idsNamed(api, lastName)).toEqual([named.id, id].sort());
});

test('CON-05.3: a contact with the email address of another is refused, one with its phone number is not', { tag: '@critical' }, async ({
  actAs,
  api,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const emailAddress = newEmail();
  const phoneNumber = uniquePhoneNumber();
  const second = `second.${emailAddress}`;
  const data = { lastName: uniqueName('CON-05'), ...emails(emailAddress, second), phoneNumber };
  const { id } = await ok(await user.post('Contact', { data }));
  const lastName = uniqueName('CON-05 other');

  for (const same of [
    { emailAddress },
    { emailAddress: emailAddress.toUpperCase() },
    emails(`first.${emailAddress}`, emailAddress),
    { emailAddress: second },
  ]) {
    await expectDuplicate(user, { lastName, ...same }, id);
  }
  expect(await idsNamed(api, lastName)).toEqual([]);

  const other = await ok(await user.post('Contact', {
    data: { lastName, emailAddress: `other.${emailAddress}`, phoneNumber },
  }));
  expect(await idsNamed(api, lastName)).toEqual([other.id]);
});

test('CON-05.4: an existing contact can be given the name and email address of another', async ({
  actAs,
  uniqueName,
}) => {
  const { api: user } = await actAs('contactEditor');
  const data = { firstName: 'Ada', lastName: uniqueName('CON-05'), emailAddress: newEmail() };
  await ok(await user.post('Contact', { data }));
  const { id } = await ok(await user.post('Contact', { data: { lastName: uniqueName('CON-05') } }));
  // Creating another contact with these values is refused.
  await expect(await user.post('Contact', { data })).toHaveStatus(409);

  await ok(await user.put(`Contact/${id}`, { data }));

  expect(await read(user, `Contact/${id}`)).toMatchObject(data);
});

/** The values of a new contact that match an existing one, and the last name it would have. */
const matching = [
  {
    same: 'name',
    values: (existing: Names) => ({ firstName: existing.firstName, lastName: existing.lastName }),
  },
  {
    same: 'email address',
    values: (existing: Names, lastName: string) => ({ lastName, emailAddress: existing.emailAddress }),
  },
];

for (const { same, values } of matching) {
  test(`CON-05.5: the ${same} of a contact that a User may not read is not reported`, { tag: '@critical' }, async ({
    actAs,
    api,
    createRecord,
    uniqueName,
  }) => {
    const { api: ownOnly } = await actAs('contactCreatorOwn');
    const { api: readsAll } = await actAs('contactEditor');
    const existing = { firstName: 'Ada', lastName: uniqueName('CON-05'), emailAddress: newEmail() };
    const { id } = await createRecord('Contact', existing);
    const data = values(existing, uniqueName('CON-05'));

    await expectDuplicate(readsAll, data, id);
    const before = await idsNamed(api, data.lastName);

    const saved = await ok(await ownOnly.post('Contact', { data }));
    expect(await idsNamed(api, data.lastName)).toEqual([...before, saved.id].sort());
  });
}
