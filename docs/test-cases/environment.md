# Test cases: test environment

These cases check the groundwork that other tests rely on. Shared Users and roles are described in the [test plan](../test-plan.md#environment).

## ENV-01: Test mail server

| | |
|---|---|
| Requirement | A local mail server receives what EspoCRM sends and supplies incoming mail. EspoCRM accepts it because its host and mail ports are on the list of allowed internal addresses. |
| Design technique | Equivalence classes: listed and unlisted port, right and wrong password; roles |
| Type | Automated, API, tagged `@mail` |
| Status | Runs in CI |

**Data:** each test has its own mailbox at `example.com` with a random password, and its own User with an Email Account for it.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ENV-01.1 | Happy path | As a regular User, send an email to an address that the server has not seen before | The server has a message for this address with the right sender, subject and text | [Email Accounts in the EspoCRM docs](https://docs.espocrm.com/user-guide/imap-smtp-configuration/) |
| ENV-01.2 | Happy path | Send a message to the User's mailbox from outside EspoCRM. Look for it in EspoCRM, run the job `CheckEmailAccounts` for the Email Account, and look again. | It is in EspoCRM only after the job, with the right sender and text | [Running jobs in the EspoCRM docs](https://docs.espocrm.com/administration/jobs/#running-jobs-in-cli) |
| ENV-01.3 | Negative | As the User, create an Email Account with the host of the mail server and port 8080, once for IMAP and once for SMTP. Then change the port of the existing account to 8080. | 403 each time. The User has only the existing account, with its old ports. | [`emailServerAllowedAddressList` in the EspoCRM docs](https://docs.espocrm.com/administration/config-params/): host and port; status observed on 10.1.8 |
| ENV-01.4 | Negative | As the User, send EspoCRM's test email with a wrong SMTP password, then with the right one | 500, and the mailbox of the recipient is empty. Then 200, and it has one message. | Observed on 10.1.8 |
| ENV-01.5 | Roles | Create an Email Account as a regular User whose role has no access to Email Accounts, then as a portal User | 403, and the account does not exist | [Email Account access in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/scopes/EmailAccountScope.json); status observed |

**Boundaries:** the allowed list has no range, only exact pairs of host and port, and ENV-01.3 covers a port that is not listed. Limits on the size or number of messages belong to the test cases for email.

## ENV-02: Run scheduled jobs on demand

| | |
|---|---|
| Requirement | A test can run a background job by name, and continues when the job has finished. It does not wait for a schedule. |
| Design technique | Equivalence classes: job that exists, does not exist, or lacks its target; roles |
| Type | Automated, API and console command, in the `settings` project. The [rule](../test-plan.md#tests-that-run-a-background-job) says why. |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ENV-02.1 | Happy path | Create a published Knowledge Base article that has expired and one without an expiration date. Run `ControlKnowledgeBaseArticleStatus`. | The expired article is Published before the job and Archived after it. The other one stays Published. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Jobs/ControlKnowledgeBaseArticleStatus.php) |
| ENV-02.2 | Happy path | Run each of these jobs: `SendEmailReminders`, `SubmitPopupReminders`, `SendEmailNotifications`, `ProcessMassEmail`, `SendScheduledEmails`, `ProcessWebhookQueue`, `Cleanup` | EspoCRM has a new record of the job, with the status Success | [Running jobs in the EspoCRM docs](https://docs.espocrm.com/administration/jobs/#running-jobs-in-cli); status observed on 10.1.8 |
| ENV-02.3 | Negative | Run a job that does not exist, an empty name, `CheckEmailAccounts` without an Email Account, and `CheckEmailAccounts` for one that does not exist | The test stops each time with an error that gives the reason | Observed on 10.1.8 |
| ENV-02.4 | Roles | As Sales Manager A, then as a portal User, list the jobs and change the schedule of a job. Send the same requests as the administrator. | 403, and the schedule has not changed. 200 for the administrator. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Controllers/Job.php): administrators only; status observed |

ENV-02.2 shows that these jobs can be run, not what they do. Their effect belongs to the test cases of each feature. Fetching mail is covered by ENV-01.2.

**Boundaries:** do not apply. A job name has no limits, and the tests set no times or amounts.

## ENV-03: Readiness after install

| | |
|---|---|
| Requirement | The instance counts as ready only when the application API answers. An instance that is not installed also answers over HTTP, but is not ready. |
| Design technique | Equivalence classes: installed and not installed |
| Type | Automated, API and Docker |
| Status | Runs in CI |

**Data:** ENV-03.2 starts its own container from the same image and with the same health check, without installing EspoCRM, and removes it at the end. It has no network and no shared data, so the main instance is not touched.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ENV-03.1 | Happy path | Run the health check of the installed instance. Request the settings through the API. | The check passes, and the API answers 200 | Observed on 10.1.8 |
| ENV-03.2 | Negative | Wait until the instance that is not installed answers on its start page. Run its health check and request the settings through the API. | The start page answers 302, the API answers 500, and the check does not pass | Observed on 10.1.8 |

**Boundaries:** do not apply. An instance is either installed or not, and there is no value with a limit.

**Roles:** do not apply. The health check sends no credentials and asks for settings that EspoCRM shows to everyone, because the login page needs them.

## ENV-04: Serial project for settings tests

| | |
|---|---|
| Requirement | Tests that change a system-wide setting run one at a time, never next to a parallel test on the same instance, and restore what they changed |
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

The order of the projects and the limit of one worker come from `playwright.config.ts`. In CI, the project has [an instance of its own](../test-plan.md#jobs-in-ci) instead. No test case checks them, because a test cannot see the other tests of its own run.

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

## ENV-06: Public coverage matrix

| | |
|---|---|
| Requirement | The [coverage matrix](../coverage-matrix.md) lists each row of the tickets once, with its ticket, test cases and state. A check fails when a row has no final state at the time its ticket closes. |
| Design technique | Equivalence classes: one per kind of gap, and one per kind of failure of GitHub; boundary values on a range of cases |
| Type | Automated, command line, in the `docs` project |
| Status | Runs in CI |

**Data:** each test runs the real command in its own folder, with a small matrix, a test case file and a test file. A local server answers like the GitHub API, because the tests cannot close real tickets. CI also runs the command on the real matrix and the real tickets, in the workflow "Coverage matrix".

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ENV-06.1 | Happy path | Check a matrix with automated rows, an excluded and a planned row, and a case of the first version. The text of the pull request names the planned ticket, but closes it only inside code and a comment. The tickets are on two pages, next to a pull request and an issue that somebody else opened. | Exit code 0, with the number of rows in each state | [Rules of the matrix](../coverage-matrix.md#what-the-check-does); [GitHub lists pull requests as issues](https://docs.github.com/en/rest/issues/issues#list-repository-issues) and [splits long lists into pages](https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api) |
| ENV-06.2 | Negative | Leave a row planned when its ticket is closed. Then leave it planned when the ticket is open and the text of the pull request closes it, in seven ways of writing. | Exit code 1, and the message names the row and the ticket | Rules of the matrix; [words that close an issue on GitHub](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue) |
| ENV-06.3 | Negative | Remove a row, repeat it, add one that no ticket has, and change the ticket, the feature name and the number of cells | Exit code 1 each time, and the message names the row and the problem | Rules of the matrix |
| ENV-06.4 | Negative | Exclude a row without a reason, use an unknown state, use each of the two manual states that the matrix had before, mark a row without test cases as automated, link a test file that does not exist, remove the test of an automated case, link no test in an automated row, and add a test case that belongs to no row | As above | Rules of the matrix |
| ENV-06.5 | Boundaries | End a range of cases one too early. Then remove a case from the middle of a range in the test case file. | As above | Rules of the matrix |
| ENV-06.6 | Negative | Let GitHub refuse the request because of the rate limit, fail on the second page, break the connection, send something else than JSON, and send no tickets | Exit code 2 and "NOT CHECKED", without a list of problems | Rules of the matrix; [rate limits of GitHub](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) |

**Roles:** do not apply. The check does not use EspoCRM, and everyone can read the tickets. ENV-06.1 covers the one difference between people: tickets count only when the owner of the repository opened them.
