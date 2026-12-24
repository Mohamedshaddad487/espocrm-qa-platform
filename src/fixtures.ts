import {
  expect as baseExpect,
  test as base,
  type APIRequestContext,
  type APIResponse,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import {
  apiKeyAuth,
  createRecord,
  describeResponse,
  openAdminApi,
  openApi,
  readJson,
  tokenAuth,
  type EspoRecord,
} from './api';
import { createTestUser, requiredFields, type ApiUser, type TestUser } from './builders';
import { env } from './env';
import { createMailbox, emailAccountFields, type Mailbox } from './mail';
import { randomSuffix } from './names';
import { LoginPage } from './pages/login-page';
import type { PortalAccess, RoleDefinition } from './roles';
import { changedSettings, readSettings, restoreSettings } from './settings';
import { loadSharedState, sessionFile, type SharedState, type SharedUserKey } from './shared-state';

/** The types of Users who log in with a password. */
export type UserType = 'regular' | 'portal' | 'admin';

interface TestFixtures {
  /** API client of the API User, which may read and change every sales record. */
  api: APIRequestContext;
  /**
   * API client of the administrator. Never change a system-wide setting with it outside the
   * `settings` project: see "Tests that change a system-wide setting" in docs/test-plan.md.
   */
  admin: APIRequestContext;
  /** Opens an API client that acts as a shared or a new User, with that User's permissions. */
  apiAs: (user: SharedUserKey | TestUser) => Promise<APIRequestContext>;
  /**
   * Opens a new page as a shared or a new User. A shared User has one saved session, which all tests
   * use, so never end it. For a new User, each call logs in through the login form, so each page has
   * a session of its own.
   */
  pageAs: (user: SharedUserKey | TestUser) => Promise<Page>;
  /** A name no other test uses. It also keeps EspoCRM's duplicate check quiet. */
  uniqueName: (prefix: string) => string;
  /**
   * Creates a uniquely named record of any type in `recordTypes`, as the API User. Required fields
   * are filled in, and `data` adds to them or replaces them.
   */
  createRecord: (entityType: string, data?: Record<string, unknown>) => Promise<EspoRecord>;
  /** Creates a role. Give it to a User with `createUser({ rolesIds: [role.id] })`. */
  createRole: (definition: RoleDefinition) => Promise<EspoRecord>;
  /** Creates a regular User who can log in. Without a role in `data`, EspoCRM refuses them most records. */
  createUser: (data?: Record<string, unknown>) => Promise<TestUser>;
  /** Creates a portal with one User, who is linked to a new contact of a new account. */
  createPortalUser: (access: PortalAccess) => Promise<TestUser & { contactId: string; accountId: string }>;
  /**
   * Creates a regular User without a role, a portal User without access or another administrator, for
   * tests about more than one type.
   */
  createUserOfType: (type: UserType) => Promise<TestUser>;
  /**
   * Creates an API User without a role. EspoCRM writes its configuration for each of them, so create
   * them only in the `settings` project.
   */
  createApiUser: (authMethod: 'ApiKey' | 'Hmac', data?: Record<string, unknown>) => Promise<ApiUser>;
  /**
   * Creates a regular User with a mailbox on the test mail server and an Email Account in EspoCRM
   * that sends from it and fetches to it. Tag the test `@mail`. To fetch, use
   * `runJob('CheckEmailAccounts', { type: 'EmailAccount', id: emailAccountId })`.
   */
  createMailUser: () => Promise<{ user: TestUser; mailbox: Mailbox; emailAccountId: string }>;
  /** Runs by itself. In the `settings` project it restores the system-wide settings after each test. */
  restoredSettings: void;
}

interface WorkerFixtures {
  shared: SharedState;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  shared: [
    // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
    async ({}, use) => {
      await use(loadSharedState());
    },
    { scope: 'worker' },
  ],

  api: async ({ shared }, use) => {
    const api = await openApi(apiKeyAuth(shared.apiKey));
    await use(api);
    await api.dispose();
  },

  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
  admin: async ({}, use) => {
    const admin = await openAdminApi();
    await use(admin);
    await admin.dispose();
  },

  apiAs: async ({ shared }, use) => {
    const opened: APIRequestContext[] = [];
    await use(async (user) => {
      const { userName, token, portalId } = typeof user === 'string' ? shared.users[user] : user;
      const api = await openApi(tokenAuth(userName, token), portalId);
      opened.push(api);
      return api;
    });
    await Promise.all(opened.map((api) => api.dispose()));
  },

  pageAs: async ({ browser }, use) => {
    const opened: BrowserContext[] = [];
    await use(async (user) => {
      const shared = typeof user === 'string';
      const context = await browser.newContext(shared ? { storageState: sessionFile(user) } : {});
      opened.push(context);
      const page = await context.newPage();
      if (shared) return page;

      const loginPage = new LoginPage(page);
      await loginPage.goto();
      await loginPage.logIn(user.userName, env.userPassword);
      await baseExpect(loginPage.userMenu).toBeVisible();
      return page;
    });
    await Promise.all(opened.map((context) => context.close()));
  },

  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
  uniqueName: async ({}, use, testInfo) => {
    await use((prefix) => `${prefix} w${testInfo.workerIndex} ${randomSuffix()}`);
  },

  createRecord: async ({ api, shared, uniqueName }, use) => {
    await use(async (entityType, data) => {
      const assignedUserId = shared.users.salespersonA.id;
      const required = await requiredFields(api, entityType, uniqueName(entityType), assignedUserId);
      const { id } = await createRecord(api, entityType, { ...required, ...data });
      // The answer to a create request has no `name` for leads and contacts.
      return readJson<EspoRecord>(await api.get(`${entityType}/${id}`));
    });
  },

  createRole: async ({ admin, uniqueName }, use) => {
    await use((definition) => createRecord(admin, 'Role', { name: uniqueName('Role'), ...definition }));
  },

  createUser: async ({ admin }, use) => {
    await use((data) => {
      const suffix = randomSuffix();
      return createTestUser(admin, { userName: `user.${suffix}`, lastName: `User ${suffix}`, ...data });
    });
  },

  createPortalUser: async ({ admin, createRecord: createSalesRecord, shared, uniqueName }, use) => {
    await use(async (access) => {
      const account = await createSalesRecord('Account');
      const contact = await createSalesRecord('Contact', { accountId: account.id });
      const portal = await createRecord(admin, 'Portal', { name: uniqueName('Portal') });
      const createPortalRole = () =>
        createRecord(admin, 'PortalRole', { name: uniqueName('Portal role'), data: access });
      const roleId = Object.keys(access).length === 0 ? shared.emptyPortalRoleId : (await createPortalRole()).id;
      const suffix = randomSuffix();
      const user = await createTestUser(
        admin,
        {
          type: 'portal',
          userName: `portal.${suffix}`,
          lastName: `Portal User ${suffix}`,
          contactId: contact.id,
          accountsIds: [account.id],
          portalsIds: [portal.id],
          portalRolesIds: [roleId],
        },
        portal.id,
      );
      return { ...user, contactId: contact.id, accountId: account.id };
    });
  },

  createUserOfType: async ({ createUser, createPortalUser }, use) => {
    await use((type) => (type === 'portal' ? createPortalUser({}) : createUser({ type })));
  },

  createApiUser: async ({ admin }, use) => {
    await use(async (authMethod, data) => {
      const user = { type: 'api', userName: `api.${randomSuffix()}`, authMethod, ...data };
      const { id, apiKey, secretKey } = await createRecord(admin, 'User', user);
      return { id, apiKey: String(apiKey), secretKey: String(secretKey) };
    });
  },

  createMailUser: async ({ apiAs, createUser, shared }, use) => {
    await use(async () => {
      const mailbox = await createMailbox();
      const user = await createUser({ rolesIds: [shared.mailUserRoleId], emailAddress: mailbox.address });
      const account = await createRecord(await apiAs(user), 'EmailAccount', emailAccountFields(mailbox));
      return { user, mailbox, emailAccountId: account.id };
    });
  },

  restoredSettings: [
    async ({ shared }, use, testInfo) => {
      if (testInfo.project.name !== 'settings') return use();

      const admin = await openAdminApi();
      const changed = changedSettings(shared.settings, await readSettings(admin));
      if (changed.length > 0) {
        throw new Error(
          `An earlier test left these system-wide settings changed: ${changed.join(', ')}. ` +
            'See "Tests that change a system-wide setting" in docs/test-plan.md.',
        );
      }
      await use();
      // Playwright also gets here after a failure or a timeout of the test.
      // Until the restore is done, `test.fail()` in the test must not hide that it failed or hung.
      const { expectedStatus } = testInfo;
      testInfo.expectedStatus = 'passed';
      await restoreSettings(admin, shared.settings);
      testInfo.expectedStatus = expectedStatus;
      await admin.dispose();
    },
    // Its own time, so a test that used up all of its time cannot stop the restore.
    { auto: true, timeout: 30_000 },
  ],
});

export const expect = baseExpect.extend({
  /**
   * Checks an API status and, on failure, shows EspoCRM's reason for it.
   * Use it instead of `toBeOK`, which prints the request headers, and so the credentials, to the log.
   */
  async toHaveStatus(response: APIResponse, expected: number) {
    const pass = response.status() === expected;
    const details = await describeResponse(response);
    return {
      pass,
      name: 'toHaveStatus',
      expected,
      actual: response.status(),
      message: () => `Expected status ${this.isNot ? 'not ' : ''}${expected}. ${details}`,
    };
  },
});
