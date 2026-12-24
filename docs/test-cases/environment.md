# Test cases: test environment

These cases check the groundwork that other tests rely on. Shared Users and roles are described in the [test plan](../test-plan.md#environment).

## ENV-04: Serial project for settings tests

| | |
|---|---|
| Requirement | Tests that change a system-wide setting run one at a time, after all parallel tests, and restore what they changed |
| Design technique | Boundary values and equivalence classes on "records per page"; roles; error guessing for the failed test |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

**Data:** the setting "records per page" (`recordsPerPage`). It is harmless, and its effect shows in the lists of every User.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ENV-04.1 | Happy path | As Salesperson A, open the lead list with at least two leads. As the administrator, set 1 record per page. Reload the list. | Both leads are in the list before the change, and one row is shown after it | Observed on 10.1.8 |
| ENV-04.2 | Boundaries | As the administrator, save 1, then 200 | 200, and the value is saved | [Limits 1 and 200 in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/Settings.json); status observed |
| ENV-04.2 | Negative | As the administrator, save 0, then 201 | 400, and the value has not changed | As above |
| ENV-04.3 | Roles | Send the change that ENV-04.2 proves valid as Sales Manager A, then as a portal User | 403, and the value has not changed | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Controllers/Settings.php): administrators only; status observed |
| ENV-04.4 | Negative | In one test, change the setting and then fail on purpose. Read the setting in the next test. | The setting has the value from before the change | The [rule](../test-plan.md#tests-that-change-a-system-wide-setting) of this project; [Playwright runs the teardown of fixtures after a failure](https://playwright.dev/docs/test-timeouts) |

The deliberately failing test of ENV-04.4 is marked with `test.fail()`, so it counts as passed only when it fails at its last check. The list reporter prints an `x` for it.

The order of the projects and the limit of one worker come from `playwright.config.ts`. No test case checks them, because a test cannot see the other tests of its own run.

## ENV-05: Shared builders for extra roles, users and records

| | |
|---|---|
| Requirement | A test can create roles, regular Users, portal Users and records of every type through the API, with unique names |
| Design technique | Equivalence classes: one per record type; roles: allowed and denied actions |
| Type | Automated, API. ENV-05.3 and ENV-05.4 are `@critical`. |
| Status | Runs in CI |

**Record types:** lead, opportunity, account, contact, case, task, meeting, call, email, email template, campaign, target list, Knowledge Base article and document.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ENV-05.1 | Happy path | For each record type, create two records with the same builder call and read them back | Both exist, with different names | Observed on 10.1.8 |
| ENV-05.2 | Negative | Create an opportunity without a close date | The builder throws, and names the status 400 and the field | Observed on 10.1.8 |
| ENV-05.3 | Roles | Create a role that may read and edit accounts but only read cases, and a User with it. As this User, edit an account, read a case, and edit the case. | The builder returns the name that EspoCRM shows for the User. 200 for the account and for reading the case. 403 for editing the case, and the case has not changed. | [Roles in the EspoCRM docs](https://docs.espocrm.com/administration/roles-management/); status observed |
| ENV-05.4 | Roles | Create a portal User who may read and edit the cases of their own contact. As this User, edit such a case, then read and edit a case of another contact. | 200 for the own case. 403 for the other one, and it has not changed. | [Access levels in the EspoCRM docs](https://docs.espocrm.com/administration/portal/); status observed |

**Boundaries:** do not apply. The builders take no values with limits. The limits of each field belong to the test cases of its record type.
