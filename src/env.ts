import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '..');
const envFile = path.join(root, '.env');

// Variables that are already set win over .env, as they do for Docker Compose.
if (existsSync(envFile)) process.loadEnvFile(envFile);

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Run "npm run env:create" first.`);
  return value;
}

export const env = {
  // 127.0.0.1 and not localhost: localhost can add seconds per connection on Windows.
  baseURL: `http://127.0.0.1:${process.env.ESPOCRM_PORT || '8090'}`,
  /** The test mail server, for tests tagged `@mail`: its REST API, and its port for incoming mail. */
  mailApiURL: `http://127.0.0.1:${process.env.ESPOCRM_MAIL_API_PORT || '8091'}`,
  mailSmtpPort: Number(process.env.ESPOCRM_MAIL_SMTP_PORT || '3025'),
  /** False when the instance runs without the mail server. Tests tagged `@mail` are then left out. */
  withMail: process.env.ESPOCRM_MAIL !== 'off',
  adminUserName: 'admin',
  adminPassword: required('ESPOCRM_ADMIN_PASSWORD'),
  userPassword: required('ESPOCRM_USER_PASSWORD'),
};

/** Git-ignored folder for login state and API credentials. Never upload it. */
export const authDir = path.join(root, '.auth');
