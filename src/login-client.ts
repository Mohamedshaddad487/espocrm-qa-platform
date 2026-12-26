import { docker, dockerWithEnv } from './docker';
import { test as base } from './fixtures';

/** Sends requests from an IP address of its own. All tests share another address. */
interface LoginClient {
  address: string;
  /** Like `accessStatus` in src/api.ts, from this address. */
  accessStatus: (headers: Record<string, string>, portalId?: string) => Promise<number>;
}

// curl reads the headers from its input, so that no secret is in a command.
const script = `printf '%s' "$REQUEST_HEADERS" | curl -s -o /dev/null -w '%{http_code}' -H @- "$@"`;

async function sendFrom(container: string, headers: Record<string, string>, ...curlArgs: string[]): Promise<number> {
  const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}`);
  const status = await dockerWithEnv(
    { REQUEST_HEADERS: lines.join('\n') },
    ...['exec', '--env', 'REQUEST_HEADERS', container, 'sh', '-c', script, 'sh', ...curlArgs],
  );
  return Number(status);
}

/**
 * Like `accessStatus` in src/api.ts, from any address that starts with 127. The container of EspoCRM
 * sends the request to itself, because a container on the network cannot choose its address.
 */
export async function accessStatusFromLoopback(address: string, headers: Record<string, string>): Promise<number> {
  const app = await docker('compose', 'ps', '--quiet', 'app');
  return sendFrom(app, headers, '--interface', address, 'http://127.0.0.1/api/v1/App/user');
}

export const test = base.extend<{ loginClient: LoginClient }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
  loginClient: async ({}, use) => {
    const container = await docker('compose', 'run', '--detach', '--rm', 'login-client');
    const format = '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}';
    await use({
      address: await docker('inspect', '--format', format, container),
      accessStatus: (headers, portalId) => {
        const root = portalId ? `portal-access/${portalId}/` : '';
        return sendFrom(container, headers, `http://app/api/v1/${root}App/user`);
      },
    });
    await docker('rm', '--force', '--volumes', container);
  },
});
