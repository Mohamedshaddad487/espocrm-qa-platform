// Writes .env with random passwords. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  console.log('.env already exists, nothing changed.');
  process.exit(0);
}

const names = ['ESPOCRM_DB_PASSWORD', 'ESPOCRM_ADMIN_PASSWORD', 'ESPOCRM_USER_PASSWORD'];
const entries = names.map((name) => [name, randomBytes(18).toString('base64url')]);

if (process.env.GITHUB_ACTIONS) {
  for (const [, value] of entries) console.log(`::add-mask::${value}`);
}

writeFileSync('.env', entries.map(([name, value]) => `${name}=${value}\n`).join(''));
console.log(`.env created with random values for ${names.join(', ')}.`);
