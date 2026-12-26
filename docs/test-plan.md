# Test plan

## Scope

Ten areas of the free core of EspoCRM 10.1.8:

- login, sessions, roles and permissions
- leads
- lead conversion to an account, a contact and an opportunity
- opportunity stages and probability
- account fields, validation, addresses and duplicates
- contact names, email addresses, phone numbers, addresses and duplicates
- Users, their types, access info email and own profile, and teams
- records, links, errors, paging and attachments through the REST API
- text search in lists, global search, full-text search and the search history
- filters and saved filters of lists, and the search parameters of the REST API

The other modules are planned but not tested yet. The [coverage matrix](coverage-matrix.md) lists every feature with its state.

**Out of scope:** paid extensions, browsers other than Chromium, mobile layouts, and performance, load and security scanning.

## Approach

- Tests check EspoCRM only through the REST API and the web UI. Nothing in EspoCRM is mocked and the database is never read. The only stand-in is a small local server that answers like GitHub, for the tests of the coverage check. The rest of the framework is tested only through a running EspoCRM. This check has separate tests because it decides whether a ticket may close, and a gap that it misses would look like a pass.
- Four things go through Docker instead: tests run background jobs with EspoCRM's own console command, one test looks at the health check of the container, a few tests set a config parameter that the settings do not offer, and the tests of the login lockout and of the IP address restriction send logins from other addresses.
- API tests cover rules and limits. UI tests cover what a person sees. Hybrid tests act in one layer and check in the other.
- Permission checks act as regular Users with the role under test. An API User with wide access only prepares data.
- A denial is proved by the refused request **and** by the record staying unchanged.
- Every test creates its own uniquely named records, so tests run in parallel. No test relies on totals or empty lists of a shared User or team. See [the rule](#tests-that-need-their-own-user).
- EspoCRM shares a phone number, with its type, and an email address, with its opted-out and invalid marks, between all records that hold it. So a test uses its own numbers and addresses.
- Tests that change a system-wide setting run alone, locally after all others and in CI on their own instance. See [the rule](#tests-that-change-a-system-wide-setting).
- Every test case is automated. A feature that cannot be automated here is excluded, with the reason in the coverage matrix.
- Defects are written down in the [bug report format](bug-report-format.md), and [known defects](#known-defects) have their own rules.
- The [coverage matrix](coverage-matrix.md) has one row for each feature. A ticket closes only when each of its rows is automated, or excluded with a reason, and a check in CI enforces this.
- `@smoke` marks a quick check of the basics. `@critical` marks cases where a failure means wrong access or broken sales data.
- The full suite, type checking and linting run on every pull request and on `main`. A test that passes only on retry is reported as flaky.

## Tests that need their own User

Most tests use the [shared Users](#environment), and many of them run at the same time. Two kinds of test must not:

1. **The result depends on everything a User or team has**, as on a dashboard, in a calendar, in activities, notifications, reports and kanban boards, and in every count. Records of other tests would show up there. Such a test creates its own User and its own team.
2. **The test ends sessions, changes a password or locks an account.** With a shared User, it would log out or lock out other tests. Such a test creates its own User.

`createUser` in `src/fixtures.ts` creates the User. For a team, call `createRecord` from `src/api.ts` with the `admin` client. Give the test's records to this User and team explicitly: without an `assignedUserId`, the `createRecord` fixture assigns tasks, meetings and calls to Salesperson A. `pageAs(user)` logs a new User in through the login form, in a session of its own for each page. For a shared User it opens the one saved session that all tests use, so never end that one.

## Tests that change a system-wide setting

A system-wide setting affects every User at once: authentication, currency, the Entity Manager, pipelines, layouts, interface settings and so on. A test that changes one would break others that run at the same time.

**The rule, for every test in this repository:**

1. Put the test in `tests/settings`. The `settings` project starts only after all `api`, `ui` and `hybrid` tests have finished, retries included, and runs one test at a time with any number of workers. In CI it does not wait, because it has [an instance of its own](#jobs-in-ci). Change the setting in the test or in `beforeEach`, not in `beforeAll`: the settings are checked before each test, and a change from `beforeAll` fails that check.
2. Everything in **Administration > Settings** and similar pages that EspoCRM returns from `GET Settings` is restored for you after each test, also when the test fails or times out. It gets the values that `setup` read at the start of the run. If that does not work, the test fails, and so does every settings test after it.
3. Restore everything else yourself, in the teardown of a fixture, and check that it worked. This covers passwords, which EspoCRM never returns, and changes outside the settings, such as entity types, fields, layouts, labels and pipelines. It covers config parameters that `GET Settings` leaves out, such as the limit of failed logins, the time of a password link and the switch for logging in as another User: `src/config.ts` has a function for each. It also covers exchange rates: EspoCRM keeps the rate of a currency that is no longer in the list, and uses it again when the currency comes back. Code at the end of a test does not run when the test fails.
4. Never lock out the administrator, because the restore logs in as `admin` with the password. For example, a test of the IP address restriction must put the administrator on the list of excluded Users in the same request, or before it. EspoCRM blocks repeated failed logins by IP address, so a test that causes a block sends them from a container with its own address, as M1 does. `loginClient` in `src/login-client.ts` is such a container. `accessStatusFromLoopback` there sends a request from any address that starts with 127, for a test that has to choose its address.
5. Do not tag these tests `@smoke` or `@critical`. Playwright runs all other tests in full before a settings test, so one tag would turn the quick check into a full run.
6. A test that creates an API User goes here too, because EspoCRM writes its configuration then. Only here no other test runs at the same time.

Before it reads the settings, `setup` fills in two that are empty on a new instance: `lastViewedCount` (20, its default) and `ldapAccountCanonicalForm` (`Dn`, which EspoCRM uses anyway, and only for LDAP). EspoCRM does not accept an empty value for them, so a test that changed one could not restore it.

Teams, roles and Users are not system-wide settings. The shared ones are created in `setup`, because other tests depend on them, and a test can create more with the builders in `src/fixtures.ts`.

**If a parallel test fails** in a local run, Playwright does not start the settings tests. The run is red and lists them as "did not run", so this never looks like a pass. They are left out on purpose: the run has to be repeated anyway. A test that passes on retry does not stop them. In CI, the settings tests do not wait for the parallel tests, so a failure there does not stop them.

**If a run is killed**, nothing can restore the setting. Run `npm run app:reset` before the next run. Nothing reports a config parameter that is still changed: a low limit of failed logins could block the address of all tests, and a password link could expire too soon. CI always starts from a new instance.

## Jobs in CI

`npm test` runs every project on one instance. CI splits them into jobs. `checks` runs first. If it passes, the five jobs with tests run at the same time, and `tests` comes last:

| Job | Runs |
|---|---|
| `checks` | Type checking, linting and the `docs` project. It needs no EspoCRM. |
| `settings-1` to `settings-3` | One third each of the `settings` project, still one test at a time |
| `api-ui-hybrid-1` and `-2` | One half each of the `api`, `ui` and `hybrid` projects |
| `tests` | Passes only when all other jobs have passed and every test ran in exactly one of them. A pull request needs this one. |

Each of the five jobs has an instance of its own, and `setup` runs once on each. Each job except `tests` uploads its own HTML report.

- **A new test** needs no change here. `scripts/settings-share.mjs` divides the files of `tests/settings` by their expected time: 5 seconds for each test, and more for the few slow tests that it names. A new settings test that takes longer than 30 seconds should be added there. A file always stays whole, because its tests can depend on each other. The other projects are divided by `--shard` of Playwright.
- **A new project** goes into a job in `.github/workflows/tests.yml`. Without that, `tests` fails and lists the tests that did not run.
- **When to add a job:** when the longest job takes more than six minutes in several runs, add one job to its group, and change the numbers of the whole group in the workflow (`1/3` becomes `1/4`). If one settings file alone takes most of a job, split that file instead. A job needs more than a minute before its first test, so more jobs than that save little. A free account runs 20 jobs at once: with up to six of these jobs, three pull requests fit. Before a seventh, count again.
- **After a failure**, "Re-run failed jobs" repeats only the jobs that failed, on a new instance.

## Tests that run a background job

EspoCRM leaves some work to background jobs, for example fetching mail, sending notifications and cleaning up. The containers here have no cron and no daemon, so no job runs unless a test runs it: `runJob` in `src/jobs.ts` runs one job by name and returns when it has finished. No test waits for a schedule.

1. **A job without a target** works on the waiting records of every test. If two tests ran one at the same time, each could do the other's work, or do it twice. Put such a test in `tests/settings`, where one test runs at a time and no other project is running. This is why the `settings` project also has tests that change no setting.
2. **A job with a target**, such as `CheckEmailAccounts` for one Email Account, touches only that record. It can run in any project, as long as the test created the record itself.
3. `runJob` throws if there is no such job or if EspoCRM reports that it failed. A job that has finished can still have done nothing, so always check its result too.

The job `AuthTokenControl` can end the sessions of every User, also those of the shared Users. `endExpiredSessions` in `tests/settings/sessions.spec.ts` runs it and then logs the shared Users in again.

`bin/command app-info --jobs` in the container lists the names. `ProcessJobGroup` and the `ProcessJobQueue` jobs are part of the scheduler. Each of the queue jobs runs the waiting jobs of one queue whose time has come. Run one only for a job that EspoCRM plans for later by itself and that has no name of its own, as AUTH-15.4 does.

## Tests that need mail

The mail server is a [GreenMail](https://greenmail-mail-test.github.io/greenmail/) container. It takes mail for any address over SMTP, keeps it in memory and offers it over IMAP. It cannot pass a message on, so no mail leaves the machine. Use only addresses at `example.com`; `uniqueAddress` in `src/mail.ts` makes one.

1. Tag the test `@mail`. Without the tag, the helpers in `src/mail.ts` throw. The tag is what leaves the test out when the environment runs without the mail server.
2. Put the test in the project that fits its layer. If it changes a system-wide setting, such as the system's own outgoing address, it goes in `tests/settings`.
3. Use a mailbox of your own. `createMailUser` in `src/fixtures.ts` gives you a User with a mailbox and an Email Account in EspoCRM.
4. Wait for a message with `waitForMessage`, never for a fixed time.
5. A test of mail that EspoCRM sends by itself, such as a password link, calls `setUpSystemMail` first. A new instance has no outgoing mail. It changes a system-wide setting, so the test goes in `tests/settings`.
6. A link or a password in a mail is a secret, and the CI log and the report are public. Never use one in a title, in `expect` or in `page.goto`: compare a status or a number instead.

EspoCRM refuses mail servers in a private network unless their host and port are in the config parameter [`emailServerAllowedAddressList`](https://docs.espocrm.com/administration/config-params/). `npm run app:reset` puts only the SMTP and the IMAP address of the mail server there.

## Known defects

1. **A suspected defect goes to the repository owner first, in private.** Until the owner has approved its publication, no issue, pull request, commit, document or test describes it or hints at it.
2. **After the approval**, the defect gets a public report in the [bug report format](bug-report-format.md). Its test asserts the correct behaviour, not the defect, and is marked `test.fail` with a link to the report:

   ```ts
   test.fail('<case ID>: ...', { annotation: { type: 'known defect', description: '<link to the report>' } }, async () => {
   ```

3. The row in the [coverage matrix](coverage-matrix.md) says that a known defect exists and links to the report.
4. A marked test counts as passed while it fails, whichever check or step fails. So it checks only what the defect breaks, and other tests check the rest. A timeout of the whole test does not count: it fails the run. So let the test fail in an `expect`, not in an action that waits until the test runs out of time. When the defect is fixed, the test fails the run. Remove the mark and the note in the matrix then.
5. **A security issue is never published this way.** It stays with the owner: no public report, no marked test and no note in the matrix.

## Environment

| Item | Value |
|---|---|
| Application | `espocrm:10.1.8`, no daemon or websocket container |
| Database | `mariadb:11.8.10` |
| Mail server | `greenmail/standalone:2.1.18`, only for the tests tagged `@mail`. All others need the application and the database only. ENV-03.2 also starts a second application container for a few seconds, and M1 and AUTH-26 a container that only sends logins, for about a minute at most. |
| Ready | When the API answers 200, which it does only with an installed application and a running database |
| Address | `http://127.0.0.1:8090`; the port can be changed. The mail server is on ports 3025 (SMTP) and 8091 (its API), also on `127.0.0.1` only. |
| Settings | Language `en_US`, time zone `UTC`, date format `YYYY-MM-DD`, failed-login limit 1000 |
| Browser | Chromium, 1440 x 900, locale `en-US`, time zone `UTC` |
| Clean state | A fresh install for each [CI job](#jobs-in-ci) that needs EspoCRM; locally with `npm run app:reset` |

The failed-login limit is raised because EspoCRM by default blocks an IP address after more than 10 failed logins in 60 seconds, and all tests share one address. Only M1 sets the default limit for a time, and causes the block from another address.

**Shared Users**, created once per run, and in CI once per instance:

| User | Team | Role |
|---|---|---|
| Salesperson A | A | Salesperson |
| Sales Manager A | A | Sales Manager |
| Salesperson B | B | Salesperson |

**Roles**, for leads, opportunities, accounts and contacts:

| Permission | Salesperson | Sales Manager |
|---|---|---|
| Create | yes | yes |
| Read | team | team |
| Edit | own | team |
| Delete | no | team |
| Assign records to others | no | team |

Both roles may also see the stream of the records they can read. The Sales Manager can read the Users of the team, because EspoCRM refuses an assignment to a User that the assigner cannot read. Everything else, such as other record types, export and mass update, stays unset, and EspoCRM then refuses it.

"Own" means assigned to the User, not created by them. Roles are given to Users directly and teams have none, because EspoCRM combines roles to the most permissive level and a team role could hide a denial.

## Risks

Impact and likelihood are judgements, not measured data. The [traceability matrix](traceability-matrix.md) shows which of these cases exist today.

| Risk | Impact | Likelihood | Covered by |
|---|---|---|---|
| Users see or change records they should not | High | Medium | P3 to P6 |
| Conversion loses or wrongly links customer data | High | Medium | C1, C3, M4 |
| Stage and probability disagree, so the forecast is wrong | High | Medium | O1 to O4 |
| Leads are lost or saved with bad data | Medium | Medium | L1, L2, L4, L5 |
| The app or login does not work | High | Low | P1, P2, M1 |
