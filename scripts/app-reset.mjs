// Wipes and reinstalls EspoCRM for this checkout, and returns only when it answers over HTTP.
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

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
const containers = docker(['compose', 'ps', '--all', '--quiet'], 'pipe').split(/\s+/).filter(Boolean);
if (containers.length > 0) {
  const label = '{{index .Config.Labels "com.docker.compose.project.working_dir"}}';
  const folders = docker(['inspect', '--format', label, ...containers], 'pipe').trim().split(/\r?\n/);
  const other = folders.find((folder) => !isThisFolder(folder));
  if (other !== undefined) {
    console.error(`Nothing was removed: these containers belong to another checkout, in ${other}.`);
    console.error('Set a different COMPOSE_PROJECT_NAME and ESPOCRM_PORT in the .env of this one.');
    process.exit(1);
  }
}

docker(['compose', 'down', '--volumes', '--remove-orphans']);
docker(['compose', 'up', '--detach', '--wait', '--wait-timeout', '300']);
