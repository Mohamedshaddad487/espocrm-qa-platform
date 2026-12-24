import type { APIRequestContext } from '@playwright/test';
import { readJson } from './api';
import { messageText, readMessages, waitForMessage } from './mail';

// A link in a mail is a secret. See "Tests that need mail" in docs/test-plan.md.

/** The link in the newest mail with this subject. EspoCRM sends the mail before it answers. */
export async function receivedLink(address: string, subject = 'Password Change Request'): Promise<string> {
  await waitForMessage(address, subject);
  const mails = (await readMessages(address)).filter((mail) => mail.subject === subject);
  const link = /<(http[^>]+)>/.exec(messageText(mails.at(-1)!))?.[1];
  if (!link) throw new Error('The password mail has no link.');
  return link;
}

export function requestId(link: string): string {
  const id = new URL(link).searchParams.get('id');
  if (!id) throw new Error('The link in the password mail has no request ID.');
  return id;
}

/** In how many hours EspoCRM will remove the link that was requested last. */
export async function hoursUntilRemoval(admin: APIRequestContext): Promise<number> {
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
