import type { APIRequestContext } from '@playwright/test';
import { accessStatus, apiKeyAuth, logInStatus } from '../../src/api';
import { env } from '../../src/env';
import { expect, test } from '../../src/fixtures';
import { LoginPage } from '../../src/pages/login-page';
import { SettingsPage } from '../../src/pages/settings-page';

// An administrator always gets in, so the fixture for the settings can turn the mode off again.

async function setMaintenanceMode(admin: APIRequestContext, maintenanceMode: boolean): Promise<void> {
  await expect(await admin.put('Settings', { data: { maintenanceMode } })).toHaveStatus(200);
}

for (const { type, during } of [
  { type: 'regular', during: 503 },
  { type: 'portal', during: 503 },
  { type: 'admin', during: 200 },
] as const) {
  test(`AUTH-28.1: ${type} User: logins and open sessions answer ${during} in maintenance mode`, async ({
    admin,
    apiAs,
    createUserOfType,
  }) => {
    const user = await createUserOfType(type);
    const session = await apiAs(user);
    const statuses = async () => ({
      login: await logInStatus(user.userName, env.userPassword, user.portalId),
      session: (await session.get('App/user')).status(),
      wrongPassword: await logInStatus(user.userName, 'wrong-password', user.portalId),
    });
    const normal = { login: 200, session: 200, wrongPassword: 401 };
    expect(await statuses()).toEqual(normal);

    await setMaintenanceMode(admin, true);
    expect(await statuses()).toEqual({ login: during, session: during, wrongPassword: 401 });

    // The session has not ended.
    await setMaintenanceMode(admin, false);
    expect(await statuses()).toEqual(normal);
  });
}

test('AUTH-28.2: an API User is refused in maintenance mode', async ({ admin, createApiUser }) => {
  const { apiKey } = await createApiUser('ApiKey');
  expect(await accessStatus(apiKeyAuth(apiKey))).toBe(200);
  await setMaintenanceMode(admin, true);
  expect(await accessStatus(apiKeyAuth(apiKey))).toBe(503);
  await setMaintenanceMode(admin, false);
  expect(await accessStatus(apiKeyAuth(apiKey))).toBe(200);
});

test('AUTH-28.3: the administrator turns the mode on and off, and other Users see why they are refused', async ({
  page,
  pageAs,
  createUser,
  createUserOfType,
}) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  const openPage = await pageAs(user);
  const openPageLogin = new LoginPage(openPage);
  const adminPage = await pageAs(administrator);
  const settingsPage = new SettingsPage(adminPage, 'settings');
  const maintenanceMode = settingsPage.checkbox('maintenanceMode');
  await settingsPage.goto();
  await expect(maintenanceMode).not.toBeChecked();
  await maintenanceMode.check();
  await settingsPage.save();

  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.logIn(user.userName, env.userPassword);
  await expect(loginPage.maintenanceMessage).toBeVisible();
  await expect(loginPage.loginButton).toBeEnabled();
  await expect(loginPage.userMenu).toBeHidden();
  // Only the part after "#" changes, so this is an action in the open page and not a new load.
  await openPage.goto('/#Stream');
  await expect(openPageLogin.maintenanceMessage).toBeVisible();
  // An administrator gets in and is reminded of the mode.
  await loginPage.logIn(administrator.userName, env.userPassword);
  await expect(loginPage.maintenanceNotice).toBeVisible();
  await expect(loginPage.userMenu).toBeVisible();

  await settingsPage.goto();
  await maintenanceMode.uncheck();
  await settingsPage.save();
  // Without a new login: the session is still there.
  await openPage.reload();
  await expect(openPageLogin.userMenu).toBeVisible();
  await expect(openPageLogin.maintenanceMessage).toBeHidden();
});
