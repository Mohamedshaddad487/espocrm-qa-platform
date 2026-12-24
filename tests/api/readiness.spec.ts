import { docker } from '../../src/docker';
import { expect, test as base } from '../../src/fixtures';

/** Runs the health check of a container inside it, as Docker does. */
async function runHealthCheck(container: string): Promise<string> {
  const check = await docker('inspect', '--format', '{{json .Config.Healthcheck.Test}}', container);
  const [, command] = JSON.parse(check) as [string, string];
  return docker('exec', container, 'sh', '-c', `if ${command}; then echo ready; else echo not ready; fi`);
}

async function statusInside(container: string, path: string): Promise<string> {
  const options = ['-s', '-o', '/dev/null', '-w', '%{http_code}'];
  return docker('exec', container, 'curl', ...options, `http://127.0.0.1${path}`);
}

const test = base.extend<{ uninstalled: string }>({
  /** ID of a new container with EspoCRM that is not installed. It has no network and no volume. */
  uninstalled: async ({}, use) => {
    const container = await docker('compose', 'run', '--detach', '--rm', 'app-uninstalled');
    await use(container);
    await docker('rm', '--force', '--volumes', container);
  },
});

test('ENV-03.1: an installed instance is ready, and its API answers', async ({ request }) => {
  const container = await docker('compose', 'ps', '--quiet', 'app');
  expect(await runHealthCheck(container)).toBe('ready');
  await expect(await request.get('/api/v1/Settings')).toHaveStatus(200);
});

test('ENV-03.2: an instance that is not installed answers with a redirect, but is not ready', async ({
  uninstalled,
}) => {
  // curl fails until the web server of the new container has started.
  await expect(async () => expect(await statusInside(uninstalled, '/')).toBe('302')).toPass({ timeout: 20_000 });
  expect(await runHealthCheck(uninstalled)).toBe('not ready');
  expect(await statusInside(uninstalled, '/api/v1/Settings')).toBe('500');
});
