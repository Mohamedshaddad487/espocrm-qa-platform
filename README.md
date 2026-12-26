# espocrm-qa-platform

Automated tests for the free core of [EspoCRM](https://www.espocrm.com) 10.1.8, written with Playwright and TypeScript. The tests use the REST API and the web UI of a clean instance that runs in Docker.

## What is tested so far

| Area | Tested so far |
|---|---|
| Login | Valid and wrong passwords in the UI, API requests without valid credentials, and the block of an IP address after too many failed logins |
| Sessions | The login form, inactive and unknown Users, logout, each time limit of sessions on its own, one session per User, sessions that end while a page is open, and ending all sessions of a User |
| Passwords | Changing the own password, each strength rule, recovery by email with its switches, and a link or a generated password from the administrator |
| Users and teams | Create, edit, deactivate and delete, the four types, who may change what on a User record, the access info email, and teams with positions, members and use as a default team |
| API authentication | API keys, signed requests (HMAC), and tokens that need a cookie |
| Access restrictions | The restriction by IP address, logging in as another User, and the maintenance mode |
| Roles and permissions | Which leads, opportunities, accounts and contacts a Salesperson and a Sales Manager can see, edit and delete, each action at each level, scopes without access, several roles, the baseline role, deleting own new records, categories and folders, and the assignment, user, message, mention and user calendar permissions |
| Leads | Creating a lead, what identifies it, the length limits, email and phone values, the option lists, several addresses and numbers, and the opportunity amount |
| Lead conversion | Converting a lead to an account, a contact and an opportunity, the refusal when a create permission is missing, and a second attempt to convert the same lead |
| Accounts | Create, edit and delete, the length of the name, the option lists, website, email and phone values, copying and suggesting addresses, and duplicates |
| Contacts | Create, edit and delete, name parts and their order, several email addresses and phone numbers, the address from an account, and duplicates |
| Opportunities | The first stage, the probability of each stage, closing and reopening, and the limits of the probability |
| Search | The text filter of a list, global search, suggested screens, full-text search, phone numbers and the search history |
| Filters | Filters by field type and date, combined and saved filters, reset, and the search parameters of the REST API with nested conditions |
| REST API: records | Create, read, update and delete, read-only and restricted fields, linking, error answers, the duplicate check and version headers, paging and attachments |
| Test environment | The mail server, background jobs, the readiness check, restoring system-wide settings, the test data builders and the check of the coverage matrix |

Every test case is automated and runs in CI. All other features are planned. Each of them will be automated, or excluded with a reason. The [coverage matrix](docs/coverage-matrix.md#all-rows) lists every feature with its ticket, test cases and state.

- [Test plan](docs/test-plan.md): scope, approach, environment and risks
- [Test cases](docs/test-cases): one file for each area
- [Coverage matrix](docs/coverage-matrix.md): every feature with its ticket, test cases and state, and how to update it
- [Traceability matrix](docs/traceability-matrix.md): the requirements of the first version, with their sources
- [Bug report format](docs/bug-report-format.md)

## Run it

You need Node.js 24 and Docker with Compose.

```bash
npm ci
npx playwright install chromium
npm run env:create   # writes .env with random passwords
npm run app:reset    # wipes and reinstalls EspoCRM, and waits until its API answers
npm test
```

| Command | Purpose |
|---|---|
| `npm test -- --project=api` | One layer: `api`, `ui` or `hybrid` |
| `npm test -- --project=settings --no-deps` | Only the tests that change system-wide settings. Needs an earlier full run on the same instance. Without `--no-deps`, all other tests run first. |
| `npm test -- --grep @smoke` | Quick check. `@critical` marks cases about wrong access or broken sales data. |
| `npm test -- --project=docs` | Only the tests of the coverage check. They need `.env`, but no running EspoCRM. |
| `npm run coverage:check` | Compare the coverage matrix with the tickets on GitHub. CI runs it too. |
| `npm run report` | Open the last HTML report |
| `npm run typecheck` and `npm run lint` | Static checks, also run in CI |
| `docker compose --profile "*" down --volumes` | Remove the instance, the mail server and all data |

If a run is killed while a settings test is running, run `npm run app:reset` before the next one. The changed setting could still be there and affect every test.

**With or without the mail server:** `npm run app:reset` starts EspoCRM, its database and a test mail server, and `npm test` runs every test, as in CI. To work with the application and the database only, put `ESPOCRM_MAIL=off` in `.env` and run `npm run app:reset`. `npm test` then leaves out the tests tagged `@mail` and runs all others. CI does not check this mode. A plain `docker compose up` also starts these two containers only.

EspoCRM runs at `http://127.0.0.1:8090`. The user name of the administrator is `admin`.

## Settings

Set these in `.env`, which git ignores. `npm run env:create` fills in the three passwords.

| Variable | Purpose |
|---|---|
| `ESPOCRM_DB_PASSWORD` | Database password |
| `ESPOCRM_ADMIN_PASSWORD` | Administrator password |
| `ESPOCRM_USER_PASSWORD` | Password of the test Users |
| `ESPOCRM_PORT` | Optional port, 8090 by default |
| `ESPOCRM_MAIL` | Optional. `off` leaves out the mail server and the tests that need it. |
| `ESPOCRM_MAIL_SMTP_PORT`, `ESPOCRM_MAIL_API_PORT` | Optional ports of the mail server, 3025 and 8091 by default |

Run `npm run app:reset` after you change one of them.

**Two worktrees side by side:** give each worktree its own `.env` with a different `ESPOCRM_PORT`, and different mail server ports unless `ESPOCRM_MAIL` is `off`. Docker Compose names containers and volumes after the folder, so they stay separate. If both folders have the same name, also set a different `COMPOSE_PROJECT_NAME` in each `.env`. `npm run app:reset` stops without removing anything if the containers belong to another folder.

## How it is built

| Path | Content |
|---|---|
| `compose.yaml` | EspoCRM, MariaDB, the test mail server and the extra containers that some tests start, used locally and in CI |
| `tests/setup` | Creates the shared teams, roles, Users and login sessions, once per run |
| `tests/api`, `tests/ui`, `tests/hybrid` | Tests by layer |
| `tests/settings` | Tests that change a system-wide setting. They run last and one at a time. Tests that run a background job for all records are here too. |
| `tests/docs` | Tests of the coverage check |
| `scripts` | The commands behind `npm run env:create`, `app:reset` and `coverage:check`, and two scripts for the [jobs in CI](docs/test-plan.md#jobs-in-ci) |
| `src` | Page objects, API client, fixtures and test data builders |
| `docs` | Test plan, test cases, coverage and traceability |

**Before you write a test that changes a system-wide setting**, read [the rule](docs/test-plan.md#tests-that-change-a-system-wide-setting). There are also rules for [tests that need their own User](docs/test-plan.md#tests-that-need-their-own-user), [tests that run a background job](docs/test-plan.md#tests-that-run-a-background-job), [tests that need mail](docs/test-plan.md#tests-that-need-mail) and [known defects](docs/test-plan.md#known-defects). The builders for records, roles and Users are described in `src/fixtures.ts`.

Login state and API credentials are saved in `.auth/`, which git ignores. Local reports and traces can contain passwords and local paths, so do not share them.

EspoCRM is a separate project under the AGPLv3 licence. This repository only pulls its official image and contains none of its source code. The mail server is [GreenMail](https://greenmail-mail-test.github.io/greenmail/), under the Apache 2.0 licence.
