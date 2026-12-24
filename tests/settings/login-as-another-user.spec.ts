import { accessStatus, asAnotherUser, passwordAuth } from '../../src/api';
import { disableLoginAsAnotherUser } from '../../src/config';
import { env } from '../../src/env';
import { expect, test as base } from '../../src/fixtures';
import { UserPage } from '../../src/pages/user-page';

const test = base.extend<{ enabledAgain: void }>({
  enabledAgain: [
    async ({}, use) => {
      await use();
      await disableLoginAsAnotherUser(false);
    },
    // Its own time, so a test that used up all of its time cannot stop the restore.
    { auto: true, timeout: 30_000 },
  ],
});

test('AUTH-27.7: the login as another User can be turned off', async ({ createUser, createUserOfType, pageAs }) => {
  const administrator = await createUserOfType('admin');
  const user = await createUser();
  const password = passwordAuth(administrator.userName, env.userPassword);
  const statusAsUser = () => accessStatus({ ...password, ...asAnotherUser(user) });
  expect(await statusAsUser()).toBe(200);

  await disableLoginAsAnotherUser(true);
  expect(await statusAsUser()).toBe(401);
  expect(await accessStatus(password), 'the own login').toBe(200);
  // A new page each time: see `setParameter` in src/config.ts.
  const openMenu = async () => {
    const userPage = new UserPage(await pageAs(administrator));
    await userPage.goto(user.id);
    await userPage.openRecordActions();
    await expect(userPage.menuItem('Remove')).toBeVisible();
    return userPage;
  };
  await expect((await openMenu()).menuItem('Log in')).toBeHidden();

  await disableLoginAsAnotherUser(false);
  expect(await statusAsUser()).toBe(200);
  await expect((await openMenu()).menuItem('Log in')).toBeVisible();
});
