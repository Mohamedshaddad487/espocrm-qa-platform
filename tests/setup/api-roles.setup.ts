import { mkdirSync, writeFileSync } from 'node:fs';
import { test as setup } from '@playwright/test';
import { openAdminApi, type EspoRecord } from '../../src/api';
import { authDir } from '../../src/env';
import { expect } from '../../src/fixtures';
import { randomSuffix } from '../../src/names';
import { apiRoles, apiRolesFile } from '../api/api-roles';

setup('create the roles of the API record tests', async () => {
  setup.setTimeout(120_000);
  const admin = await openAdminApi();
  const run = randomSuffix();
  const ids: Record<string, string> = {};
  for (const [name, definition] of Object.entries(apiRoles)) {
    const response = await admin.post('Role', { data: { name: `${name} ${run}`, ...definition } });
    await expect(response).toHaveStatus(200);
    ids[name] = ((await response.json()) as EspoRecord).id;
  }
  mkdirSync(authDir, { recursive: true });
  writeFileSync(apiRolesFile, JSON.stringify(ids, null, 2));
  await admin.dispose();
});
