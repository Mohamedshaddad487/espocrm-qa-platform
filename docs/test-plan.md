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
- Cases that would disturb other tests, such as login lockout, are manual.
- `@smoke` marks a quick check of the basics. `@critical` marks cases where a failure means wrong access or broken sales data.
- The full suite, type checking and linting run on every pull request and on `main`. A test that passes only on retry is reported as flaky.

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
