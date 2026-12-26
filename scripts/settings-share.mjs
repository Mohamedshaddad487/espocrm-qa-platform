// CI splits the settings project over several jobs. This prints the test files of one of them.
// `--shard` of Playwright counts tests, and a few of these tests wait for more than a minute, so
// this divides the files by their expected time instead. A new file or test needs no change here.
// A file always stays whole, because its tests can depend on each other.
// Usage: node scripts/settings-share.mjs <job>/<number of jobs>
import { execFileSync } from 'node:child_process';

// Seconds that a test takes in CI, with the clean-up after it. The slow tests are named by the start
// of their title. A wrong or missing value only makes a run longer.
const usual = 5;
const slow = { 'M1:': 100, 'AUTH-07.1:': 80 };

const [job, jobs] = (process.argv[2] ?? '').split('/').map(Number);
if (!(Number.isInteger(job) && Number.isInteger(jobs) && job >= 1 && job <= jobs)) {
  throw new Error('Usage: node scripts/settings-share.mjs <job>/<number of jobs>, for example 1/2');
}

const list = execFileSync(
  process.execPath,
  ['node_modules/@playwright/test/cli.js', 'test', '--list', '--project=settings', '--no-deps', '--reporter=json'],
  // Without this variable, the report goes to standard output.
  { encoding: 'utf8', env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: undefined } },
);

const secondsOf = (title) => slow[Object.keys(slow).find((start) => title.startsWith(start))] ?? usual;
const sum = (suite) =>
  [...(suite.specs ?? []).map(({ title }) => secondsOf(title)), ...(suite.suites ?? []).map(sum)].reduce(
    (total, seconds) => total + seconds,
    0,
  );
const files = JSON.parse(list).suites.map((suite) => ({ file: suite.file, seconds: sum(suite) }));

// The longest file first, each to the job that has the least to do so far.
files.sort((a, b) => b.seconds - a.seconds || (a.file < b.file ? -1 : 1));
const shares = Array.from({ length: jobs }, () => ({ files: [], seconds: 0 }));
for (const { file, seconds } of files) {
  const share = shares.reduce((least, next) => (next.seconds < least.seconds ? next : least));
  share.files.push(file);
  share.seconds += seconds;
}

console.error(shares.map(({ files, seconds }, i) => `${i + 1}: about ${seconds} s, ${files.join(' ')}`).join('\n'));
if (shares[job - 1].files.length === 0) throw new Error(`Job ${job} has no file. Use fewer jobs.`);
console.log(shares[job - 1].files.join(' '));
