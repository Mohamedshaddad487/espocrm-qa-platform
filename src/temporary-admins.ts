import { expect } from '@playwright/test';
import { createRecord, readJson, requestToken, type EspoRecord } from './api';
import type { TestUser } from './builders';
import { env } from './env';
import { test as base } from './fixtures';
import { randomSuffix } from './names';

/** For tests that create another administrator. None of them may stay after the test. */
export const test = base.extend<{
  /** Deletes this User after the test, also after a failure, and checks that it is gone. */
  removeAfterTest: (userId: string) => void;
  /** Creates another administrator, who is deleted after the test. */
  createAdmin: () => Promise<TestUser>;
}>({
  removeAfterTest: async ({ admin }, use) => {
    const ids = new Set<string>();
    await use((id) => ids.add(id));
    const isDeleted = async (id: string) => (await readJson<EspoRecord>(await admin.get(`User/${id}`))).deleted;
    for (const id of ids) {
      if (!(await isDeleted(id))) await admin.delete(`User/${id}`);
      expect.soft(await isDeleted(id), `the User ${id} is deleted after the test`).toBe(true);
    }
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
