import {
  expect as baseExpect,
  test as base,
  type APIRequestContext,
  type APIResponse,
} from '@playwright/test';
import { apiKeyAuth, createRecord, describeResponse, openApi, tokenAuth, type EspoRecord } from './api';
import { randomSuffix } from './names';
import { loadSharedState, type SharedState, type SharedUserKey } from './shared-state';

interface TestFixtures {
  /** API client of the API User, which may read and change every sales record. */
  api: APIRequestContext;
  /** Opens an API client that acts as a shared User, with that User's permissions. */
  apiAs: (user: SharedUserKey) => Promise<APIRequestContext>;
  /** A name no other test uses. It also keeps EspoCRM's duplicate check quiet. */
  uniqueName: (prefix: string) => string;
  /** Creates a uniquely named lead as the API User. */
  createLead: (data?: Record<string, unknown>) => Promise<EspoRecord>;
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

  apiAs: async ({ shared }, use) => {
    const opened: APIRequestContext[] = [];
    await use(async (user) => {
      const { userName, token } = shared.users[user];
      const api = await openApi(tokenAuth(userName, token));
      opened.push(api);
      return api;
    });
    await Promise.all(opened.map((api) => api.dispose()));
  },

  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
  uniqueName: async ({}, use, testInfo) => {
    await use((prefix) => `${prefix} w${testInfo.workerIndex} ${randomSuffix()}`);
  },

  createLead: async ({ api, uniqueName }, use) => {
    await use((data) => createRecord(api, 'Lead', { lastName: uniqueName('Lead'), ...data }));
  },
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
