import { expect } from '@playwright/test';
import { createRecord, requestToken, type EspoRecord } from './api';
import type { TestUser } from './builders';
import { env } from './env';
import { test as base } from './fixtures';
import { randomSuffix } from './names';

/** An answer to a request, of the API client or of a page. */
type Answer = { status(): number; json(): Promise<unknown> };

/** For tests that create another administrator. None of them may stay after the test. */
export const test = base.extend<{
  /** Deletes this User after the test, also after a failure, and checks that it is gone. */
  removeAfterTest: (userId: string) => void;
  /**
   * Takes the answer to a request that creates a User. If it created one, the User is deleted after the
   * test. Use it before the check of the status, so that a User who must not exist is deleted too.
   */
  removeIfCreated: <T extends Answer>(answer: T) => Promise<T>;
  /** Creates another administrator, who is deleted after the test. */
  createAdmin: () => Promise<TestUser>;
}>({
  removeAfterTest: async ({ admin }, use) => {
    const ids = new Set<string>();
    await use((id) => ids.add(id));
    // Refused if the test has deleted the User already, so only the state afterwards counts.
    const remove = async (id: string) => {
      await admin.delete(`User/${id}`);
      const answer = await admin.get(`User/${id}`);
      return answer.ok() && ((await answer.json()) as EspoRecord).deleted === true;
    };
    for (const id of ids) {
      // One User who cannot be deleted must not keep the others from it.
      const removed = await remove(id).catch(() => false);
      expect.soft(removed, `the User ${id} is deleted after the test`).toBe(true);
    }
  },

  removeIfCreated: async ({ removeAfterTest }, use) => {
    await use(async (answer) => {
      if (answer.status() === 200) removeAfterTest(((await answer.json()) as EspoRecord).id);
      return answer;
    });
  },

  createAdmin: async ({ admin, removeAfterTest }, use) => {
    await use(async () => {
      const suffix = randomSuffix();
      const userName = `admin.${suffix}`;
      const data = { type: 'admin', userName, lastName: `Admin ${suffix}`, password: env.userPassword };
      const { id } = await createRecord(admin, 'User', data);
      removeAfterTest(id);
      return { id, userName, name: data.lastName, token: await requestToken(userName, env.userPassword) };
    });
  },
});
