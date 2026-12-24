// Checks docs/coverage-matrix.md against the tickets on GitHub and the test cases in this checkout.
// The rules are in that file. Exit code 1 means that the matrix has a problem, and exit code 2 that
// the tickets could not be read, so nothing was checked.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const repository = 'Mohamedshaddad487/espocrm-qa-platform';
const matrixFile = 'docs/coverage-matrix.md';
const casesFolder = 'docs/test-cases';
const state = /^(Planned|Automated|Manual, not executed|Manual, executed|Excluded: \S.*)$/;

/** The cells of each row of the matrix. */
function matrixRows(markdown) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith('| Row | Feature |'));
  if (start === -1) return [];
  const rows = lines.slice(start + 2);
  const end = rows.findIndex((line) => !line.startsWith('|'));
  return rows.slice(0, end === -1 ? rows.length : end).map((line) =>
    line
      .split(/(?<!\\)\|/)
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
}

/** Every issue of the repository. Anyone can open one, so only those of the owner count. */
async function readIssues() {
  const token = process.env.GITHUB_TOKEN;
  const headers = { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) };
  const issues = [];
  let url = `${process.env.GITHUB_API_URL || 'https://api.github.com'}/repos/${repository}/issues?state=all&per_page=100&sort=created&direction=asc`;
  while (url) {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) {
      const left = response.headers.get('x-ratelimit-remaining') ?? 'unknown';
      throw new Error(`GitHub answered ${response.status}. Requests left in the rate limit: ${left}.`);
    }
    issues.push(...(await response.json()));
    url = response.headers.get('link')?.match(/<([^>]+)>; rel="next"/)?.[1];
  }
  // GitHub lists pull requests as issues too.
  return issues.filter((issue) => !issue.pull_request && issue.author_association === 'OWNER');
}

/** The rows that the tickets define: `{ id, feature, ticket }`. */
function plannedRows(issues) {
  return issues.flatMap(({ number, body }) => {
    const text = body ?? '';
    // Any table row that starts with a row ID, so that a second table or another header hides nothing.
    const rows = [...text.matchAll(/^[ \t]*\|[ \t]*([A-Z]+-\d+)[ \t]*\|(.*?)(?<!\\)\|/gm)].map(([, id, feature]) => ({
      id,
      feature: feature.trim(),
      ticket: number,
    }));
    // The cases of v1 have no table. The epics list them: "- #2: Valid login (P1); Login lockout (M1)".
    const v1 = text.split('### Already covered by v1')[1]?.split('\n#')[0] ?? '';
    for (const [, ticket, cases] of v1.matchAll(/^- #(\d+): (.+)$/gm)) {
      for (const [, feature, id] of cases.matchAll(/(?:^|; )([^;]+) \(([A-Z]\d+)\)/g)) {
        rows.push({ id, feature, ticket: Number(ticket) });
      }
    }
    return rows;
  });
}

/** The tickets that are closed, and those that the text of this pull request closes. */
function closingTickets(issues) {
  const reference = `(?:#|GH-|${repository}#|https?://github\\.com/${repository}/issues/)(\\d+)`;
  // The words can be bold or italic.
  const keyword = new RegExp(`(?<![a-z\\d])(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)[*_]*:?[*_]*\\s+[*_]*${reference}`, 'gi');
  // In a comment or in code, these words are an example. If GitHub closes a ticket anyway, that run fails.
  const text = (process.env.PR_BODY ?? '').replace(/<!--[\s\S]*?-->|```[\s\S]*?```|`[^`\n]*`/g, '``');
  const closing = [...text.matchAll(keyword)].map((match) => Number(match[1]));
  return new Set([...closing, ...issues.filter((issue) => issue.state === 'closed').map((issue) => issue.number)]);
}

/** The test case IDs in a text. "ENV-01.1 to ENV-01.3" stands for three. */
function caseIds(text) {
  const ranges = [...text.matchAll(/\b([A-Z]+-\d+)\.(\d+) to \1\.(\d+)\b/g)].flatMap(([, row, first, last]) =>
    Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => `${row}.${Number(first) + index}`),
  );
  return new Set([...ranges, ...(text.match(/\b(?:[A-Z]+-\d+\.\d+|[A-Z]\d+)\b/g) ?? [])]);
}

/** The IDs that the test case files define, as a heading or in the first column of a table. */
function definedCases() {
  const text = readdirSync(casesFolder)
    .map((file) => readFileSync(`${casesFolder}/${file}`, 'utf8'))
    .join('\n');
  return new Set([...text.matchAll(/^(?:## |\| )([A-Z]+-\d+\.\d+|[A-Z]\d+)(?:: | \|)/gm)].map((match) => match[1]));
}

/** The code of a test file, without comments and without the titles of groups and switched-off tests. */
function testCode(file) {
  return readFileSync(file, 'utf8')
    // Block comments only at the start of a line: "/**" and "**/" are also part of URL patterns.
    .replace(/^\s*\/\*[\s\S]*?\*\/|(?:^|\s)\/\/.*$/gm, '')
    .replace(/\.(?:describe|skip|fixme)(?:\.\w+)*\(\s*(['"`]).*?\1/g, '');
}

/** What is wrong with one row of the matrix, apart from its ticket. */
function rowProblems([id, , , cases, checkedBy, rowState], defined) {
  const problems = [];
  const listed = caseIds(cases);
  const own = [...defined].filter((name) => name === id || name.startsWith(`${id}.`));
  for (const name of listed) if (!own.includes(name)) problems.push(`${name} is not a case of this row in ${casesFolder}`);
  for (const name of own) if (!listed.has(name)) problems.push(`${name} is in ${casesFolder}, but not in the matrix`);

  if (!state.test(rowState)) {
    problems.push(`"${rowState}" is not a state. For an excluded row, write "Excluded: " and the reason`);
  } else if (/^(Automated|Manual)/.test(rowState) && listed.size === 0) {
    problems.push(`the state is "${rowState}", but there are no test cases`);
  }

  const files = [...checkedBy.matchAll(/\]\(\.\.\/(tests\/[^)]+)\)/g)].map((match) => match[1]);
  for (const file of files) if (!existsSync(file)) problems.push(`${file} does not exist`);
  // A manual row can have automated cases too. "Checked by" then links their tests and names the others.
  if (rowState === 'Automated' || (rowState.startsWith('Manual') && checkedBy !== 'Manual')) {
    const code = files.filter((file) => existsSync(file)).map(testCode).join('\n');
    const manual = rowState === 'Automated' ? new Set() : caseIds(checkedBy);
    for (const name of listed) {
      const hasTest = ["'", '"', '`'].some((quote) => code.includes(`${quote}${name}: `));
      if (!hasTest && !manual.has(name)) problems.push(`no test in the files under "Checked by" has a title that starts with "${name}: "`);
    }
  }
  return problems;
}

function findProblems(matrix, planned, closing) {
  const problems = [];
  const tickets = new Map();
  for (const row of planned) {
    const other = tickets.get(row.id);
    if (other) problems.push(`${row.id}: both #${other.ticket} and #${row.ticket} have this row`);
    tickets.set(row.id, row);
  }

  const defined = definedCases();
  const seen = new Set();
  for (const cells of matrix) {
    const [id, feature, ticketLink, , , rowState] = cells;
    const add = (problem) => problems.push(`${id}: ${problem}`);
    if (seen.has(id)) add('the matrix has this row more than once');
    seen.add(id);
    if (cells.length !== 6) {
      add(`the row has ${cells.length} cells instead of 6`);
      continue;
    }
    rowProblems(cells, defined).forEach(add);

    const row = tickets.get(id);
    if (!row) {
      add('no ticket has this row');
      continue;
    }
    if (feature !== row.feature) add(`the feature is "${row.feature}" in #${row.ticket}, but "${feature}" here`);
    const expectedLink = `[#${row.ticket}](https://github.com/${repository}/issues/${row.ticket})`;
    if (ticketLink !== expectedLink) add(`the ticket must be ${expectedLink}`);
    if (rowState === 'Planned' && closing.has(row.ticket)) {
      add(`#${row.ticket} is closed, or this pull request closes it, but the state is still "Planned"`);
    }
  }
  for (const { id, ticket } of tickets.values()) if (!seen.has(id)) problems.push(`${id}: the row from #${ticket} is missing`);
  for (const name of defined) {
    if (!seen.has(name.split('.')[0])) problems.push(`${name} is in ${casesFolder}, but its row is not in the matrix`);
  }
  return problems;
}

let issues;
try {
  issues = await readIssues();
  if (plannedRows(issues).length === 0) throw new Error('GitHub returned no ticket with rows.');
} catch (error) {
  issues = undefined;
  const reason = [error.message, error.cause?.message].filter(Boolean).join(': ');
  console.error(`NOT CHECKED: the tickets could not be read from GitHub. ${reason}`);
  console.error('This says nothing about the matrix. Run the check again later. Without GITHUB_TOKEN, GitHub allows 60 requests an hour.');
  process.exitCode = 2;
}

if (issues) {
  const matrix = matrixRows(readFileSync(matrixFile, 'utf8'));
  const problems = findProblems(matrix, plannedRows(issues), closingTickets(issues));
  if (problems.length > 0) {
    console.error(`${matrixFile} has ${problems.length} problem(s). The rules are in that file.`);
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
  } else {
    const count = (name) => matrix.filter((cells) => cells[5].startsWith(name)).length;
    const states = ['Automated', 'Manual', 'Excluded', 'Planned'].map((name) => `${count(name)} ${name.toLowerCase()}`);
    console.log(`${matrixFile} matches the tickets: ${matrix.length} rows, ${states.join(', ')}.`);
  }
}
