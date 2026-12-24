import type { APIRequestContext } from '@playwright/test';
import { createRecord as createAdminRecord } from '../../src/api';
import { expect, test } from '../../src/fixtures';
import { runJob } from '../../src/jobs';

// These jobs work on the records of every test, so they run in this project, where no other test
// runs at the same time. See "Tests that run a background job" in docs/test-plan.md.

interface JobRecord {
  id: string;
  status: string;
}

/** The newest record that EspoCRM keeps about a run of this job. */
async function lastRun(admin: APIRequestContext, name: string): Promise<JobRecord | undefined> {
  const answer = await admin.get('Job', {
    params: {
      orderBy: 'number',
      order: 'desc',
      maxSize: 1,
      'where[0][type]': 'equals',
      'where[0][attribute]': 'job',
      'where[0][value]': name,
    },
  });
  await expect(answer).toHaveStatus(200);
  return ((await answer.json()) as { list: JobRecord[] }).list[0];
}

test('ENV-02.1: a job does its work when a test runs it, and not before', async ({ api, createRecord }) => {
  const article = { status: 'Published', publishDate: '2026-01-01' };
  const expired = await createRecord('KnowledgeBaseArticle', { ...article, expirationDate: '2026-01-02' });
  const current = await createRecord('KnowledgeBaseArticle', article);
  expect(expired.status).toBe('Published');

  await runJob('ControlKnowledgeBaseArticleStatus');

  const statusOf = async (id: string) =>
    ((await (await api.get(`KnowledgeBaseArticle/${id}`)).json()) as { status: string }).status;
  expect(await statusOf(expired.id)).toBe('Archived');
  expect(await statusOf(current.id)).toBe('Published');
});

for (const name of [
  'SendEmailReminders',
  'SubmitPopupReminders',
  'SendEmailNotifications',
  'ProcessMassEmail',
  'SendScheduledEmails',
  'ProcessWebhookQueue',
  'Cleanup',
]) {
  test(`ENV-02.2: the job ${name} runs on demand`, async ({ admin }) => {
    const before = await lastRun(admin, name);
    await runJob(name);
    const after = await lastRun(admin, name);
    expect(after?.id).not.toBe(before?.id);
    expect(after?.status).toBe('Success');
  });
}

test('ENV-02.3: a job that cannot run stops the test with the reason', async () => {
  await expect(runJob('NoSuchJob')).rejects.toThrow("Job 'NoSuchJob' not found");
  await expect(runJob('')).rejects.toThrow('No job ran for the name ""');
  await expect(runJob('CheckEmailAccounts')).rejects.toThrow('No target');
  const noRecord = { type: 'EmailAccount', id: 'no-such-account' };
  await expect(runJob('CheckEmailAccounts', noRecord)).rejects.toThrow('CheckEmailAccounts job failed, no-such-account');
});

test('ENV-02.4: only the administrator can see jobs and change their schedule', async ({
  admin,
  apiAs,
  createPortalUser,
  uniqueName,
}) => {
  const scheduledJob = await createAdminRecord(admin, 'ScheduledJob', {
    name: uniqueName('Job'),
    job: 'Dummy',
    status: 'Inactive',
    scheduling: '0 0 1 1 *',
  });
  const path = `ScheduledJob/${scheduledJob.id}`;

  for (const user of ['salesManagerA' as const, await createPortalUser({})]) {
    const other = await apiAs(user);
    await expect(await other.get('App/user')).toHaveStatus(200);
    await expect(await other.get('Job')).toHaveStatus(403);
    await expect(await other.put(path, { data: { scheduling: '0 0 2 2 *' } })).toHaveStatus(403);
    expect(await (await admin.get(path)).json()).toMatchObject({ scheduling: '0 0 1 1 *' });
  }

  // The same requests work for the administrator.
  await expect(await admin.get('Job')).toHaveStatus(200);
  await expect(await admin.put(path, { data: { scheduling: '0 0 2 2 *' } })).toHaveStatus(200);
});
