import type { APIResponse } from '@playwright/test';
import { logInStatus } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { UserPage } from '../../src/pages/user-page';
import { readSettings } from '../../src/settings';

// Create the Users before a rule is on: it would count for `env.userPassword` too.

async function expectWeak(response: APIResponse): Promise<void> {
  await expect(response).toHaveStatus(403);
  // The status alone could also be about a wrong current password.
  expect(response.headers()['x-status-reason']).toBe('Password is weak.');
}

async function expectOldPassword({ userName, portalId }: TestUser, refused: string): Promise<void> {
  expect(await logInStatus(userName, refused, portalId), 'login with the refused password').toBe(401);
  expect(await logInStatus(userName, env.userPassword, portalId), 'login with the old password').toBe(200);
}

// Each refused password differs from the accepted one in the rule only.
for (const { rule, setting, below, atLimit } of [
  { rule: '10 characters', setting: { passwordStrengthLength: 10 }, below: 'abcdefghi', atLimit: 'abcdefghij' },
  { rule: '3 letters', setting: { passwordStrengthLetterCount: 3 }, below: 'ab34567890', atLimit: 'abc4567890' },
  { rule: '3 digits', setting: { passwordStrengthNumberCount: 3 }, below: 'abcdefgh12', atLimit: 'abcdefg123' },
  { rule: 'a capital letter', setting: { passwordStrengthBothCases: true }, below: 'abcdefghij', atLimit: 'Abcdefghij' },
  { rule: 'a small letter', setting: { passwordStrengthBothCases: true }, below: 'ABCDEFGHIJ', atLimit: 'aBCDEFGHIJ' },
  {
    rule: '2 special characters',
    setting: { passwordStrengthSpecialCharacterCount: 2 },
    below: 'abcdefghi!',
    atLimit: 'abcdefgh?!',
  },
]) {
  test(`AUTH-13.1: a password needs ${rule} when the rule is on`, async ({ admin, apiAs, createUser }) => {
    const user = await createUser();
    const api = await apiAs(user);
    const change = (password: string) =>
      api.put('UserSecurity/password', { data: { currentPassword: env.userPassword, password } });
    await expect(await admin.put('Settings', { data: setting })).toHaveStatus(200);

    await expectWeak(await change(below));
    await expectOldPassword(user, below);
    await expect(await change(atLimit)).toHaveStatus(200);
    expect(await logInStatus(user.userName, atLimit)).toBe(200);
  });
}

test('AUTH-13.2: the rules also count for a portal User and for the administrator', async ({
  admin,
  apiAs,
  createUser,
  createUserOfType,
}) => {
  const weak = 'abcdefghi';
  const strong = `${weak}j`;
  const portalUser = await createUserOfType('portal');
  const portalApi = await apiAs(portalUser);
  const user = await createUser();
  const userName = `user.${randomSuffix()}`;
  await expect(await admin.put('Settings', { data: { passwordStrengthLength: 10 } })).toHaveStatus(200);

  const changeOwn = (password: string) =>
    portalApi.put('UserSecurity/password', { data: { currentPassword: env.userPassword, password } });
  await expectWeak(await changeOwn(weak));
  await expectOldPassword(portalUser, weak);
  await expect(await changeOwn(strong)).toHaveStatus(200);
  expect(await logInStatus(portalUser.userName, strong, portalUser.portalId)).toBe(200);

  const changeForUser = (password: string) => admin.put(`User/${user.id}`, { data: { password } });
  await expectWeak(await changeForUser(weak));
  await expectOldPassword(user, weak);
  await expect(await changeForUser(strong)).toHaveStatus(200);
  expect(await logInStatus(user.userName, strong)).toBe(200);

  const create = (password: string) =>
    admin.post('User', { data: { type: 'regular', userName, lastName: userName, password } });
  await expectWeak(await create(weak));
  expect(await logInStatus(userName, weak)).toBe(401);
  // EspoCRM would refuse the name if the first request had created the User.
  await expect(await create(strong)).toHaveStatus(200);
  expect(await logInStatus(userName, strong)).toBe(200);
});

for (const { setting, min, max } of [
  { setting: 'passwordStrengthLength', min: 1, max: 150 },
  { setting: 'passwordStrengthLetterCount', min: 0, max: 150 },
  { setting: 'passwordStrengthNumberCount', min: 0, max: 150 },
  { setting: 'passwordStrengthSpecialCharacterCount', min: 0, max: 50 },
]) {
  test(`AUTH-13.3: ${setting} accepts ${min} to ${max}`, async ({ admin }) => {
    for (const value of [min, max]) {
      await expect(await admin.put('Settings', { data: { [setting]: value } })).toHaveStatus(200);
      expect((await readSettings(admin))[setting]).toBe(value);
    }
    for (const value of [min - 1, max + 1]) {
      await expect(await admin.put('Settings', { data: { [setting]: value } })).toHaveStatus(400);
      expect((await readSettings(admin))[setting]).toBe(max);
    }
  });
}

test('AUTH-13.4: the dialog names the broken rule and sends nothing', async ({ admin, pageAs, createUser }) => {
  const user = await createUser();
  await expect(await admin.put('Settings', { data: { passwordStrengthLength: 10 } })).toHaveStatus(200);
  const page = await pageAs(user);
  const userPage = new UserPage(page);
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/UserSecurity/password')) requests.push(request.method());
  });

  await userPage.goto(user.id);
  await userPage.openPasswordDialog();
  await userPage.changePassword({ current: env.userPassword, password: 'abcdefghi' });
  await expect(page.getByText('Must be at least 10 characters long.', { exact: true })).toBeVisible();
  expect(requests).toEqual([]);

  await userPage.changePassword({ current: env.userPassword, password: 'abcdefghij' });
  await expect(userPage.passwordChangedMessage).toBeVisible();
  expect(requests).toEqual(['PUT']);
  expect(await logInStatus(user.userName, 'abcdefghij')).toBe(200);
});
