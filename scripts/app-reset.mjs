// Wipes and reinstalls EspoCRM for this checkout, and returns only when its API answers.
// Also starts the test mail server, unless ESPOCRM_MAIL is "off".
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const withMail = process.env.ESPOCRM_MAIL !== 'off';

function docker(args, stdout = 'inherit') {
  const result = spawnSync('docker', args, { encoding: 'utf8', stdio: ['ignore', stdout, 'inherit'] });
  if (result.error) console.error(`Docker did not start: ${result.error.message}`);
  if (result.status !== 0) process.exit(result.status ?? 1);
  return result.stdout;
}

function isThisFolder(folder) {
  try {
    return realpathSync.native(folder) === realpathSync.native('.');
  } catch {
    return false;
  }
}

// Docker Compose names a project after its folder, so two checkouts in folders with the same name
// share one project. Without this check, a reset in one would wipe the other.
const containers = docker(['compose', '--profile', '*', 'ps', '--all', '--quiet'], 'pipe').split(/\s+/).filter(Boolean);
if (containers.length > 0) {
  const label = '{{index .Config.Labels "com.docker.compose.project.working_dir"}}';
  const folders = docker(['inspect', '--format', label, ...containers], 'pipe').trim().split(/\r?\n/);
  const other = folders.find((folder) => !isThisFolder(folder));
  if (other !== undefined) {
    console.error(`Nothing was removed: these containers belong to another checkout, in ${other}.`);
    console.error('Set a different COMPOSE_PROJECT_NAME and other ports in the .env of this one. See README.md.');
    process.exit(1);
  }
}

// All profiles, or `down` would leave the mail server and the containers of the readiness test.
docker(['compose', '--profile', '*', 'down', '--volumes', '--remove-orphans']);
const profile = withMail ? ['--profile', 'mail'] : [];
docker(['compose', ...profile, 'up', '--detach', '--wait', '--wait-timeout', '300']);

if (withMail) {
  // EspoCRM refuses mail servers inside a private network, except the addresses on this list.
  // An ESPOCRM_CONFIG_ variable in compose.yaml cannot hold a list. As in src/mail.ts.
  const addresses = JSON.stringify(['mail:3025', 'mail:3143']);
  const setConfig = ['php', 'command.php', 'config:set', 'emailServerAllowedAddressList', addresses, '--type=json'];
  docker(['compose', 'exec', '-T', '--user', 'www-data', 'app', ...setConfig]);
  // The web server caches the old configuration for up to two seconds, and a settings change in that
  // time would write it back without the list. This clears the cache and refuses no request.
  docker(['compose', 'exec', '-T', 'app', 'apache2ctl', 'graceful']);
}
