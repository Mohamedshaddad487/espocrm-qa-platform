import type { APIRequestContext, APIResponse } from '@playwright/test';
import { describeResponse, logInStatus, openApi, readJson } from '../../src/api';
import type { TestUser } from '../../src/builders';
import { setRecoveryLinkLifetime } from '../../src/config';
import { env } from '../../src/env';
import { expect, test as base, type UserType } from '../../src/fixtures';
import { runJob } from '../../src/jobs';
import { messageText, readMessages, setUpSystemMail, uniqueAddress, waitForMessage } from '../../src/mail';
import { newPassword } from '../../src/names';
import { LoginPage } from '../../src/pages/login-page';
import { NewPasswordPage, RecoveryDialog } from '../../src/pages/password-recovery';
import { UserPage } from '../../src/pages/user-page';
import { expectNewPassword, expectOldPassword } from '../../src/passwords';

// The report and the log of CI are public. So no link, request ID or generated password may be the
// subject of an `expect` or part of a title: compare a status, a number or an origin instead.

const userTypes: UserType[] = ['regular', 'portal', 'admin'];

/** A new User with an email address of their own. */
interface Recipient extends TestUser {
  address: string;
}

const linkSubject = 'Password Change Request';

const test = base.extend<{
  createRecipient: (type: UserType) => Promise<Recipient>;
  /** Sends requests without a login, as the login page does. A portal User uses that of their portal. */
  anonymous: (portalId?: string) => Promise<APIRequestContext>;
  /** Asks for a link on the login page of the User. */
  requestLink: (recipient: Recipient) => ReturnType<APIRequestContext['post']>;
  /** Sets a password with the link of a mail, as the page behind the link does. */
  useLink: (link: string, password: string) => ReturnType<APIRequestContext['post']>;
}>({
  createRecipient: async ({ admin, createUserOfType }, use) => {
    await use(async (type) => {
      const user = await createUserOfType(type);
      const address = uniqueAddress();
      await readJson(await admin.put(`User/${user.id}`, { data: { emailAddress: address } }));
      return { ...user, address };
    });
  },

  anonymous: async ({}, use) => {
    const opened: APIRequestContext[] = [];
    await use(async (portalId) => {
      const api = await openApi({}, portalId);
      opened.push(api);
      return api;
    });
    await Promise.all(opened.map((api) => api.dispose()));
  },

  requestLink: async ({ anonymous }, use) => {
    await use(async ({ userName, address, portalId }) =>
      (await anonymous(portalId)).post('User/passwordChangeRequest', { data: { userName, emailAddress: address } }),
    );
  },

  useLink: async ({ anonymous }, use) => {
    await use(async (link, password) =>
      (await anonymous()).post('User/changePasswordByRequest', { data: { requestId: requestId(link), password } }),
    );
  },
});

/** The link in the newest password mail for this address. EspoCRM sends the mail before it answers. */
async function receivedLink(address: string): Promise<string> {
  await waitForMessage(address, linkSubject);
  const mails = (await readMessages(address)).filter(({ subject }) => subject === linkSubject);
  const link = /<(http[^>]+)>/.exec(messageText(mails.at(-1)!))?.[1];
  if (!link) throw new Error('The password mail has no link.');
  return link;
}

function requestId(link: string): string {
  const id = new URL(link).searchParams.get('id');
  if (!id) throw new Error('The link in the password mail has no request ID.');
  return id;
}

/** The path of the page where this User logs in. */
function startPath({ portalId }: TestUser): string {
  return portalId ? `/portal/${portalId}/` : '/';
}

async function mailCount(address: string): Promise<number> {
  return (await readMessages(address)).length;
}

/** In how many hours EspoCRM will remove the link that was requested last. */
async function hoursUntilRemoval(admin: APIRequestContext): Promise<number> {
  const answer = await admin.get('Job', {
    params: {
      orderBy: 'number',
      order: 'desc',
      maxSize: 1,
      'where[0][type]': 'endsWith',
      'where[0][attribute]': 'name',
      'where[0][value]': 'RemoveRecoveryRequest',
    },
  });
  const [job] = (await readJson<{ list: { createdAt: string; executeTime: string }[] }>(answer)).list;
  if (!job) throw new Error('EspoCRM has no job that removes a link.');
  // EspoCRM gives these times in UTC, without saying so. As local times, they could have a clock change between them.
  const utc = (time: string) => Date.parse(`${time.replace(' ', 'T')}Z`);
  return (utc(job.executeTime) - utc(job.createdAt)) / 3_600_000;
}

test.describe('Password mails', { tag: '@mail' }, () => {
  test.beforeEach(({ admin }) => setUpSystemMail(admin));

  test.describe('AUTH-14: password recovery request', () => {
    for (const type of userTypes) {
      test(`AUTH-14.1: a User of type ${type} gets one mail with a link to this instance`, async ({
        createRecipient,
        requestLink,
      }) => {
        const user = await createRecipient(type);
        await expect(await requestLink(user)).toHaveStatus(200);

        const { origin, pathname } = new URL(await receivedLink(user.address));
        expect({ origin, pathname }).toEqual({ origin: env.baseURL, pathname: startPath(user) });
        expect(await mailCount(user.address)).toBe(1);
        // The request alone changes nothing.
        await expectOldPassword(user);
      });
    }

    test('AUTH-14.2: the user name and the address must be of the same User', async ({
      anonymous,
      createRecipient,
      requestLink,
    }) => {
      const user = await createRecipient('regular');
      const other = await createRecipient('regular');
      const api = await anonymous();
      for (const { data, status } of [
        { data: { userName: user.userName, emailAddress: other.address }, status: 404 },
        { data: { userName: `${user.userName}x`, emailAddress: user.address }, status: 404 },
        { data: { userName: user.userName }, status: 400 },
        { data: { emailAddress: user.address }, status: 400 },
      ]) {
        await expect(await api.post('User/passwordChangeRequest', { data })).toHaveStatus(status);
      }
      expect(await mailCount(user.address)).toBe(0);
      expect(await mailCount(other.address)).toBe(0);

      await expect(await requestLink(user)).toHaveStatus(200);
      expect(await mailCount(user.address)).toBe(1);
    });

    test('AUTH-14.3: a second request is refused until the first link is used', async ({
      createRecipient,
      requestLink,
      useLink,
    }) => {
      const user = await createRecipient('regular');
      await expect(await requestLink(user)).toHaveStatus(200);
      const link = await receivedLink(user.address);

      await expect(await requestLink(user)).toHaveStatus(403);
      expect(await mailCount(user.address)).toBe(1);
      await expect(await useLink(link, newPassword())).toHaveStatus(200);
      await expect(await requestLink(user)).toHaveStatus(200);
      expect(await mailCount(user.address)).toBe(2);
    });

    test('AUTH-14.4: a person asks for the link on the login page', async ({ page, createRecipient }) => {
      const user = await createRecipient('regular');
      const loginPage = new LoginPage(page);
      const dialog = new RecoveryDialog(page);
      await loginPage.goto();
      await loginPage.forgotPasswordLink.click();

      await dialog.submitButton.click();
      await expect(page.getByText('Username can not be empty', { exact: true })).toBeVisible();
      await expect(page.getByText('Email Address can not be empty', { exact: true })).toBeVisible();
      await dialog.request(user.userName, uniqueAddress());
      await expect(dialog.notFoundMessage).toBeVisible();
      expect(await mailCount(user.address)).toBe(0);

      await dialog.request(user.userName, user.address);
      await expect(dialog.sentMessage).toBeVisible();
      expect(await mailCount(user.address)).toBe(1);

      await page.reload();
      await loginPage.forgotPasswordLink.click();
      await dialog.request(user.userName, user.address);
      await expect(dialog.tooSoonMessage).toBeVisible();
      expect(await mailCount(user.address)).toBe(1);
    });
  });

  test.describe('AUTH-15: password recovery completion', () => {
    for (const type of userTypes) {
      test(`AUTH-15.1: the link sets the password of a User of type ${type}, and works once`, async ({
        createRecipient,
        requestLink,
        useLink,
      }) => {
        const user = await createRecipient(type);
        await expect(await requestLink(user)).toHaveStatus(200);
        const link = await receivedLink(user.address);
        const password = newPassword();
        await expect(await useLink(link, password)).toHaveStatus(200);
        await expectNewPassword(user, password);

        const second = newPassword();
        await expect(await useLink(link, second)).toHaveStatus(404);
        expect(await logInStatus(user.userName, second, user.portalId)).toBe(401);
        await expectNewPassword(user, password);
      });
    }

    test('AUTH-15.2: a refused attempt changes nothing and does not use up the link', async ({
      admin,
      anonymous,
      createRecipient,
      requestLink,
      useLink,
    }) => {
      const user = await createRecipient('regular');
      await expect(await requestLink(user)).toHaveStatus(200);
      const link = await receivedLink(user.address);
      await expect(await admin.put('Settings', { data: { passwordStrengthLength: 10 } })).toHaveStatus(200);
      const password = newPassword();
      const weak = newPassword(9);
      const tooLong = newPassword(151);

      const api = await anonymous();
      const path = 'User/changePasswordByRequest';
      await expect(await api.post(path, { data: { requestId: 'no-such-request', password } })).toHaveStatus(404);
      await expect(await api.post(path, { data: { password } })).toHaveStatus(400);
      await expect(await api.post(path, { data: { requestId: requestId(link) } })).toHaveStatus(400);
      await expectOldPassword(user, password);
      for (const refused of [weak, tooLong]) {
        await expect(await useLink(link, refused)).toHaveStatus(403);
        await expectOldPassword(user, refused);
      }

      await expect(await useLink(link, password)).toHaveStatus(200);
      await expectNewPassword(user, password);
    });

    test('AUTH-15.3: a link is made for 3 hours by default', async ({ admin, createRecipient, requestLink }) => {
      await expect(await requestLink(await createRecipient('regular'))).toHaveStatus(200);
      expect(await hoursUntilRemoval(admin)).toBeCloseTo(3, 2);
    });

    test.describe(() => {
      const seconds = 10;
      const testWithShortLifetime = test.extend<{ shortLifetime: void }>({
        shortLifetime: [
          async ({}, use) => {
            try {
              await setRecoveryLinkLifetime(`${seconds} seconds`);
              await use();
            } finally {
              await setRecoveryLinkLifetime(null);
            }
          },
          // Its own time, so a test that used up all of its time cannot stop the restore.
          { auto: true, timeout: 30_000 },
        ],
      });

      testWithShortLifetime('AUTH-15.4: a link is refused when its time is over', async ({
        createRecipient,
        requestLink,
        useLink,
      }) => {
        testWithShortLifetime.setTimeout(90_000);
        // The job that EspoCRM planned for the end of the time waits in this queue.
        const removeExpiredLinks = () => runJob('ProcessJobQueueQ1');
        // First the waiting jobs of other tests, so that they take no time later.
        await removeExpiredLinks();
        const user = await createRecipient('regular');
        const requested = Date.now();
        await expect(await requestLink(user)).toHaveStatus(200);
        const link = await receivedLink(user.address);

        // A link that works answers 403 to a password that is too long, and is not used up by that.
        const tooLong = newPassword(151);
        await removeExpiredLinks();
        await expect(await useLink(link, tooLong)).toHaveStatus(403);
        await expect(async () => {
          await removeExpiredLinks();
          await expect(await useLink(link, tooLong)).toHaveStatus(404);
        }).toPass({ timeout: 45_000, intervals: [1_000] });
        // One second less, because EspoCRM keeps the time in whole seconds.
        expect(Date.now() - requested).toBeGreaterThanOrEqual((seconds - 1) * 1000);

        const password = newPassword();
        await expect(await useLink(link, password)).toHaveStatus(404);
        await expectOldPassword(user, password);
        // The User can ask for a new link now, and that one works.
        await expect(await requestLink(user)).toHaveStatus(200);
        await expect(await useLink(await receivedLink(user.address), password)).toHaveStatus(200);
        await expectNewPassword(user, password);
      });
    });

    test('AUTH-15.5: a password set with the link ends the open sessions of the User', async ({
      apiAs,
      createRecipient,
      requestLink,
      useLink,
    }) => {
      const user = await createRecipient('regular');
      const session = await apiAs(user);
      await expect(await requestLink(user)).toHaveStatus(200);
      await expect(await session.get('App/user')).toHaveStatus(200);
      await expect(await useLink(await receivedLink(user.address), newPassword())).toHaveStatus(200);
      await expect(await session.get('App/user')).toHaveStatus(401);
    });

    test('AUTH-15.6: a person sets a new password on the page behind the link', async ({
      page,
      createRecipient,
      requestLink,
    }) => {
      const user = await createRecipient('regular');
      await expect(await requestLink(user)).toHaveStatus(200);
      const link = await receivedLink(user.address);
      const passwordPage = new NewPasswordPage(page);
      const loginPage = new LoginPage(page);
      const password = newPassword();

      await passwordPage.open(link);
      await passwordPage.setPassword(password, `${password}x`);
      await expect(page.getByText('Password not confirmed properly')).toBeVisible();
      await expectOldPassword(user, password);
      await passwordPage.setPassword(password);
      await expect(passwordPage.changedMessage).toBeVisible();
      await passwordPage.loginLink.click();
      await loginPage.logIn(user.userName, password);
      await expect(loginPage.userMenu).toBeVisible();

      await passwordPage.open(link);
      await expect(passwordPage.notFoundMessage).toBeVisible();
      await expect(passwordPage.submitButton).toBeHidden();
    });
  });

  test.describe('AUTH-16: recovery switches', () => {
    test('AUTH-16.1: with recovery off, a request is refused for every type of User, and so is an open link', async ({
      admin,
      createRecipient,
      requestLink,
      useLink,
    }) => {
      const withLink = await createRecipient('regular');
      await expect(await requestLink(withLink)).toHaveStatus(200);
      const link = await receivedLink(withLink.address);
      const users = [await createRecipient('regular'), await createRecipient('portal'), await createRecipient('admin')];
      await expect(await admin.put('Settings', { data: { passwordRecoveryDisabled: true } })).toHaveStatus(200);

      for (const user of users) {
        await expect(await requestLink(user)).toHaveStatus(403);
        expect(await mailCount(user.address)).toBe(0);
      }
      const password = newPassword();
      await expect(await useLink(link, password)).toHaveStatus(403);
      await expectOldPassword(withLink, password);

      // The same requests work when recovery is on again.
      await expect(await admin.put('Settings', { data: { passwordRecoveryDisabled: false } })).toHaveStatus(200);
      for (const user of users) await expect(await requestLink(user)).toHaveStatus(200);
      await expect(await useLink(link, password)).toHaveStatus(200);
    });

    for (const { title, setting, refused, allowed } of [
      {
        title: 'AUTH-16.2: with recovery off for administrators, the other Users still get a link',
        setting: 'passwordRecoveryForAdminDisabled',
        refused: ['admin'],
        allowed: ['regular', 'portal'],
      },
      {
        title: 'AUTH-16.3: with recovery off for internal Users, only a portal User gets a link',
        setting: 'passwordRecoveryForInternalUsersDisabled',
        refused: ['regular', 'admin'],
        allowed: ['portal'],
      },
    ] as const) {
      test(title, async ({ admin, createRecipient, requestLink }) => {
        await expect(await admin.put('Settings', { data: { [setting]: true } })).toHaveStatus(200);
        for (const type of allowed) {
          const user = await createRecipient(type);
          await expect(await requestLink(user)).toHaveStatus(200);
          expect(await mailCount(user.address)).toBe(1);
        }
        const refusedUsers: Recipient[] = [];
        for (const type of refused) {
          const user = await createRecipient(type);
          refusedUsers.push(user);
          await expect(await requestLink(user)).toHaveStatus(403);
          expect(await mailCount(user.address)).toBe(0);
        }

        await expect(await admin.put('Settings', { data: { [setting]: false } })).toHaveStatus(200);
        for (const user of refusedUsers) await expect(await requestLink(user)).toHaveStatus(200);
      });
    }

    test('AUTH-16.4: with exposure prevented, wrong data is answered with 200 and sends no mail', async ({
      admin,
      createRecipient,
      requestLink,
    }) => {
      // Off, as on a new instance: this is the control.
      const user = await createRecipient('regular');
      const wrongAddress = { ...user, address: uniqueAddress() };
      const unknownUser = { ...user, userName: `${user.userName}x` };
      await expect(await requestLink(wrongAddress)).toHaveStatus(404);

      await expect(await admin.put('Settings', { data: { passwordRecoveryNoExposure: true } })).toHaveStatus(200);
      // At the same time, to keep the test short.
      const answers = await Promise.all([user, wrongAddress, unknownUser].map(requestLink));
      // The same User again, while the first link still works.
      answers.push(await requestLink(user));
      for (const answer of answers) {
        await expect(answer).toHaveStatus(200);
        expect(await answer.json()).toBe(true);
      }
      expect(await mailCount(user.address)).toBe(1);
      expect(await mailCount(wrongAddress.address)).toBe(0);
    });

    test('AUTH-16.5: the login page follows the switches', async ({ admin, page, createRecipient }) => {
      const user = await createRecipient('regular');
      const loginPage = new LoginPage(page);
      const dialog = new RecoveryDialog(page);
      await expect(await admin.put('Settings', { data: { passwordRecoveryNoExposure: true } })).toHaveStatus(200);
      await loginPage.goto();
      await loginPage.forgotPasswordLink.click();
      const wrongAddress = uniqueAddress();
      await dialog.request(user.userName, wrongAddress);
      await expect(dialog.sentMessage).toBeVisible();
      expect(await mailCount(wrongAddress)).toBe(0);

      await expect(await admin.put('Settings', { data: { passwordRecoveryDisabled: true } })).toHaveStatus(200);
      await page.reload();
      await expect(loginPage.loginButton).toBeVisible();
      await expect(loginPage.forgotPasswordLink).toBeHidden();
    });
  });

  test.describe('AUTH-17: the administrator sends a link or a password', () => {
    const sendLink = 'UserSecurity/password/recovery';
    const generate = 'UserSecurity/password/generate';

    /** A refusal whose reason names what is missing, so that it is not about something else. */
    async function expectRefusal(response: APIResponse, missing: string): Promise<void> {
      expect(response.ok(), await describeResponse(response)).toBe(false);
      expect(response.headers()['x-status-reason']).toContain(missing);
    }

    /** The password in the newest mail with one. */
    async function receivedPassword(address: string, type: UserType): Promise<string> {
      const subject = type === 'portal' ? 'EspoCRM Portal Access Info' : 'EspoCRM User Access Info';
      const password = /^Password: (\S+)/m.exec(messageText(await waitForMessage(address, subject)))?.[1];
      if (!password) throw new Error('The mail has no password.');
      return password;
    }

    for (const type of userTypes) {
      test(`AUTH-17.1: a User of type ${type} sets a password with a link from the administrator`, async ({
        admin,
        createRecipient,
        useLink,
      }) => {
        const user = await createRecipient(type);
        await expect(await admin.post(sendLink, { data: { id: user.id } })).toHaveStatus(200);
        expect(await hoursUntilRemoval(admin)).toBeCloseTo(48, 2);
        await expectOldPassword(user);

        const password = newPassword();
        await expect(await useLink(await receivedLink(user.address), password)).toHaveStatus(200);
        await expectNewPassword(user, password);
      });

      test(`AUTH-17.2: a User of type ${type} gets a generated password by mail`, async ({
        admin,
        createRecipient,
      }) => {
        const user = await createRecipient(type);
        // Not the default of 10, to see that the setting counts.
        await expect(await admin.put('Settings', { data: { passwordGenerateLength: 14 } })).toHaveStatus(200);
        await expect(await admin.post(generate, { data: { id: user.id } })).toHaveStatus(200);

        const password = await receivedPassword(user.address, type);
        const { length } = password;
        expect(length).toBe(14);
        await expectNewPassword(user, password);
      });
    }

    test('AUTH-17.3: other Users cannot send a link or a password', async ({
      admin,
      anonymous,
      apiAs,
      createRecipient,
      createRole,
      createUser,
      createUserOfType,
    }) => {
      const user = await createRecipient('regular');
      // This role can read the User, so that a refusal is about the password and not about the record.
      const role = await createRole({ data: { User: { read: 'all', edit: 'own' } } });
      const reader = await apiAs(await createUser({ rolesIds: [role.id] }));
      const portalUser = await apiAs(await createUserOfType('portal'));
      await expect(await reader.get(`User/${user.id}`)).toHaveStatus(200);
      await expect(await portalUser.get('App/user')).toHaveStatus(200);

      const data = { id: user.id };
      for (const path of [sendLink, generate]) {
        await expect(await reader.post(path, { data })).toHaveStatus(403);
        await expect(await portalUser.post(path, { data })).toHaveStatus(403);
        await expect(await (await anonymous()).post(path, { data })).toHaveStatus(401);
      }
      expect(await mailCount(user.address)).toBe(0);
      await expectOldPassword(user);

      // The same requests work for the administrator.
      for (const path of [sendLink, generate]) await expect(await admin.post(path, { data })).toHaveStatus(200);
      expect(await mailCount(user.address)).toBe(2);
    });

    test('AUTH-17.4: nothing is sent to a User who is unknown, inactive or has no address', async ({
      admin,
      createRecipient,
      createUser,
    }) => {
      for (const path of [sendLink, generate]) {
        await expect(await admin.post(path, { data: { id: 'no-such-user' } })).toHaveStatus(404);
        await expect(await admin.post(path, { data: {} })).toHaveStatus(400);
      }

      const noAddress = await createUser();
      for (const path of [sendLink, generate]) {
        await expectRefusal(await admin.post(path, { data: { id: noAddress.id } }), 'email address');
      }
      await expectOldPassword(noAddress);
      // The same requests work when the User has an address.
      await readJson(await admin.put(`User/${noAddress.id}`, { data: { emailAddress: uniqueAddress() } }));
      for (const path of [sendLink, generate]) {
        await expect(await admin.post(path, { data: { id: noAddress.id } })).toHaveStatus(200);
      }

      const inactive = await createRecipient('regular');
      await readJson(await admin.put(`User/${inactive.id}`, { data: { isActive: false } }));
      await expect(await admin.post(sendLink, { data: { id: inactive.id } })).toHaveStatus(403);
      expect(await mailCount(inactive.address)).toBe(0);
      await readJson(await admin.put(`User/${inactive.id}`, { data: { isActive: true } }));
      await expect(await admin.post(sendLink, { data: { id: inactive.id } })).toHaveStatus(200);
    });

    test('AUTH-17.5: both are refused while EspoCRM has no outgoing mail', async ({ admin, createRecipient }) => {
      const user = await createRecipient('regular');
      await expect(await admin.put('Settings', { data: { outboundEmailFromAddress: null } })).toHaveStatus(200);

      for (const path of [sendLink, generate]) {
        await expectRefusal(await admin.post(path, { data: { id: user.id } }), 'SMTP');
      }
      expect(await mailCount(user.address)).toBe(0);
      await expectOldPassword(user);

      // The same requests work when EspoCRM has outgoing mail again.
      await setUpSystemMail(admin);
      for (const path of [sendLink, generate]) {
        await expect(await admin.post(path, { data: { id: user.id } })).toHaveStatus(200);
      }
      expect(await mailCount(user.address)).toBe(2);
    });

    test('AUTH-17.6: the administrator sends both from the page of the User', async ({
      page,
      createRecipient,
      createUser,
    }) => {
      const user = await createRecipient('regular');
      const noAddress = await createUser();
      const loginPage = new LoginPage(page);
      await loginPage.goto();
      await loginPage.logIn(env.adminUserName, env.adminPassword);
      await expect(loginPage.userMenu).toBeVisible();
      const userPage = new UserPage(page);

      await userPage.goto(user.id);
      await userPage.sendPasswordLink();
      expect(new URL(await receivedLink(user.address)).origin).toBe(env.baseURL);
      await expectOldPassword(user);
      await userPage.generatePassword();
      await expectNewPassword(user, await receivedPassword(user.address, 'regular'));

      await userPage.goto(noAddress.id);
      await expect(page.getByText(noAddress.userName, { exact: true })).toBeVisible();
      await userPage.openRecordActions();
      await expect(userPage.recordActions.getByText('Duplicate', { exact: true })).toBeVisible();
      await expect(userPage.recordActions.getByText('Send Password Change Link', { exact: true })).toBeHidden();
      await expect(userPage.recordActions.getByText('Generate New Password', { exact: true })).toBeHidden();
    });
  });
});
