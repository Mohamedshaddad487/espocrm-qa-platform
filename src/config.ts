import { docker } from './docker';

const inApp = ['compose', 'exec', '-T', 'app'];
// As the user of the web server. As root, the command could leave files that the server cannot change.
const command = ['compose', 'exec', '-T', '--user', 'www-data', 'app', 'php', 'command.php'];

/**
 * The limit of failed logins that the instance was installed with, from `compose.yaml`. Not from the
 * configuration: after a killed run, that could still have the limit of a test.
 */
export async function installedLoginLimit(): Promise<number> {
  return Number(await docker(...inApp, 'printenv', 'ESPOCRM_CONFIG_AUTH_MAX_FAILED_ATTEMPT_NUMBER'));
}

/**
 * Sets how many failed logins EspoCRM allows from one IP address, and throws if that does not work.
 * `GET Settings` does not return this limit, so nothing restores it by itself: see "Tests that change
 * a system-wide setting" in docs/test-plan.md.
 */
export async function setLoginLimit(limit: number): Promise<void> {
  const name = 'authMaxFailedAttemptNumber';
  await docker(...command, 'config:set', name, String(limit), '--type=int');
  const saved = await docker(...command, 'config:get', name);
  if (saved !== String(limit)) throw new Error(`The limit of failed logins is ${saved} and not ${limit}.`);
  // The web server caches the old configuration for up to two seconds, and a settings change in that
  // time would write the old limit back. This clears the cache, as in scripts/app-reset.mjs.
  await docker(...inApp, 'apache2ctl', 'graceful');
}
