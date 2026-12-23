import { docker } from './docker';

/** The record a job works on. Only some jobs need one, for example those that fetch mail. */
export interface JobTarget {
  type: string;
  id: string;
}

/**
 * Runs one background job of EspoCRM now and returns when it has finished. Throws with EspoCRM's
 * reason if there is no such job or the job fails. Nothing else runs jobs here: there is no cron.
 * That a job has finished does not say what it did, so check its result as well.
 *
 * A job without a target handles the waiting records of every test, so a test that runs one belongs
 * in the `settings` project: see "Tests that run a background job" in docs/test-plan.md.
 */
export async function runJob(name: string, target?: JobTarget): Promise<void> {
  const options = target ? [`--target-type=${target.type}`, `--target-id=${target.id}`] : [];
  // As the user of the web server. As root, a job could leave files that the server cannot change.
  const inApp = ['compose', 'exec', '-T', '--user', 'www-data', 'app'];
  // Without a limit inside the container, a job that hangs would go on after its test has ended.
  // A job stopped by the limit throws too, but without a reason from EspoCRM.
  const limited = ['timeout', '20', 'php', 'command.php', 'run-job'];
  const output = await docker(...inApp, ...limited, name, ...options);
  // Without a job name, the command prints its usage and still ends without an error.
  if (!output.includes('has been executed')) throw new Error(`No job ran for the name "${name}". ${output}`);
}
