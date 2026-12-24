# Test plan

## Scope

Four areas of the free core of EspoCRM 10.1.8:

- login, roles and permissions
- leads
- lead conversion to an account, a contact and an opportunity
- opportunity stages and probability

**Out of scope:** paid extensions, other modules, browsers other than Chromium, mobile layouts, and performance, load and security scanning.

## Approach

- Tests use only the REST API and the web UI. Nothing is mocked and the database is never read.
- API tests cover rules and limits. UI tests cover what a person sees. Hybrid tests act in one layer and check in the other.
- Permission checks act as regular Users with the role under test. An API User with wide access only prepares data.
- A denial is proved by the refused request **and** by the record staying unchanged.
- Every test creates its own uniquely named records, so tests run in parallel. No test relies on totals or empty lists.
- Tests that change a system-wide setting run alone, after all others. See [the rule](#tests-that-change-a-system-wide-setting).
- Cases that would disturb other tests even so, such as login lockout, are manual.
- The [exploratory charter](exploratory/lead-conversion.md) for lead conversion looks for what the scripted cases do not show. Defects are written down in the [bug report format](bug-report-format.md).
- Manual cases and the exploratory session are marked "Not executed" until a person has run them.
- `@smoke` marks a quick check of the basics. `@critical` marks cases where a failure means wrong access or broken sales data.
- The full suite, type checking and linting run on every pull request and on `main`. A test that passes only on retry is reported as flaky.

## Tests that change a system-wide setting

A system-wide setting affects every User at once: authentication, currency, the Entity Manager, pipelines, layouts, interface settings and so on. A test that changes one would break others that run at the same time.

**The rule, for every test in this repository:**

1. Put the test in `tests/settings`. The `settings` project starts only after all `api`, `ui` and `hybrid` tests have finished, retries included, and runs one test at a time with any number of workers. Change the setting in the test or in `beforeEach`, not in `beforeAll`: the settings are checked before each test, and a change from `beforeAll` fails that check.
2. Everything in **Administration > Settings** and similar pages that EspoCRM returns from `GET Settings` is restored for you after each test, also when the test fails or times out. It gets the values that `setup` read at the start of the run. If that does not work, the test fails, and so does every settings test after it.
3. Restore everything else yourself, in the teardown of a fixture, and check that it worked. This covers passwords, which EspoCRM never returns, and changes outside the settings, such as entity types, fields, layouts, labels and pipelines. It also covers exchange rates: EspoCRM keeps the rate of a currency that is no longer in the list, and uses it again when the currency comes back. Code at the end of a test does not run when the test fails.
4. Never lock out the administrator, because the restore logs in as `admin` with the password. For example, a test of the IP address restriction must put the administrator on the list of excluded Users in the same request.
5. Do not tag these tests `@smoke` or `@critical`. Playwright runs all other tests in full before a settings test, so one tag would turn the quick check into a full run.

Before it reads the settings, `setup` fills in two that are empty on a new instance: `lastViewedCount` (20, its default) and `ldapAccountCanonicalForm` (`Dn`, which EspoCRM uses anyway, and only for LDAP). EspoCRM does not accept an empty value for them, so a test that changed one could not restore it.

Teams, roles and Users are not system-wide settings. The shared ones are created in `setup`, because other tests depend on them, and a test can create more with the builders in `src/fixtures.ts`.

**If a parallel test fails**, Playwright does not start the settings tests. The run is red and lists them as "did not run", so this never looks like a pass. They are left out on purpose: the run has to be repeated anyway. A test that passes on retry does not stop them.

**If a run is killed**, nothing can restore the setting. Run `npm run app:reset` before the next run. CI always starts from a new instance.

## Environment

| Item | Value |
|---|---|
| Application | `espocrm:10.1.8`, no daemon or websocket container |
| Database | `mariadb:11.8.10` |
| Address | `http://127.0.0.1:8090`; the port can be changed |
| Settings | Language `en_US`, time zone `UTC`, date format `YYYY-MM-DD`, failed-login limit 1000 |
| Browser | Chromium, 1440 x 900, locale `en-US`, time zone `UTC` |
| Clean state | A fresh install for each CI run; locally with `npm run app:reset` |

The failed-login limit is raised because EspoCRM by default blocks an IP address after more than 10 failed logins in 60 seconds, and all tests share one address.

**Shared Users**, created once per run:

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
