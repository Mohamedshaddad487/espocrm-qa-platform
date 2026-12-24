import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(__dirname, '..');

/**
 * Runs a Docker command in the folder of `compose.yaml` and returns what it prints. If it fails, the
 * error has the arguments and the whole output, and reaches the public CI log. So never pass a
 * password, and never use a command that prints one, such as `docker compose config`.
 */
export function docker(...args: string[]): Promise<string> {
  return dockerWithEnv({}, ...args);
}

/**
 * The same with environment variables, which never reach the log. To pass a secret into a container,
 * put it in `variables` and only its name in `docker exec --env`.
 */
export async function dockerWithEnv(variables: Record<string, string>, ...args: string[]): Promise<string> {
  try {
    return (await run('docker', args, { cwd: root, env: { ...process.env, ...variables } })).stdout.trim();
  } catch (error) {
    const { stdout = '', stderr = '' } = error as { stdout?: string; stderr?: string };
    throw new Error(`docker ${args.join(' ')} failed. ${stdout}${stderr}`.trim(), { cause: error });
  }
}
