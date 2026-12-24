// CI splits the suite into several jobs. This compares the list of all tests with the results of
// those jobs, and fails unless every test ran in exactly one of them. Without it, a project or a
// shard that no job runs would not be noticed, because all jobs would still pass.
// Usage: node scripts/all-tests-ran.mjs <list.json> <results.json>...
import { readFileSync } from 'node:fs';

/** Name of every test in a JSON report of Playwright, with the number of times it was tried. */
function readTests(file) {
  const tests = [];
  const visit = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      for (const { projectName, results } of spec.tests) {
        // Each job prepares its own EspoCRM, so setup runs in several jobs.
        if (projectName === 'setup') continue;
        tests.push({ name: `[${projectName}] ${[...titles, spec.title].join(' › ')}`, tries: results.length });
      }
    }
    for (const child of suite.suites ?? []) visit(child, [...titles, child.title]);
  };
  visit({ suites: JSON.parse(readFileSync(file, 'utf8')).suites }, []);
  return tests;
}

const [listFile, ...resultFiles] = process.argv.slice(2);
const runs = new Map(readTests(listFile).map(({ name }) => [name, 0]));
const problems = [];
if (runs.size === 0) problems.push('The list has no tests.');

for (const file of resultFiles) {
  const ran = readTests(file).filter(({ tries }) => tries > 0);
  console.log(`${file}: ${ran.length} tests`);
  for (const { name } of ran) {
    if (runs.has(name)) runs.set(name, runs.get(name) + 1);
    else problems.push(`Not in the list: ${name}`);
  }
}
for (const [name, count] of runs) if (count !== 1) problems.push(`Ran in ${count} jobs: ${name}`);

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error('Every test must run in exactly one job. See the matrix in .github/workflows/tests.yml.');
  process.exit(1);
}
console.log(`All ${runs.size} tests ran, each in exactly one job.`);
