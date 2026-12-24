import { expect, test } from '@playwright/test';
import { createTransport, type SendMailOptions } from 'nodemailer';
import { env } from './env';
import { randomSuffix } from './names';

/** How EspoCRM reaches the mail server. EspoCRM accepts it because scripts/app-reset.mjs allows it. */
export const mailServer = { host: 'mail', smtpPort: 3025, imapPort: 3143 };

/** A mailbox on the test mail server. The address is also the user name. */
export interface Mailbox {
  address: string;
  password: string;
}

/** A message as the mail server keeps it. */
export interface ReceivedMessage {
  subject: string;
  /** The whole message as it was sent, with headers and encoded text. */
  mimeMessage: string;
}

/** An address no other test uses. The mail server accepts mail for any address. */
export function uniqueAddress(): string {
  return `test-${randomSuffix()}@example.com`;
}

/** Without the tag, a test would also run, and fail, on an instance without the mail server. */
function requireMailTag(): void {
  if (!test.info().tags.includes('@mail')) throw new Error('A test that uses the mail server needs the tag @mail.');
}

async function mailApi(path: string, init?: RequestInit): Promise<Response> {
  requireMailTag();
  try {
    return await fetch(`${env.mailApiURL}/api/${path}`, init);
  } catch (error) {
    throw new Error(
      'The test mail server does not answer. Run "npm run app:reset", or set ESPOCRM_MAIL=off to leave out the tests that need it.',
      { cause: error },
    );
  }
}

/** Creates a mailbox with its own random password. */
export async function createMailbox(): Promise<Mailbox> {
  const mailbox = { address: uniqueAddress(), password: randomSuffix() };
  const response = await mailApi('user', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: mailbox.address, login: mailbox.address, password: mailbox.password }),
  });
  if (!response.ok) throw new Error(`The mail server answered ${response.status} to a new mailbox.`);
  return mailbox;
}

/** Sends a message to the mail server, as someone outside EspoCRM would. */
export async function sendMail(message: SendMailOptions): Promise<void> {
  requireMailTag();
  const transport = createTransport({ host: '127.0.0.1', port: env.mailSmtpPort, ignoreTLS: true });
  await transport.sendMail(message);
}

/** Reads the inbox of any address. */
export async function readMessages(address: string): Promise<ReceivedMessage[]> {
  const response = await mailApi(`user/${encodeURIComponent(address)}/messages/INBOX`);
  if (response.ok) return (await response.json()) as ReceivedMessage[];

  const reason = await response.text();
  // An address has no mailbox before its first message.
  if (response.status === 400 && reason.includes('not found')) return [];
  throw new Error(`The mail server answered ${response.status} for the inbox of ${address}: ${reason}`);
}

/** Waits until a message with this subject is in the inbox of the address, and returns it. */
export async function waitForMessage(address: string, subject: string): Promise<ReceivedMessage> {
  let message: ReceivedMessage | undefined;
  await expect(async () => {
    message = (await readMessages(address)).find((received) => received.subject === subject);
    expect(message, `a message "${subject}" for ${address}`).toBeDefined();
  }).toPass({ timeout: 15_000 });
  return message!;
}

/** The fields of an Email Account in EspoCRM that sends from and fetches to a mailbox. */
export function emailAccountFields({ address, password }: Mailbox) {
  return {
    name: address,
    emailAddress: address,
    status: 'Active',
    useImap: true,
    host: mailServer.host,
    port: mailServer.imapPort,
    security: '',
    username: address,
    password,
    monitoredFolders: ['INBOX'],
    // Required by EspoCRM, which fetches no mail from before this day.
    fetchSince: new Date().toISOString().slice(0, 10),
    useSmtp: true,
    smtpHost: mailServer.host,
    smtpPort: mailServer.smtpPort,
    smtpSecurity: '',
    smtpAuth: true,
    smtpUsername: address,
    smtpPassword: password,
  };
}
