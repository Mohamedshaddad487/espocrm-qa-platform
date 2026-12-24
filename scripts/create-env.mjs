// Adds a random value to .env for each password that is not there yet. Existing lines are kept.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const names = ['ESPOCRM_DB_PASSWORD', 'ESPOCRM_ADMIN_PASSWORD', 'ESPOCRM_USER_PASSWORD'];

const current = existsSync('.env') ? readFileSync('.env', 'utf8') : '';
const missing = names.filter((name) => !new RegExp(`^${name}=.`, 'm').test(current));

const lines = missing.map((name) => {
  // Hex has only digits and letters, so no value can start with "-" and be taken for an option.
  const value = randomBytes(18).toString('hex');
  if (process.env.GITHUB_ACTIONS) console.log(`::add-mask::${value}`);
  return `${name}=${value}\n`;
});

const separator = current === '' || current.endsWith('\n') ? '' : '\n';
if (missing.length > 0) writeFileSync('.env', current + separator + lines.join(''));
console.log(missing.length > 0 ? `Added to .env: ${missing.join(', ')}.` : '.env is complete, nothing changed.');
