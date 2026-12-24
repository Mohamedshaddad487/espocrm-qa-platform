import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test as base } from '@playwright/test';

// Each test runs the real command in a folder with a small matrix, next to a server that answers like
// the GitHub API. The invented tickets are #101 (closed), #102 (open), and #103, an epic with a v1 case.
const script = path.resolve(__dirname, '../../scripts/coverage-check.mjs');
const repository = 'Mohamedshaddad487/espocrm-qa-platform';
const ticket = (number: number) => `[#${number}](https://github.com/${repository}/issues/${number})`;
const testFile = '[`tests/demo.spec.ts`](../tests/demo.spec.ts)';

const files = {
  'docs/coverage-matrix.md': `# Coverage matrix

| Row | Feature | Ticket | Test cases | Checked by | State |
|---|---|---|---|---|---|
| X1 | Case of v1 | ${ticket(101)} | [X1](test-cases/demo.md#x1) | Manual | Manual, not executed |
| DEMO-01 | Search | ${ticket(101)} | [DEMO-01.1 to DEMO-01.3](test-cases/demo.md) | ${testFile} | Automated |
| DEMO-02 | Printing | ${ticket(101)} | [DEMO-02.1 and DEMO-02.2](test-cases/demo.md) | ${testFile}, manual: DEMO-02.2 | Manual, not executed |
| DEMO-03 | Text messages | ${ticket(101)} | - | - | Excluded: needs a paid service |
| DEMO-04 | Import | ${ticket(102)} | - | - | Planned |
`,
  'docs/test-cases/demo.md': `## X1: Case of v1

| Case | Steps |
|---|---|
| DEMO-01.1 | Search |
| DEMO-01.2 | Search |
| DEMO-01.3 | Search |
| DEMO-02.1 | Print |
| DEMO-02.2 | Print |
`,
  'tests/demo.spec.ts': `test.describe('DEMO-01.3: group', () => {});
/* test('DEMO-01.3: old', () => {}); */
  // test('DEMO-01.3: old', () => {});
test.fixme('DEMO-01.3: unfinished', () => {});
open(); // test('DEMO-01.3: old', () => {});
route('**/api/**');
test('DEMO-01.1: first', () => {});
route('**/api');
test('DEMO-01.2: second', () => {});
test('DEMO-01.3: third', () => {});
test('DEMO-02.1: fourth', () => {});
`,
};
type FileName = keyof typeof files;

const table = (...rows: string[]) =>
  ['### What to build', '', '| Row | Feature | What to cover | Layer |', '|---|---|---|---|', ...rows, '', 'End'].join('\r\n');
const issue = (number: number, body: string | null, more = {}) => ({
  number,
  body,
  state: 'open',
  author_association: 'OWNER',
  ...more,
});
const firstPage = [
  issue(100, null),
  // The last row is in a table of its own, with another header.
  issue(101, `${table('| DEMO-01 | Search | a | UI |', '| DEMO-02 | Printing | b | UI |')}\r\n\r\n|ID|Name|\r\n|---|---|\r\n|DEMO-03|Text messages|`, {
    state: 'closed',
  }),
];
const secondPage = [
  issue(102, table('| DEMO-04 | Import | d | UI |')),
  issue(103, '### Already covered by v1\r\n\r\n- #101: Case of v1 (X1)\r\n\r\n### Done when\r\n'),
  // Neither of these is a ticket: a pull request, and an issue that somebody else opened.
  issue(104, table('| DEMO-04 | Import | d | UI |'), { pull_request: {} }),
  issue(105, table('| DEMO-05 | Unwanted | e | UI |'), { author_association: 'NONE' }),
];

const github: RequestListener = (request, response) => {
  const isSecondPage = request.url === '/second-page';
  if (!isSecondPage) response.setHeader('link', `<http://${request.headers.host}/second-page>; rel="next"`);
  response.end(JSON.stringify(isSecondPage ? secondPage : firstPage));
};

interface Options {
  /** Replaces one text in one of the files. */
  change?: [file: FileName, from: string, to: string];
  pullRequestText?: string;
  answer?: RequestListener;
}

const test = base.extend<{ check: (options?: Options) => Promise<{ exitCode: number; output: string }> }>({
  check: async ({}, use, testInfo) => {
    const server = createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    await use(async ({ change, pullRequestText = '', answer = github } = {}) => {
      // Not `testInfo.outputPath`: Playwright gives tests whose titles differ only in punctuation the
      // same folder, and empties it when one of them starts.
      await mkdir(testInfo.project.outputDir, { recursive: true });
      const folder = await mkdtemp(path.join(testInfo.project.outputDir, 'coverage-check-'));
      for (const [name, content] of Object.entries(files)) {
        let text = content;
        if (change?.[0] === name) {
          expect(content, 'the text to replace').toContain(change[1]);
          text = content.replace(change[1], change[2]);
        }
        await mkdir(path.dirname(path.join(folder, name)), { recursive: true });
        await writeFile(path.join(folder, name), text);
      }
      server.removeAllListeners('request').on('request', answer);
      const env = {
        ...process.env,
        GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        GITHUB_TOKEN: '',
        PR_BODY: pullRequestText,
      };
      return new Promise((resolve) => {
        const child = execFile(process.execPath, [script], { cwd: folder, env }, (_error, stdout, stderr) =>
          resolve({ exitCode: child.exitCode ?? -1, output: stdout + stderr }),
        );
      });
    });

    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },
});

const matrix = 'docs/coverage-matrix.md';
const cases = 'docs/test-cases/demo.md';

test('ENV-06.1: a matrix that matches its tickets passes', async ({ check }) => {
  const { exitCode, output } = await check({
    pullRequestText: 'Part of #102. Closes #101. <!-- Closes #102 --> Never write `Closes #102`.\n```\nCloses #102\n```',
  });
  expect(output).toContain('5 rows, 1 automated, 2 manual, 1 excluded, 1 planned');
  expect(exitCode).toBe(0);
});

test.describe('ENV-06.2: a row without a final state fails when its ticket closes', () => {
  test('ENV-06.2: the ticket is closed', async ({ check }) => {
    const { exitCode, output } = await check({ change: [matrix, 'Excluded: needs a paid service', 'Planned'] });
    expect(output).toContain('1 problem(s)');
    expect(output).toContain('DEMO-03: #101 is closed, or this pull request closes it, but the state is still "Planned"');
    expect(exitCode).toBe(1);
  });

  const references = [
    'Closes #102',
    'fixed: #102',
    `Resolves ${repository}#102`,
    `close https://github.com/${repository}/issues/102`,
    'Closes GH-102',
    '_Closes #102_',
    '**Closes:** #102',
  ];
  for (const reference of references) {
    test(`ENV-06.2: the pull request says "${reference}"`, async ({ check }) => {
      const { exitCode, output } = await check({ pullRequestText: `Adds the import.\r\n\r\n${reference}\r\n` });
      expect(output).toContain('1 problem(s)');
      expect(output).toContain('DEMO-04: #102 is closed, or this pull request closes it, but the state is still "Planned"');
      expect(exitCode).toBe(1);
    });
  }
});

test.describe('ENV-06.3 to ENV-06.5: a wrong matrix fails', () => {
  const importRow = `| DEMO-04 | Import | ${ticket(102)} | - | - | Planned |\n`;
  const wrong: { name: string; change: Options['change']; problem: string }[] = [
    { name: 'ENV-06.3: a row is missing', change: [matrix, importRow, ''], problem: 'DEMO-04: the row from #102 is missing' },
    {
      name: 'ENV-06.3: a row is there twice',
      change: [matrix, importRow, importRow + importRow],
      problem: 'DEMO-04: the matrix has this row more than once',
    },
    {
      name: 'ENV-06.3: a row is in no ticket',
      change: [matrix, importRow, importRow + importRow.replace('DEMO-04', 'DEMO-05')],
      problem: 'DEMO-05: no ticket has this row',
    },
    {
      name: 'ENV-06.3: a row names another ticket',
      change: [matrix, `Import | ${ticket(102)}`, `Import | ${ticket(101)}`],
      problem: `DEMO-04: the ticket must be ${ticket(102)}`,
    },
    {
      name: 'ENV-06.3: a row has another feature name',
      change: [matrix, '| Import |', '| Export |'],
      problem: 'DEMO-04: the feature is "Import" in #102, but "Export" here',
    },
    {
      name: 'ENV-06.3: a row has a cell too few',
      change: [matrix, '| - | - | Planned |', '| - | Planned |'],
      problem: 'DEMO-04: the row has 5 cells instead of 6',
    },
    {
      name: 'ENV-06.4: an excluded row has no reason',
      change: [matrix, 'Excluded: needs a paid service', 'Excluded'],
      problem: 'DEMO-03: "Excluded" is not a state',
    },
    {
      name: 'ENV-06.4: an unknown state',
      change: [matrix, '| Planned |', '| Done |'],
      problem: 'DEMO-04: "Done" is not a state',
    },
    {
      name: 'ENV-06.4: a manual row has no test case',
      change: [matrix, 'Planned |', 'Manual, not executed |'],
      problem: 'DEMO-04: the state is "Manual, not executed", but there are no test cases',
    },
    {
      name: 'ENV-06.4: an automated row has no test case',
      change: [matrix, 'Planned |', 'Automated |'],
      problem: 'DEMO-04: the state is "Automated", but there are no test cases',
    },
    {
      name: 'ENV-06.4: an automated case has no test',
      change: ['tests/demo.spec.ts', "\ntest('DEMO-01.3: third'", "\ntest('another'"],
      problem: 'DEMO-01: no test in the files under "Checked by" has a title that starts with "DEMO-01.3: "',
    },
    {
      name: 'ENV-06.4: an automated case of a manual row has no test',
      change: ['tests/demo.spec.ts', "test('DEMO-02.1: fourth'", "test('another'"],
      problem: 'DEMO-02: no test in the files under "Checked by" has a title that starts with "DEMO-02.1: "',
    },
    {
      name: 'ENV-06.4: a partly manual row links no test',
      change: [matrix, `${testFile}, manual: DEMO-02.2`, 'manual: DEMO-02.2'],
      problem: 'DEMO-02: no test in the files under "Checked by" has a title that starts with "DEMO-02.1: "',
    },
    {
      name: 'ENV-06.4: a linked test file does not exist',
      change: [matrix, `${testFile}, manual: DEMO-02.2`, `${testFile}, [old](../tests/old.spec.ts), manual: DEMO-02.2`],
      problem: 'DEMO-02: tests/old.spec.ts does not exist',
    },
    {
      name: 'ENV-06.4: a test case belongs to no row',
      change: [cases, '| DEMO-02.2 | Print |\n', '| DEMO-02.2 | Print |\n| DEMO-20.1 | Print |\n'],
      problem: 'DEMO-20.1 is in docs/test-cases, but its row is not in the matrix',
    },
    {
      name: 'ENV-06.5: a range ends one case too early',
      change: [matrix, 'to DEMO-01.3', 'to DEMO-01.2'],
      problem: 'DEMO-01: DEMO-01.3 is in docs/test-cases, but not in the matrix',
    },
    {
      name: 'ENV-06.5: a case inside a range does not exist',
      change: [cases, '| DEMO-01.2 | Search |\n', ''],
      problem: 'DEMO-01: DEMO-01.2 is not a case of this row in docs/test-cases',
    },
  ];
  for (const { name, change, problem } of wrong) {
    test(name, async ({ check }) => {
      const { exitCode, output } = await check({ change });
      expect(output).toContain('1 problem(s)');
      expect(output).toContain(problem);
      expect(exitCode).toBe(1);
    });
  }
});

test.describe('ENV-06.6: without the tickets, the check reports no result', () => {
  const failures: { name: string; answer: RequestListener; reason: string }[] = [
    {
      name: 'the rate limit is used up',
      answer: (_request, response) => response.writeHead(403, { 'x-ratelimit-remaining': '0' }).end('{}'),
      reason: 'GitHub answered 403. Requests left in the rate limit: 0.',
    },
    {
      name: 'the second page fails',
      answer: (request, response) =>
        request.url === '/second-page' ? response.writeHead(502).end() : github(request, response),
      reason: 'GitHub answered 502.',
    },
    { name: 'the connection breaks', answer: (request) => request.socket.destroy(), reason: 'fetch failed' },
    { name: 'the answer is not JSON', answer: (_request, response) => response.end('<html>'), reason: 'JSON' },
    { name: 'there are no tickets', answer: (_request, response) => response.end('[]'), reason: 'no ticket with rows' },
  ];
  for (const { name, answer, reason } of failures) {
    test(`ENV-06.6: ${name}`, async ({ check }) => {
      const { exitCode, output } = await check({ answer });
      expect(output).toContain('NOT CHECKED');
      expect(output).toContain(reason);
      expect(output).not.toContain('problem(s)');
      expect(exitCode).toBe(2);
    });
  }
});
