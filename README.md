# espocrm-qa-platform

Automated and manual tests for the free core of [EspoCRM](https://www.espocrm.com) 10.1.8, written with Playwright and TypeScript. The tests use the REST API and the web UI of a clean instance that runs in Docker.

## What is tested so far

| Case | What it checks | Layer |
|---|---|---|
| P1 | A valid login works and a wrong password is refused | UI |
| P2 | API requests without valid credentials are refused | API |
| P3 | A Salesperson sees the leads of their own team, but not those of another team | API and UI |
| P4 | A Salesperson can edit their own leads, but not those of a teammate | API and UI |
| P5 | A Salesperson cannot delete a lead, even their own | API and UI |
| P6 | A Sales Manager can edit and delete a lead assigned to a teammate | API |
| L1 | A lead can be created and gets the status New | API |
| L2 | A Salesperson can create a lead, and the saved lead shows the entered values | UI |
| L4 | An empty lead is refused, and so is one with only a job title | API and UI |
| L5 | The first and the last name of a lead can have up to 100 characters each | API |
| C1 | A Salesperson can convert a lead to an account, a contact and an opportunity that are linked | Hybrid |
| C3 | Conversion is refused when the User may not create one of the requested records | API |
| O1 | A new opportunity starts as Prospecting with 10% | API |
| O2 | Each opportunity stage sets its default probability | API |
| O3 | The probability follows the stage when a Salesperson closes and reopens an opportunity | Hybrid |
| O4 | The probability of a new opportunity is limited to 0 to 100 | API |
| M1 | Repeated failed logins are blocked | Manual, not executed |
| M4 | A second attempt to convert a lead | Manual, not executed |
| ENV-01 | A test mail server receives what EspoCRM sends and supplies incoming mail | API |
| ENV-02 | Tests run a background job by name instead of waiting for a schedule | API |
| ENV-03 | The instance counts as ready only when its API answers | API |
| ENV-04 | Tests that change system-wide settings run alone and restore them | UI and API |
| ENV-05 | The test data builders for records, roles, Users and portal Users work | API |
| ENV-06 | The check of the coverage matrix finds rows without a final state and other gaps | Command line |

All other features are planned. The [coverage matrix](docs/coverage-matrix.md) lists every one with its ticket and state.

- [Test plan](docs/test-plan.md): scope, approach, environment and risks
- Test cases: [login and permissions](docs/test-cases/login-and-permissions.md), [leads](docs/test-cases/leads.md), [lead conversion](docs/test-cases/lead-conversion.md), [opportunities](docs/test-cases/opportunities.md), [test environment](docs/test-cases/environment.md)
- [Coverage matrix](docs/coverage-matrix.md): every feature with its ticket, test cases and state, and how to update it
- [Traceability matrix](docs/traceability-matrix.md): the requirements of the first version, with their sources
- [Exploratory charter for lead conversion](docs/exploratory/lead-conversion.md), not executed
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

If a run is killed while a settings test is running, run `npm run app:reset` before the next one. The changed setting could still be there, and the next run would take it for the normal value.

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
| `compose.yaml` | EspoCRM, MariaDB and the test mail server, used locally and in CI |
| `tests/setup` | Creates the shared teams, roles, Users and login sessions, once per run |
| `tests/api`, `tests/ui`, `tests/hybrid` | Tests by layer |
| `tests/settings` | Tests that change a system-wide setting. They run last and one at a time. Tests that run a background job for all records are here too. |
| `tests/docs` | Tests of the coverage check |
| `scripts` | The commands behind `npm run env:create`, `app:reset` and `coverage:check` |
| `src` | Page objects, API client, fixtures and test data builders |
| `docs` | Manual test documents |

**Before you write a test that changes a system-wide setting**, read [the rule](docs/test-plan.md#tests-that-change-a-system-wide-setting). There is also a rule for [tests that run a background job](docs/test-plan.md#tests-that-run-a-background-job) and one for [tests that need mail](docs/test-plan.md#tests-that-need-mail). The builders for records, roles and Users are described in `src/fixtures.ts`.

Login state and API credentials are saved in `.auth/`, which git ignores. Local reports and traces can contain passwords and local paths, so do not share them.

EspoCRM is a separate project under the AGPLv3 licence. This repository only pulls its official image and contains none of its source code. The mail server is [GreenMail](https://greenmail-mail-test.github.io/greenmail/), under the Apache 2.0 licence.
