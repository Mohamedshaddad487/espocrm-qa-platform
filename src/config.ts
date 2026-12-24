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
export function setLoginLimit(limit: number): Promise<void> {
  return setParameter('authMaxFailedAttemptNumber', String(limit), 'int');
}

/**
 * Sets how long the link of a password recovery works, such as `10 seconds`. `null` stands for the
 * default of EspoCRM, 3 hours, which a new instance has. It counts for links that are requested later.
 * As with the limit of failed logins, nothing restores it by itself.
 */
export function setRecoveryLinkLifetime(lifetime: string | null): Promise<void> {
  // Only the type "auto" can take a value away.
  return setParameter('passwordRecoveryRequestLifetime', String(lifetime), lifetime === null ? 'auto' : 'string');
}

/**
 * Turns off, for all administrators, logging in as another User, or on again as on a new instance.
 * As with the limit of failed logins, nothing restores it by itself.
 */
export function disableLoginAsAnotherUser(disabled: boolean): Promise<void> {
  return setParameter('authAnotherUserDisabled', disabled ? 'true' : 'null', disabled ? 'bool' : 'auto');
}

/** Sets a config parameter, and throws if it does not have the value afterwards. */
async function setParameter(name: string, value: string, type: 'int' | 'string' | 'bool' | 'auto'): Promise<void> {
  await docker(...command, 'config:set', name, value, `--type=${type}`);
  const saved = await docker(...command, 'config:get', name);
  if (saved !== value) throw new Error(`The config parameter ${name} is "${saved}" and not "${value}".`);
  // The web server caches the old configuration for up to two seconds, and a settings change in that
  // time would write the old value back. This clears the cache, as in scripts/app-reset.mjs. A page that
  // is already open can keep its connection to the old cache, so check the effect in a new page.
  await docker(...inApp, 'apache2ctl', 'graceful');
}
