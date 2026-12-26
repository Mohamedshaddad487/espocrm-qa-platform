# Coverage matrix

Every feature that this project covers or plans to cover, with its ticket, its test cases and its state. Most rows are still planned: they show what is left to do, not what has been tested.

The [traceability matrix](traceability-matrix.md) is the view from the other side. It links each requirement of the first version to its source and its test.

## States

| State | Meaning | Final |
|---|---|---|
| `Planned` | Nothing is tested yet. The ticket is open. | No |
| `Automated` | Every test case of the row has an automated test, which runs in CI | Yes |
| `Excluded: reason` | Left out on purpose, for the reason given | Yes |

"Final" means that the ticket can close. A feature is automated, or excluded with a reason. There are no other states.

## How to update your rows

Do this in the pull request that closes the ticket:

1. Write the test cases in `docs/test-cases`. Give each case the ID of its row and a number, such as `LEAD-05.1`, as a heading (`## LEAD-05.1: ...`) or in the first column of a table.
2. Start the title of each automated test with the ID of its case, written out: `LEAD-05.1: ...`.
3. In the row, list all its cases, link the test files in **Checked by**, and set the state. You can shorten a list of cases: `LEAD-05.1 to LEAD-05.4` stands for four.
4. Write "Closes #43" in the text of the pull request, with the number of your ticket. Repeat the word for each ticket: "Closes #43, closes #44".
5. Run `npm run coverage:check`.

If a ticket gets, loses or renames a row, change the table here too.

## What the check does

`npm run coverage:check` compares this table with the tickets on GitHub, the test case files and the test titles. CI runs it for each pull request, also when its text changes, for each push to `main`, and when a ticket is closed. It fails when:

- a row is still `Planned` and its ticket is closed, or the pull request says that it closes the ticket
- a row of a ticket is missing here, is here twice, or has another ticket or feature name
- a state is unknown, or an excluded row has no reason
- an automated row has no test cases
- the cases of a row differ from those in the test case files, or a case there belongs to no row
- a linked test file does not exist, or an automated case has no test in the linked files

A ticket can also close in a way that the text of the pull request does not show, such as a commit message. The check then finds a row that is still `Planned` only after the ticket has closed.

Only tickets opened by the owner of this repository count. If GitHub cannot be reached or refuses the request, the check says "NOT CHECKED" and ends with exit code 2 instead of 1. It never passes in that case.

The check reads the titles of the tests and does not run them. It ignores comments, the titles of groups, and tests marked `skip` or `fixme`. It does not notice a group that is switched off as a whole, or a title that is only a text somewhere else in the file. It cannot tell whether the test cases of a row are good enough. That is for the review.

On your machine the check needs no account. Without one, GitHub allows 60 requests an hour, and each run needs a few. To raise the limit, set `GITHUB_TOKEN` in your shell. To also check the text of a pull request, set `PR_BODY`.

## Modules

Rows are grouped by module, in this order. The features that a module leaves out altogether are listed in its epic under "Not included".

| Rows | Module | Epic |
|---|---|---|
| ENV | Test environment and coverage tracking | [#7](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/7) |
| AUTH | Authentication and session | [#8](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/8) |
| ROLE | Roles and permissions | [#9](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/9) |
| LEAD | Leads | [#10](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/10) |
| CONV | Lead conversion | [#11](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/11) |
| OPP | Opportunities | [#12](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/12) |
| ACC | Accounts | [#13](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/13) |
| CON | Contacts | [#14](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/14) |
| LIST | Search, filters and list views | [#15](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/15) |
| REC | Record actions: mass update, export, merge, lock and more | [#16](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/16) |
| STR | Stream, following and notifications | [#17](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/17) |
| MEET | Meetings | [#18](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/18) |
| CALL | Calls | [#19](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/19) |
| TASK | Tasks | [#20](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/20) |
| CAL | Calendar, activities and reminders | [#21](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/21) |
| CASE | Cases | [#22](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/22) |
| KB | Knowledge Base | [#23](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/23) |
| DOC | Documents | [#24](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/24) |
| MAIL | Emails | [#25](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/25) |
| TL | Target Lists | [#26](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/26) |
| CAMP | Campaigns and mass email | [#27](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/27) |
| WTL | Lead capture (web-to-lead) | [#28](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/28) |
| PORT | Customer portal | [#29](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/29) |
| HOME | Home, dashboards and dashlets | [#30](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/30) |
| PREF | Preferences and application interface | [#31](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/31) |
| ADM | Administration | [#32](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/32) |
| CUST | Customisation: entities, fields, layouts and formula | [#33](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/33) |
| API | REST API and integrations | [#34](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/34) |

The cases of the first version, such as P1 and L1, have no row number in their tickets. They come first in their module, under the ID of the test case. For this reason AUTH, ROLE, LEAD, CONV and OPP do not start at 01.

## All rows

| Row | Feature | Ticket | Test cases | Checked by | State |
|---|---|---|---|---|---|
| ENV-01 | Test mail server | [#35](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/35) | [ENV-01.1 to ENV-01.5](test-cases/environment.md#env-01-test-mail-server) | [`tests/api/mail-server.spec.ts`](../tests/api/mail-server.spec.ts) | Automated |
| ENV-02 | Run scheduled jobs on demand | [#35](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/35) | [ENV-02.1 to ENV-02.4](test-cases/environment.md#env-02-run-scheduled-jobs-on-demand) | [`tests/settings/background-jobs.spec.ts`](../tests/settings/background-jobs.spec.ts) | Automated |
| ENV-03 | Readiness after install | [#35](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/35) | [ENV-03.1 and ENV-03.2](test-cases/environment.md#env-03-readiness-after-install) | [`tests/api/readiness.spec.ts`](../tests/api/readiness.spec.ts) | Automated |
| ENV-04 | Serial project for settings tests | [#36](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/36) | [ENV-04.1 to ENV-04.4](test-cases/environment.md#env-04-serial-project-for-settings-tests) | [`tests/settings/system-settings.spec.ts`](../tests/settings/system-settings.spec.ts) | Automated |
| ENV-05 | Shared builders for extra roles, users and records | [#36](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/36) | [ENV-05.1 to ENV-05.4](test-cases/environment.md#env-05-shared-builders-for-extra-roles-users-and-records) | [`tests/api/builders.spec.ts`](../tests/api/builders.spec.ts) | Automated |
| ENV-06 | Public coverage matrix | [#37](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/37) | [ENV-06.1 to ENV-06.6](test-cases/environment.md#env-06-public-coverage-matrix) | [`tests/docs/coverage-check.spec.ts`](../tests/docs/coverage-check.spec.ts) | Automated |
| P1 | Valid login and wrong password | [#2](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/2) | [P1](test-cases/login-and-permissions.md#p1-valid-login-works-wrong-password-is-refused) | [`tests/ui/login.spec.ts`](../tests/ui/login.spec.ts) | Automated |
| P2 | Request without valid credentials | [#2](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/2) | [P2](test-cases/login-and-permissions.md#p2-request-without-valid-credentials) | [`tests/api/authentication.spec.ts`](../tests/api/authentication.spec.ts) | Automated |
| M1 | Login lockout | [#2](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/2) | [M1](test-cases/login-and-permissions.md#m1-login-lockout) | [`tests/settings/login-lockout.spec.ts`](../tests/settings/login-lockout.spec.ts) | Automated |
| AUTH-04 | Login form validation | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-04.1 to AUTH-04.4](test-cases/sessions.md#auth-04-login-form-validation) | [`tests/api/authentication.spec.ts`](../tests/api/authentication.spec.ts), [`tests/ui/login.spec.ts`](../tests/ui/login.spec.ts) | Automated |
| AUTH-05 | Inactive and unknown users | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-05.1 to AUTH-05.3](test-cases/sessions.md#auth-05-inactive-and-unknown-users) | [`tests/api/authentication.spec.ts`](../tests/api/authentication.spec.ts), [`tests/ui/login.spec.ts`](../tests/ui/login.spec.ts) | Automated |
| AUTH-06 | Logout | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-06.1 to AUTH-06.3](test-cases/sessions.md#auth-06-logout) | [`tests/api/sessions.spec.ts`](../tests/api/sessions.spec.ts), [`tests/ui/sessions.spec.ts`](../tests/ui/sessions.spec.ts) | Automated |
| AUTH-07 | Token lifetime and idle time | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-07.1 to AUTH-07.3](test-cases/sessions.md#auth-07-token-lifetime-and-idle-time) | [`tests/settings/sessions.spec.ts`](../tests/settings/sessions.spec.ts) | Automated |
| AUTH-08 | One token per user | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-08.1 to AUTH-08.3](test-cases/sessions.md#auth-08-one-token-per-user) | [`tests/settings/sessions.spec.ts`](../tests/settings/sessions.spec.ts) | Automated |
| AUTH-09 | Return to the requested page after login | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-09.1](test-cases/sessions.md#auth-09-return-to-the-requested-page-after-login) | [`tests/ui/sessions.spec.ts`](../tests/ui/sessions.spec.ts) | Automated |
| AUTH-10 | Session ends while the page is open | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-10.1 and AUTH-10.2](test-cases/sessions.md#auth-10-session-ends-while-the-page-is-open) | [`tests/ui/sessions.spec.ts`](../tests/ui/sessions.spec.ts) | Automated |
| AUTH-11 | Revoke all tokens of a user | [#38](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/38) | [AUTH-11.1 to AUTH-11.4](test-cases/sessions.md#auth-11-revoke-all-tokens-of-a-user) | [`tests/api/sessions.spec.ts`](../tests/api/sessions.spec.ts), [`tests/ui/sessions.spec.ts`](../tests/ui/sessions.spec.ts) | Automated |
| AUTH-12 | Change own password | [#39](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/39) | [AUTH-12.1 to AUTH-12.6](test-cases/passwords.md#auth-12-change-own-password) | [`tests/api/passwords.spec.ts`](../tests/api/passwords.spec.ts), [`tests/ui/passwords.spec.ts`](../tests/ui/passwords.spec.ts) | Automated |
| AUTH-13 | Password strength rules | [#39](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/39) | [AUTH-13.1 to AUTH-13.4](test-cases/passwords.md#auth-13-password-strength-rules) | [`tests/settings/password-strength.spec.ts`](../tests/settings/password-strength.spec.ts) | Automated |
| AUTH-14 | Password recovery request | [#39](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/39) | [AUTH-14.1 to AUTH-14.4](test-cases/passwords.md#auth-14-password-recovery-request) | [`tests/settings/password-recovery.spec.ts`](../tests/settings/password-recovery.spec.ts) | Automated |
| AUTH-15 | Password recovery completion | [#39](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/39) | [AUTH-15.1 to AUTH-15.6](test-cases/passwords.md#auth-15-password-recovery-completion) | [`tests/settings/password-recovery.spec.ts`](../tests/settings/password-recovery.spec.ts) | Automated |
| AUTH-16 | Recovery switches | [#39](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/39) | [AUTH-16.1 to AUTH-16.5](test-cases/passwords.md#auth-16-recovery-switches) | [`tests/settings/password-recovery.spec.ts`](../tests/settings/password-recovery.spec.ts) | Automated |
| AUTH-17 | Administrator sends a password link or generates a password | [#39](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/39) | [AUTH-17.1 to AUTH-17.6](test-cases/passwords.md#auth-17-administrator-sends-a-password-link-or-generates-a-password) | [`tests/settings/password-recovery.spec.ts`](../tests/settings/password-recovery.spec.ts) | Automated |
| AUTH-18 | Enable TOTP | [#52](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/52) | - | - | Planned |
| AUTH-19 | Log in with TOTP | [#52](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/52) | - | - | Planned |
| AUTH-20 | Two-factor by email | [#52](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/52) | - | - | Planned |
| AUTH-21 | Force two-factor for regular users | [#52](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/52) | - | - | Planned |
| AUTH-22 | Administrator turns two-factor off for a user | [#52](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/52) | - | - | Planned |
| AUTH-23 | API key | [#40](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/40) | [AUTH-23.1 to AUTH-23.6](test-cases/authentication-methods.md#auth-23-api-key) | [`tests/settings/api-users.spec.ts`](../tests/settings/api-users.spec.ts) | Automated |
| AUTH-24 | HMAC | [#40](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/40) | [AUTH-24.1 to AUTH-24.4](test-cases/authentication-methods.md#auth-24-hmac) | [`tests/settings/hmac.spec.ts`](../tests/settings/hmac.spec.ts) | Automated |
| AUTH-25 | Token with cookie secret | [#40](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/40) | [AUTH-25.1 to AUTH-25.3](test-cases/authentication-methods.md#auth-25-token-with-cookie-secret) | [`tests/api/token-secret.spec.ts`](../tests/api/token-secret.spec.ts) | Automated |
| AUTH-26 | IP address restriction | [#40](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/40) | [AUTH-26.1 to AUTH-26.6](test-cases/authentication-methods.md#auth-26-ip-address-restriction) | [`tests/settings/ip-restriction.spec.ts`](../tests/settings/ip-restriction.spec.ts) | Automated |
| AUTH-27 | Log in as another user | [#40](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/40) | [AUTH-27.1 to AUTH-27.7](test-cases/authentication-methods.md#auth-27-log-in-as-another-user) | [`tests/api/login-as-another-user.spec.ts`](../tests/api/login-as-another-user.spec.ts), [`tests/settings/login-as-another-user.spec.ts`](../tests/settings/login-as-another-user.spec.ts), [`tests/ui/login-as-another-user.spec.ts`](../tests/ui/login-as-another-user.spec.ts) | Automated |
| AUTH-28 | Maintenance mode | [#40](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/40) | [AUTH-28.1 to AUTH-28.3](test-cases/authentication-methods.md#auth-28-maintenance-mode) | [`tests/settings/maintenance-mode.spec.ts`](../tests/settings/maintenance-mode.spec.ts) | Automated |
| AUTH-29 | LDAP login | [#120](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/120) | - | - | Planned |
| AUTH-30 | LDAP user creation and field mapping | [#120](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/120) | - | - | Planned |
| AUTH-31 | OpenID Connect login | [#120](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/120) | - | - | Planned |
| AUTH-32 | OpenID Connect user sync and logout | [#120](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/120) | - | - | Planned |
| AUTH-33 | Sign-in providers for portals | [#120](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/120) | - | - | Planned |
| P3 | Read own team's lead, not another team's | [#4](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/4) | [P3](test-cases/login-and-permissions.md#p3-salesperson-sees-only-the-leads-of-their-own-team) | [`tests/api/lead-permissions.spec.ts`](../tests/api/lead-permissions.spec.ts), [`tests/ui/lead-permissions.spec.ts`](../tests/ui/lead-permissions.spec.ts) | Automated |
| P4 | Edit own lead, not a teammate's | [#4](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/4) | [P4](test-cases/login-and-permissions.md#p4-salesperson-edits-only-their-own-leads) | [`tests/api/lead-permissions.spec.ts`](../tests/api/lead-permissions.spec.ts), [`tests/ui/lead-permissions.spec.ts`](../tests/ui/lead-permissions.spec.ts) | Automated |
| P5 | Delete denied | [#4](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/4) | [P5](test-cases/login-and-permissions.md#p5-salesperson-cannot-delete-a-lead) | [`tests/api/lead-permissions.spec.ts`](../tests/api/lead-permissions.spec.ts), [`tests/ui/lead-permissions.spec.ts`](../tests/ui/lead-permissions.spec.ts) | Automated |
| P6 | Sales Manager edits and deletes team leads | [#4](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/4) | [P6](test-cases/login-and-permissions.md#p6-sales-manager-edits-and-deletes-a-lead-of-the-team) | [`tests/api/lead-permissions.spec.ts`](../tests/api/lead-permissions.spec.ts) | Automated |
| ROLE-05 | All action and level combinations | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-05.1 to ROLE-05.5](test-cases/access-levels.md#role-05-all-action-and-level-combinations) | [`tests/api/access-levels.spec.ts`](../tests/api/access-levels.spec.ts) | Automated |
| ROLE-06 | Team isolation on opportunities, accounts and contacts (P8) | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-06.1 to ROLE-06.5](test-cases/access-levels.md#role-06-team-isolation-on-opportunities-accounts-and-contacts-p8) | [`tests/api/team-isolation.spec.ts`](../tests/api/team-isolation.spec.ts), [`tests/ui/access-levels.spec.ts`](../tests/ui/access-levels.spec.ts) | Automated |
| ROLE-07 | Scope disabled or no role | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-07.1, ROLE-07.2](test-cases/access-levels.md#role-07-scope-disabled-or-no-role) | [`tests/api/scope-access.spec.ts`](../tests/api/scope-access.spec.ts), [`tests/ui/access-levels.spec.ts`](../tests/ui/access-levels.spec.ts) | Automated |
| ROLE-08 | Several roles combined | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-08.1 to ROLE-08.3](test-cases/access-levels.md#role-08-several-roles-combined) | [`tests/api/scope-access.spec.ts`](../tests/api/scope-access.spec.ts) | Automated |
| ROLE-09 | Baseline role | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-09.1 to ROLE-09.5](test-cases/access-levels.md#role-09-baseline-role) | [`tests/settings/baseline-role.spec.ts`](../tests/settings/baseline-role.spec.ts) | Automated |
| ROLE-10 | Deleting your own new records | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-10.1 to ROLE-10.5](test-cases/access-levels.md#role-10-deleting-your-own-new-records) | [`tests/api/scope-access.spec.ts`](../tests/api/scope-access.spec.ts), [`tests/settings/delete-created.spec.ts`](../tests/settings/delete-created.spec.ts) | Automated |
| ROLE-11 | Category and folder scopes | [#41](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/41) | [ROLE-11.1 to ROLE-11.5](test-cases/access-levels.md#role-11-category-and-folder-scopes) | [`tests/api/access-levels.spec.ts`](../tests/api/access-levels.spec.ts) | Automated |
| ROLE-12 | Assignment permission (P7) | [#42](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/42) | [ROLE-12.1 to ROLE-12.5](test-cases/special-permissions.md#role-12-assignment-permission-p7) | [`tests/api/special-permissions.spec.ts`](../tests/api/special-permissions.spec.ts), [`tests/ui/special-permissions.spec.ts`](../tests/ui/special-permissions.spec.ts) | Automated |
| ROLE-13 | Setting teams on a record | [#42](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/42) | [ROLE-13.1 to ROLE-13.3](test-cases/special-permissions.md#role-13-setting-teams-on-a-record) | [`tests/api/special-permissions.spec.ts`](../tests/api/special-permissions.spec.ts) | Automated |
| ROLE-14 | User permission | [#42](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/42) | [ROLE-14.1 to ROLE-14.3](test-cases/special-permissions.md#role-14-user-permission) | [`tests/api/special-permissions.spec.ts`](../tests/api/special-permissions.spec.ts), [`tests/ui/special-permissions.spec.ts`](../tests/ui/special-permissions.spec.ts) | Automated |
| ROLE-15 | Message permission | [#42](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/42) | [ROLE-15.1 to ROLE-15.5](test-cases/special-permissions.md#role-15-message-permission) | [`tests/api/special-permissions.spec.ts`](../tests/api/special-permissions.spec.ts), [`tests/ui/special-permissions.spec.ts`](../tests/ui/special-permissions.spec.ts) | Automated |
| ROLE-16 | Mention permission | [#42](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/42) | [ROLE-16.1, ROLE-16.2](test-cases/special-permissions.md#role-16-mention-permission) | [`tests/api/special-permissions.spec.ts`](../tests/api/special-permissions.spec.ts), [`tests/ui/special-permissions.spec.ts`](../tests/ui/special-permissions.spec.ts) | Automated |
| ROLE-17 | User calendar permission | [#42](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/42) | [ROLE-17.1 to ROLE-17.4](test-cases/special-permissions.md#role-17-user-calendar-permission) | [`tests/api/special-permissions.spec.ts`](../tests/api/special-permissions.spec.ts), [`tests/ui/special-permissions.spec.ts`](../tests/ui/special-permissions.spec.ts) | Automated |
| ROLE-18 | Export permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-19 | Mass update permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-20 | Lock permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-21 | Follower management permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-22 | Audit permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-23 | Data privacy permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-24 | Portal permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-25 | Group email account permission | [#53](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/53) | - | - | Planned |
| ROLE-26 | Field hidden or read-only | [#54](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/54) | - | - | Planned |
| ROLE-27 | Collaborators get access | [#54](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/54) | - | - | Planned |
| ROLE-28 | Adding collaborators | [#54](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/54) | - | - | Planned |
| ROLE-29 | View a user's access | [#54](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/54) | - | - | Planned |
| ROLE-30 | View user access to a record | [#54](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/54) | - | - | Planned |
| ROLE-31 | Create, edit and duplicate a role | [#55](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/55) | - | - | Planned |
| ROLE-32 | Role changes take effect | [#55](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/55) | - | - | Planned |
| ROLE-33 | Delete a role | [#55](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/55) | - | - | Planned |
| ROLE-34 | Assign roles to users and teams | [#55](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/55) | - | - | Planned |
| ROLE-35 | Non-administrators cannot manage roles | [#55](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/55) | - | - | Planned |
| L1 | Create a lead through the API | [#2](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/2) | [L1](test-cases/leads.md#l1-create-a-lead-through-the-api) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts) | Automated |
| L2 | Create a lead in the UI | [#3](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/3) | [L2](test-cases/leads.md#l2-create-a-lead-in-the-ui) | [`tests/ui/leads.spec.ts`](../tests/ui/leads.spec.ts) | Automated |
| L4 | Empty lead refused | [#3](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/3) | [L4](test-cases/leads.md#l4-empty-lead-is-refused) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts), [`tests/ui/leads.spec.ts`](../tests/ui/leads.spec.ts) | Automated |
| L5 | Name length limits | [#3](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/3) | [L5](test-cases/leads.md#l5-name-length-limits) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts) | Automated |
| LEAD-05 | One identifying field is enough | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-05.1 to LEAD-05.3](test-cases/leads.md#lead-05-one-identifying-field-is-enough) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-06 | Email validation (L6) | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-06.1 to LEAD-06.3](test-cases/leads.md#lead-06-email-validation) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-07 | Phone validation | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-07.1 to LEAD-07.3](test-cases/leads.md#lead-07-phone-validation) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-08 | Length limits of other fields | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-08.1, LEAD-08.2](test-cases/leads.md#lead-08-length-limits-of-other-fields) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts) | Automated |
| LEAD-09 | Dropdown fields | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-09.1, LEAD-09.2](test-cases/leads.md#lead-09-dropdown-fields) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-10 | Several emails and phone numbers | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-10.1 to LEAD-10.4](test-cases/leads.md#lead-10-several-emails-and-phone-numbers) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-11 | Opportunity amount and currency | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-11.1 to LEAD-11.3](test-cases/leads.md#lead-11-opportunity-amount-and-currency) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-12 | Do Not Call, website, address and description | [#43](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/43) | [LEAD-12.1 to LEAD-12.3](test-cases/leads.md#lead-12-do-not-call-website-address-and-description) | [`tests/api/lead-fields.spec.ts`](../tests/api/lead-fields.spec.ts), [`tests/ui/lead-fields.spec.ts`](../tests/ui/lead-fields.spec.ts) | Automated |
| LEAD-13 | Edit a lead in the UI (L3) | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-14 | Status changes | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-15 | Self-assign | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-16 | Duplicate detection through the API (L7) | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-17 | Duplicate warning in the UI (M3) | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-18 | Duplicate action | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-19 | Delete a lead | [#44](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/44) | - | - | Planned |
| LEAD-20 | List filters Open, Converted, Only My and Followed | [#56](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/56) | - | - | Planned |
| LEAD-21 | Lead search fields | [#56](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/56) | - | - | Planned |
| LEAD-22 | Kanban view when enabled | [#56](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/56) | - | - | Planned |
| LEAD-23 | Activities, History, Tasks and Target Lists panels | [#56](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/56) | - | - | Planned |
| LEAD-24 | Campaign link | [#56](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/56) | - | - | Planned |
| LEAD-25 | Print a lead to PDF | [#56](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/56) | - | - | Planned |
| C1 | Full conversion | [#5](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/5) | [C1](test-cases/lead-conversion.md#c1-convert-a-lead-to-an-account-a-contact-and-an-opportunity) | [`tests/hybrid/lead-conversion.spec.ts`](../tests/hybrid/lead-conversion.spec.ts) | Automated |
| C3 | Conversion with a missing create permission | [#5](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/5) | [C3](test-cases/lead-conversion.md#c3-conversion-with-a-missing-create-permission) | [`tests/api/lead-conversion.spec.ts`](../tests/api/lead-conversion.spec.ts) | Automated |
| M4 | Converting a lead twice | [#5](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/5) | [M4](test-cases/lead-conversion.md#m4-convert-a-lead-twice) | [`tests/hybrid/lead-conversion.spec.ts`](../tests/hybrid/lead-conversion.spec.ts) | Automated |
| CONV-04 | Convert to only some record types (C2) | [#57](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/57) | - | - | Planned |
| CONV-05 | Nothing selected | [#57](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/57) | - | - | Planned |
| CONV-06 | Fields carried over | [#57](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/57) | - | - | Planned |
| CONV-07 | Lead account name longer than an account allows | [#57](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/57) | - | - | Planned |
| CONV-08 | Attachments, activities, target lists and stream | [#57](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/57) | - | - | Planned |
| CONV-09 | Converted To panel and converted date | [#57](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/57) | - | - | Planned |
| CONV-10 | Only permitted types are offered (C4) | [#58](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/58) | - | - | Planned |
| CONV-11 | Missing opportunity fields block the form (C5) | [#58](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/58) | - | - | Planned |
| CONV-12 | Lead that cannot be edited | [#58](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/58) | - | - | Planned |
| CONV-13 | Duplicate account or contact found | [#58](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/58) | - | - | Planned |
| CONV-14 | Convert button visibility | [#58](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/58) | - | - | Planned |
| O1 | Create an opportunity | [#6](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/6) | [O1](test-cases/opportunities.md#o1-create-an-opportunity) | [`tests/api/opportunities.spec.ts`](../tests/api/opportunities.spec.ts) | Automated |
| O2 | Default probability per stage | [#6](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/6) | [O2](test-cases/opportunities.md#o2-each-stage-sets-its-default-probability) | [`tests/api/opportunities.spec.ts`](../tests/api/opportunities.spec.ts) | Automated |
| O3 | Stage changes, closing and reopening | [#6](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/6) | [O3](test-cases/opportunities.md#o3-close-and-reopen-an-opportunity-in-the-ui) | [`tests/hybrid/opportunities.spec.ts`](../tests/hybrid/opportunities.spec.ts) | Automated |
| O4 | Probability limits | [#6](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/6) | [O4](test-cases/opportunities.md#o4-probability-limits) | [`tests/api/opportunities.spec.ts`](../tests/api/opportunities.spec.ts) | Automated |
| OPP-05 | Required fields | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-06 | Amount limits (O5) | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-07 | Close date entry (M5) | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-08 | Name length | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-09 | Weighted amount | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-10 | Sent probability wins over the stage default | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-11 | Last stage | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-12 | Contacts with roles | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-13 | Account link | [#45](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/45) | - | - | Planned |
| OPP-14 | Kanban board | [#59](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/59) | - | - | Planned |
| OPP-15 | Drag a card (M2) | [#59](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/59) | - | - | Planned |
| OPP-16 | Card order | [#59](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/59) | - | - | Planned |
| OPP-17 | Filters Open, Won, Only My and Followed | [#59](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/59) | - | - | Planned |
| OPP-18 | Documents, Activities, History and Tasks panels | [#59](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/59) | - | - | Planned |
| OPP-19 | Sales Pipeline | [#77](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/77) | - | - | Planned |
| OPP-20 | Sales by Month | [#77](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/77) | - | - | Planned |
| OPP-21 | Opportunities by Stage | [#77](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/77) | - | - | Planned |
| OPP-22 | Opportunities by Lead Source | [#77](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/77) | - | - | Planned |
| OPP-23 | Date filters and permissions of the charts | [#77](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/77) | - | - | Planned |
| OPP-24 | Enable pipelines | [#104](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/104) | - | - | Planned |
| OPP-25 | Pipeline and stages | [#104](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/104) | - | - | Planned |
| OPP-26 | Stage order | [#104](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/104) | - | - | Planned |
| OPP-27 | Records in a pipeline | [#104](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/104) | - | - | Planned |
| OPP-28 | Pipelines for certain teams | [#104](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/104) | - | - | Planned |
| OPP-29 | Kanban per pipeline | [#104](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/104) | - | - | Planned |
| ACC-01 | Create, edit and delete an account | [#50](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/50) | [ACC-01.1 to ACC-01.5](test-cases/accounts.md#acc-01-create-edit-and-delete-an-account) | [`tests/api/accounts.spec.ts`](../tests/api/accounts.spec.ts), [`tests/ui/accounts.spec.ts`](../tests/ui/accounts.spec.ts) | Automated |
| ACC-02 | Name length | [#50](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/50) | [ACC-02.1](test-cases/accounts.md#acc-02-name-length) | [`tests/api/accounts.spec.ts`](../tests/api/accounts.spec.ts) | Automated |
| ACC-03 | Type, industry and SIC code | [#50](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/50) | [ACC-03.1 to ACC-03.3](test-cases/accounts.md#acc-03-type-industry-and-sic-code) | [`tests/api/accounts.spec.ts`](../tests/api/accounts.spec.ts), [`tests/ui/accounts.spec.ts`](../tests/ui/accounts.spec.ts) | Automated |
| ACC-04 | Website, email and phone | [#50](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/50) | [ACC-04.1 to ACC-04.6](test-cases/accounts.md#acc-04-website-email-and-phone) | [`tests/api/accounts.spec.ts`](../tests/api/accounts.spec.ts), [`tests/ui/accounts.spec.ts`](../tests/ui/accounts.spec.ts), [`tests/settings/accounts.spec.ts`](../tests/settings/accounts.spec.ts) | Automated |
| ACC-05 | Billing and shipping address | [#50](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/50) | [ACC-05.1 to ACC-05.7](test-cases/accounts.md#acc-05-billing-and-shipping-address) | [`tests/api/accounts.spec.ts`](../tests/api/accounts.spec.ts), [`tests/ui/accounts.spec.ts`](../tests/ui/accounts.spec.ts), [`tests/settings/accounts.spec.ts`](../tests/settings/accounts.spec.ts) | Automated |
| ACC-06 | Duplicate detection | [#50](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/50) | [ACC-06.1 to ACC-06.6](test-cases/accounts.md#acc-06-duplicate-detection) | [`tests/api/accounts.spec.ts`](../tests/api/accounts.spec.ts), [`tests/ui/accounts.spec.ts`](../tests/ui/accounts.spec.ts) | Automated |
| ACC-07 | Contacts panel | [#68](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/68) | - | - | Planned |
| ACC-08 | Opportunities, Cases and Documents panels | [#68](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/68) | - | - | Planned |
| ACC-09 | Activities and History roll up | [#68](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/68) | - | - | Planned |
| ACC-10 | Target lists on an account | [#68](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/68) | - | - | Planned |
| ACC-11 | Filters | [#68](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/68) | - | - | Planned |
| CON-01 | Create, edit and delete a contact | [#51](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/51) | [CON-01.1 to CON-01.5](test-cases/contacts.md#con-01-create-edit-and-delete-a-contact) | [`tests/api/contacts.spec.ts`](../tests/api/contacts.spec.ts), [`tests/ui/contacts.spec.ts`](../tests/ui/contacts.spec.ts) | Automated |
| CON-02 | Name parts and salutation | [#51](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/51) | [CON-02.1 to CON-02.5](test-cases/contacts.md#con-02-name-parts-and-salutation) | [`tests/api/contacts.spec.ts`](../tests/api/contacts.spec.ts), [`tests/ui/contacts.spec.ts`](../tests/ui/contacts.spec.ts), [`tests/settings/contacts.spec.ts`](../tests/settings/contacts.spec.ts) | Automated |
| CON-03 | Several emails and phones | [#51](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/51) | [CON-03.1 to CON-03.5](test-cases/contacts.md#con-03-several-emails-and-phones) | [`tests/api/contacts.spec.ts`](../tests/api/contacts.spec.ts), [`tests/ui/contacts.spec.ts`](../tests/ui/contacts.spec.ts) | Automated |
| CON-04 | Address, Do Not Call and description | [#51](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/51) | [CON-04.1 to CON-04.6](test-cases/contacts.md#con-04-address-do-not-call-and-description) | [`tests/api/contacts.spec.ts`](../tests/api/contacts.spec.ts), [`tests/ui/contacts.spec.ts`](../tests/ui/contacts.spec.ts) | Automated |
| CON-05 | Duplicate detection | [#51](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/51) | [CON-05.1 to CON-05.6](test-cases/contacts.md#con-05-duplicate-detection) | [`tests/api/contacts.spec.ts`](../tests/api/contacts.spec.ts), [`tests/ui/contacts.spec.ts`](../tests/ui/contacts.spec.ts) | Automated |
| CON-06 | Several accounts | [#69](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/69) | - | - | Planned |
| CON-07 | Inactive in an account | [#69](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/69) | - | - | Planned |
| CON-08 | Opportunities and Cases panels | [#69](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/69) | - | - | Planned |
| CON-09 | Portal user of a contact | [#69](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/69) | - | - | Planned |
| CON-10 | Filters | [#69](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/69) | - | - | Planned |
| LIST-01 | Text filter in a list | [#46](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/46) | [LIST-01.1 to LIST-01.6](test-cases/search.md#list-01-text-filter-in-a-list) | [`tests/api/search.spec.ts`](../tests/api/search.spec.ts), [`tests/ui/search.spec.ts`](../tests/ui/search.spec.ts), [`tests/settings/search.spec.ts`](../tests/settings/search.spec.ts) | Automated |
| LIST-02 | Global search | [#46](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/46) | [LIST-02.1 to LIST-02.8](test-cases/search.md#list-02-global-search) | [`tests/api/search.spec.ts`](../tests/api/search.spec.ts), [`tests/ui/search.spec.ts`](../tests/ui/search.spec.ts) | Automated |
| LIST-03 | Navigation suggestions | [#46](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/46) | [LIST-03.1 to LIST-03.4](test-cases/search.md#list-03-navigation-suggestions) | [`tests/ui/search.spec.ts`](../tests/ui/search.spec.ts) | Automated |
| LIST-04 | Full-text search | [#46](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/46) | [LIST-04.1 to LIST-04.5](test-cases/search.md#list-04-full-text-search) | [`tests/settings/search.spec.ts`](../tests/settings/search.spec.ts) | Automated |
| LIST-05 | Phone number search | [#46](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/46) | [LIST-05.1 to LIST-05.5](test-cases/search.md#list-05-phone-number-search) | [`tests/api/search.spec.ts`](../tests/api/search.spec.ts), [`tests/ui/search.spec.ts`](../tests/ui/search.spec.ts) | Automated |
| LIST-06 | Search history | [#46](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/46) | [LIST-06.1 to LIST-06.5](test-cases/search.md#list-06-search-history) | [`tests/ui/search.spec.ts`](../tests/ui/search.spec.ts) | Automated |
| LIST-07 | Filter by field type | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-07.1 to LIST-07.19](test-cases/filters.md#list-07-filter-by-field-type) | [`tests/api/filters.spec.ts`](../tests/api/filters.spec.ts), [`tests/ui/filters.spec.ts`](../tests/ui/filters.spec.ts) | Automated |
| LIST-08 | Date operators | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-08.1 to LIST-08.16](test-cases/filters.md#list-08-date-operators) | [`tests/api/date-filters.spec.ts`](../tests/api/date-filters.spec.ts), [`tests/ui/filters.spec.ts`](../tests/ui/filters.spec.ts), [`tests/settings/filters.spec.ts`](../tests/settings/filters.spec.ts) | Automated |
| LIST-09 | Combining filters | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-09.1 to LIST-09.5](test-cases/filters.md#list-09-combining-filters) | [`tests/api/filters.spec.ts`](../tests/api/filters.spec.ts), [`tests/ui/filters.spec.ts`](../tests/ui/filters.spec.ts) | Automated |
| LIST-10 | Saved filters | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-10.1 to LIST-10.4](test-cases/filters.md#list-10-saved-filters) | [`tests/ui/filters.spec.ts`](../tests/ui/filters.spec.ts), [`tests/api/filters.spec.ts`](../tests/api/filters.spec.ts) | Automated |
| LIST-11 | Reset and remove filters | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-11.1 to LIST-11.3](test-cases/filters.md#list-11-reset-and-remove-filters) | [`tests/ui/filters.spec.ts`](../tests/ui/filters.spec.ts) | Automated |
| LIST-12 | Search parameters in the API | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-12.1 to LIST-12.8](test-cases/filters.md#list-12-search-parameters-in-the-api) | [`tests/api/search-params.spec.ts`](../tests/api/search-params.spec.ts) | Automated |
| LIST-13 | Nested and/or conditions | [#47](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/47) | [LIST-13.1 to LIST-13.4](test-cases/filters.md#list-13-nested-andor-conditions) | [`tests/api/filters.spec.ts`](../tests/api/filters.spec.ts) | Automated |
| LIST-14 | Sorting | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-15 | Paging and show more | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-16 | Show, hide and resize columns | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-17 | Row actions | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-18 | Select records and select all results | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-19 | Tree and category panels | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-20 | Related-record lists | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-21 | Starred records | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| LIST-22 | Last viewed | [#60](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/60) | - | - | Planned |
| REC-01 | Mass update | [#61](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/61) | - | - | Planned |
| REC-02 | Mass remove | [#61](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/61) | - | - | Planned |
| REC-03 | Mass follow and unfollow | [#61](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/61) | - | - | Planned |
| REC-04 | Large selections run in the background | [#61](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/61) | - | - | Planned |
| REC-05 | Mass convert currency and recalculate formula | [#61](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/61) | - | - | Planned |
| REC-06 | Mass print to PDF | [#61](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/61) | - | - | Planned |
| REC-07 | Export to CSV and XLSX | [#62](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/62) | - | - | Planned |
| REC-08 | CSV delimiter | [#62](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/62) | - | - | Planned |
| REC-09 | Export of all results and of a filtered list | [#62](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/62) | - | - | Planned |
| REC-10 | Large exports run in the background | [#62](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/62) | - | - | Planned |
| REC-11 | Export turned off | [#62](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/62) | - | - | Planned |
| REC-12 | Merge 2 to 4 records | [#63](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/63) | - | - | Planned |
| REC-13 | Related records move to the kept record | [#63](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/63) | - | - | Planned |
| REC-14 | Merge permissions | [#63](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/63) | - | - | Planned |
| REC-15 | Duplicate action | [#63](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/63) | - | - | Planned |
| REC-16 | Lock and unlock a record | [#64](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/64) | - | - | Planned |
| REC-17 | Mass lock and unlock | [#64](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/64) | - | - | Planned |
| REC-18 | Fields that stay editable when locked | [#64](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/64) | - | - | Planned |
| REC-19 | Edit conflict | [#64](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/64) | - | - | Planned |
| REC-20 | Restore a removed record | [#64](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/64) | - | - | Planned |
| REC-21 | View and erase personal data | [#78](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/78) | - | - | Planned |
| REC-22 | Audit log of a record | [#78](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/78) | - | - | Planned |
| REC-23 | Inline edit, save and continue, cancel | [#78](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/78) | - | - | Planned |
| REC-24 | Previous and next record | [#78](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/78) | - | - | Planned |
| REC-25 | Created, modified and assigned fields | [#78](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/78) | - | - | Planned |
| REC-26 | Attachments on records | [#78](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/78) | - | - | Planned |
| STR-01 | Post, edit and remove a post | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-02 | Attachments and pasted images in a post | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-03 | Mentions | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-04 | Reactions | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-05 | Pin a post | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-06 | Quote reply | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-07 | Internal posts | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-08 | Posts to users, teams, everyone or self | [#70](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/70) | - | - | Planned |
| STR-09 | Automatic entries | [#71](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/71) | - | - | Planned |
| STR-10 | Follow and unfollow | [#71](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/71) | - | - | Planned |
| STR-11 | Automatic following | [#71](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/71) | - | - | Planned |
| STR-12 | Stream page and filters | [#71](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/71) | - | - | Planned |
| STR-13 | Global stream | [#71](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/71) | - | - | Planned |
| STR-14 | Another user's stream and activity | [#71](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/71) | - | - | Planned |
| STR-15 | Notification list and unread count | [#90](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/90) | - | - | Planned |
| STR-16 | Mark as read | [#90](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/90) | - | - | Planned |
| STR-17 | Notifications upon assignment | [#90](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/90) | - | - | Planned |
| STR-18 | Grouping and sound preferences | [#90](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/90) | - | - | Planned |
| STR-19 | Popup reminders | [#90](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/90) | - | - | Planned |
| STR-20 | Live updates with WebSocket | [#90](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/90) | - | - | Planned |
| STR-21 | Assignment emails | [#91](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/91) | - | - | Planned |
| STR-22 | Mention, post, status and received-email notices | [#91](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/91) | - | - | Planned |
| STR-23 | Delay | [#91](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/91) | - | - | Planned |
| STR-24 | Notices to portal users | [#91](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/91) | - | - | Planned |
| STR-25 | User preferences | [#91](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/91) | - | - | Planned |
| MEET-01 | Create, edit and delete a meeting | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-02 | Date and duration rules | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-03 | All-day meetings | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-04 | Parent and account | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-05 | Status | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-06 | Filters | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-07 | Join URL | [#72](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/72) | - | - | Planned |
| MEET-08 | Attendees | [#92](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/92) | - | - | Planned |
| MEET-09 | Send invitations | [#92](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/92) | - | - | Planned |
| MEET-10 | Answer from the email | [#92](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/92) | - | - | Planned |
| MEET-11 | Cancellation email | [#92](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/92) | - | - | Planned |
| MEET-12 | Free and busy scheduler | [#92](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/92) | - | - | Planned |
| MEET-13 | Access for attendees | [#92](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/92) | - | - | Planned |
| CALL-01 | Create, edit and delete a call | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| CALL-02 | Direction | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| CALL-03 | Duration | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| CALL-04 | Status | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| CALL-05 | Attendees and phone numbers | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| CALL-06 | Invitations and cancellation | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| CALL-07 | Filters and account history | [#73](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/73) | - | - | Planned |
| TASK-01 | Create, edit and delete a task | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-02 | Priority and status | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-03 | Complete a task | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-04 | Start and due dates | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-05 | Overdue | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-06 | Parent, account and contact | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-07 | Attachments | [#74](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/74) | - | - | Planned |
| TASK-08 | Kanban board | [#93](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/93) | - | - | Planned |
| TASK-09 | Filters | [#93](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/93) | - | - | Planned |
| TASK-10 | Collaborators | [#93](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/93) | - | - | Planned |
| TASK-11 | Tasks panel on other records | [#93](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/93) | - | - | Planned |
| CAL-01 | Month, week and day views | [#94](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/94) | - | - | Planned |
| CAL-02 | Create, move and resize on the calendar | [#94](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/94) | - | - | Planned |
| CAL-03 | Navigation and refresh | [#94](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/94) | - | - | Planned |
| CAL-04 | Show or hide types | [#94](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/94) | - | - | Planned |
| CAL-05 | Time zones | [#94](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/94) | - | - | Planned |
| CAL-06 | Range limit | [#94](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/94) | - | - | Planned |
| CAL-07 | Timeline | [#115](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/115) | - | - | Planned |
| CAL-08 | Shared custom views | [#115](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/115) | - | - | Planned |
| CAL-09 | Another user's calendar | [#115](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/115) | - | - | Planned |
| CAL-10 | Working time on the calendar | [#115](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/115) | - | - | Planned |
| CAL-11 | Activities and History panels | [#95](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/95) | - | - | Planned |
| CAL-12 | Upcoming activities | [#95](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/95) | - | - | Planned |
| CAL-13 | Set reminders | [#95](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/95) | - | - | Planned |
| CAL-14 | Default reminders | [#95](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/95) | - | - | Planned |
| CAL-15 | Email reminders | [#95](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/95) | - | - | Planned |
| CASE-01 | Create, edit and delete a case | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-02 | Status | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-03 | Close and Reject actions | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-04 | Priority and type | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-05 | Account, contacts and lead | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-06 | Attachments and self-assign | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-07 | Filters | [#75](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/75) | - | - | Planned |
| CASE-08 | Knowledge Base Articles panel | [#96](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/96) | - | - | Planned |
| CASE-09 | Hidden from portal | [#96](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/96) | - | - | Planned |
| CASE-10 | Collaborators | [#96](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/96) | - | - | Planned |
| CASE-11 | Activities and email addresses | [#96](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/96) | - | - | Planned |
| KB-01 | Create, edit and delete an article | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-02 | Status | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-03 | Publish and expiry dates | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-04 | Order of articles | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-05 | Language and portals | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-06 | Send in email and attachments | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-07 | Edit conflict protection | [#102](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/102) | - | - | Planned |
| KB-08 | Categories | [#118](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/118) | - | - | Planned |
| KB-09 | Category rules | [#118](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/118) | - | - | Planned |
| KB-10 | Browse, expand and search | [#118](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/118) | - | - | Planned |
| KB-11 | Filters and Cases panel | [#118](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/118) | - | - | Planned |
| DOC-01 | Create, edit and delete a document | [#103](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/103) | - | - | Planned |
| DOC-02 | File upload and download | [#103](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/103) | - | - | Planned |
| DOC-03 | Large files | [#103](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/103) | - | - | Planned |
| DOC-04 | Status, type, publish and expiry dates | [#103](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/103) | - | - | Planned |
| DOC-05 | Related accounts, deals, leads and contacts | [#103](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/103) | - | - | Planned |
| DOC-06 | Attach a document elsewhere | [#103](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/103) | - | - | Planned |
| DOC-07 | Folders | [#119](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/119) | - | - | Planned |
| DOC-08 | Folder rules | [#119](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/119) | - | - | Planned |
| DOC-09 | Drop files on the list | [#119](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/119) | - | - | Planned |
| DOC-10 | Filters | [#119](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/119) | - | - | Planned |
| MAIL-01 | Personal email account | [#65](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/65) | - | - | Planned |
| MAIL-02 | Group email account | [#65](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/65) | - | - | Planned |
| MAIL-03 | System sending account | [#65](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/65) | - | - | Planned |
| MAIL-04 | Send a test email | [#65](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/65) | - | - | Planned |
| MAIL-05 | Outbound and inbound settings | [#65](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/65) | - | - | Planned |
| MAIL-06 | Compose and send | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-07 | Reply, reply to all and forward | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-08 | Drafts | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-09 | Scheduled send | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-10 | Attachments and inline images | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-11 | CC, BCC and Reply-To | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-12 | Signature | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-13 | Insert a template | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-14 | Failed sending | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-15 | Email addresses a user may send from | [#66](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/66) | - | - | Planned |
| MAIL-16 | Fetch into a personal or group account | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-17 | Automatic linking | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-18 | Email to case | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-19 | Case distribution and automatic reply | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-20 | Create a lead, contact, case or task from an email | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-21 | Create a document from an attachment | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-22 | Calendar invitations in email | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-23 | Import an EML file or archive an email by hand | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-24 | Bounced emails | [#79](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/79) | - | - | Planned |
| MAIL-25 | Standard folders | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-26 | Read, important, trash and archive | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-27 | Personal folders | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-28 | Group folders | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-29 | Email filters | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-30 | Users of an email | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-31 | Access to emails | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-32 | Unread counts | [#80](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/80) | - | - | Planned |
| MAIL-33 | Create, edit and delete a template | [#81](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/81) | - | - | Planned |
| MAIL-34 | Placeholders | [#81](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/81) | - | - | Planned |
| MAIL-35 | Handlebars placeholders | [#81](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/81) | - | - | Planned |
| MAIL-36 | Categories, status and one-off | [#81](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/81) | - | - | Planned |
| MAIL-37 | Template access | [#81](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/81) | - | - | Planned |
| TL-01 | Create, edit and delete a target list | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| TL-02 | Add accounts, contacts, leads and users | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| TL-03 | Add or remove through mass update | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| TL-04 | Unlink all | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| TL-05 | Opt out and cancel opt-out | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| TL-06 | Entry and opted-out counts | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| TL-07 | List from a campaign log | [#97](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/97) | - | - | Planned |
| CAMP-01 | Create, edit and delete a campaign | [#98](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/98) | - | - | Planned |
| CAMP-02 | Types and status | [#98](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/98) | - | - | Planned |
| CAMP-03 | Target and excluded lists | [#98](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/98) | - | - | Planned |
| CAMP-04 | Budget and dates | [#98](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/98) | - | - | Planned |
| CAMP-05 | Log | [#98](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/98) | - | - | Planned |
| CAMP-06 | Statistics | [#98](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/98) | - | - | Planned |
| CAMP-07 | Create a mass email | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-08 | Send test | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-09 | Sending | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-10 | Excluded, opted-out and invalid addresses | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-11 | Batch and hourly limits | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-12 | Informational emails | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-13 | Queue | [#105](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/105) | - | - | Planned |
| CAMP-14 | Tracking link | [#106](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/106) | - | - | Planned |
| CAMP-15 | Unsubscribe | [#106](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/106) | - | - | Planned |
| CAMP-16 | Subscribe again | [#106](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/106) | - | - | Planned |
| CAMP-17 | Mandatory opt-out link | [#106](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/106) | - | - | Planned |
| CAMP-18 | Open tracking | [#106](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/106) | - | - | Planned |
| CAMP-19 | Generate mail merge | [#107](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/107) | - | - | Planned |
| CAMP-20 | Targets without an address | [#107](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/107) | - | - | Planned |
| WTL-01 | Create a capture point | [#99](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/99) | - | - | Planned |
| WTL-02 | Send a lead | [#99](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/99) | - | - | Planned |
| WTL-03 | Validation | [#99](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/99) | - | - | Planned |
| WTL-04 | Existing lead or contact | [#99](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/99) | - | - | Planned |
| WTL-05 | Regenerate the key and form ID | [#99](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/99) | - | - | Planned |
| WTL-06 | Capture log | [#99](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/99) | - | - | Planned |
| WTL-07 | Web form | [#108](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/108) | - | - | Planned |
| WTL-08 | After sending the form | [#108](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/108) | - | - | Planned |
| WTL-09 | Embedding in another site | [#108](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/108) | - | - | Planned |
| WTL-10 | Confirmed opt-in | [#108](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/108) | - | - | Planned |
| WTL-11 | Expired confirmation | [#108](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/108) | - | - | Planned |
| PORT-01 | Create a portal | [#82](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/82) | - | - | Planned |
| PORT-02 | Create a portal user | [#82](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/82) | - | - | Planned |
| PORT-03 | Log in to a portal | [#82](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/82) | - | - | Planned |
| PORT-04 | Inactive portal | [#82](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/82) | - | - | Planned |
| PORT-05 | Portal appearance | [#82](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/82) | - | - | Planned |
| PORT-06 | Portal password recovery and two-factor | [#82](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/82) | - | - | Planned |
| PORT-07 | Access levels | [#83](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/83) | - | - | Planned |
| PORT-08 | Records of another account | [#83](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/83) | - | - | Planned |
| PORT-09 | Portal role merging | [#83](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/83) | - | - | Planned |
| PORT-10 | Field-level rules for portal users | [#83](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/83) | - | - | Planned |
| PORT-11 | Internal records and posts | [#83](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/83) | - | - | Planned |
| PORT-12 | Customer creates a case | [#109](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/109) | - | - | Planned |
| PORT-13 | Customer and agent talk in the stream | [#109](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/109) | - | - | Planned |
| PORT-14 | Articles in the portal | [#109](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/109) | - | - | Planned |
| PORT-15 | Portal dashboard | [#109](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/109) | - | - | Planned |
| PORT-16 | Portal documents and other records | [#109](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/109) | - | - | Planned |
| HOME-01 | Default dashboard | [#76](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/76) | - | - | Planned |
| HOME-02 | Add, configure and remove a dashlet | [#76](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/76) | - | - | Planned |
| HOME-03 | Move and resize dashlets | [#76](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/76) | - | - | Planned |
| HOME-04 | Dashboard tabs | [#76](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/76) | - | - | Planned |
| HOME-05 | Lock and reset the dashboard | [#76](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/76) | - | - | Planned |
| HOME-06 | Dashlets offered by role | [#76](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/76) | - | - | Planned |
| HOME-07 | Record list | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-08 | My Activities, My Tasks, Meetings and Calls | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-09 | Leads, Opportunities and Cases | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-10 | Stream | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-11 | My Inbox | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-12 | Calendar | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-13 | Memo and Iframe | [#100](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/100) | - | - | Planned |
| HOME-14 | System default dashboard | [#116](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/116) | - | - | Planned |
| HOME-15 | Deploy a template to users or a team | [#116](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/116) | - | - | Planned |
| HOME-16 | Administrator edits another user's dashboard | [#116](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/116) | - | - | Planned |
| PREF-01 | Language | [#101](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/101) | - | - | Planned |
| PREF-02 | Time zone, date and time format, first day of week | [#101](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/101) | - | - | Planned |
| PREF-03 | Number and currency format | [#101](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/101) | - | - | Planned |
| PREF-04 | Notification and email preferences | [#101](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/101) | - | - | Planned |
| PREF-05 | Access to preferences | [#101](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/101) | - | - | Planned |
| PREF-06 | Navigation bar | [#117](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/117) | - | - | Planned |
| PREF-07 | Quick create | [#117](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/117) | - | - | Planned |
| PREF-08 | Themes | [#117](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/117) | - | - | Planned |
| PREF-09 | Keyboard shortcuts | [#117](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/117) | - | - | Planned |
| PREF-10 | User menu, About page and user profile | [#117](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/117) | - | - | Planned |
| PREF-11 | Error pages | [#117](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/117) | - | - | Planned |
| ADM-01 | Create, edit and deactivate a user | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-01.1 to ADM-01.6](test-cases/users-and-teams.md#adm-01-create-edit-and-deactivate-a-user) | [`tests/api/users.spec.ts`](../tests/api/users.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts) | Automated |
| ADM-02 | User types | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-02.1 to ADM-02.7](test-cases/users-and-teams.md#adm-02-user-types) | [`tests/api/users.spec.ts`](../tests/api/users.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts), [`tests/settings/users.spec.ts`](../tests/settings/users.spec.ts) | Automated |
| ADM-03 | Access info email | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-03.1 to ADM-03.5](test-cases/users-and-teams.md#adm-03-access-info-email) | [`tests/settings/users.spec.ts`](../tests/settings/users.spec.ts) | Automated |
| ADM-04 | A user's own profile | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-04.1 to ADM-04.10](test-cases/users-and-teams.md#adm-04-a-users-own-profile) | [`tests/api/users.spec.ts`](../tests/api/users.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts), [`tests/settings/users.spec.ts`](../tests/settings/users.spec.ts) | Automated |
| ADM-05 | Delete a user | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-05.1 to ADM-05.5](test-cases/users-and-teams.md#adm-05-delete-a-user) | [`tests/api/users.spec.ts`](../tests/api/users.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts), [`tests/settings/users.spec.ts`](../tests/settings/users.spec.ts) | Automated |
| ADM-06 | Teams | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-06.1 to ADM-06.6](test-cases/users-and-teams.md#adm-06-teams) | [`tests/api/teams.spec.ts`](../tests/api/teams.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts), [`tests/settings/teams.spec.ts`](../tests/settings/teams.spec.ts) | Automated |
| ADM-07 | Team members and positions | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-07.1 to ADM-07.6](test-cases/users-and-teams.md#adm-07-team-members-and-positions) | [`tests/api/teams.spec.ts`](../tests/api/teams.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts), [`tests/settings/teams.spec.ts`](../tests/settings/teams.spec.ts) | Automated |
| ADM-08 | Default team | [#48](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/48) | [ADM-08.1 to ADM-08.5](test-cases/users-and-teams.md#adm-08-default-team) | [`tests/api/teams.spec.ts`](../tests/api/teams.spec.ts), [`tests/ui/users-and-teams.spec.ts`](../tests/ui/users-and-teams.spec.ts), [`tests/settings/teams.spec.ts`](../tests/settings/teams.spec.ts) | Automated |
| ADM-09 | Access to the admin panel | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-10 | Locale and formats | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-11 | Search, activity and calendar type lists | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-12 | Interface settings | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-13 | Attachment and general limits | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-14 | B2C mode | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-15 | Clear cache and rebuild | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-16 | System requirements and upgrade pages | [#67](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/67) | - | - | Planned |
| ADM-17 | Auth log | [#84](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/84) | - | - | Planned |
| ADM-18 | Auth tokens | [#84](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/84) | - | - | Planned |
| ADM-19 | Action history | [#84](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/84) | - | - | Planned |
| ADM-20 | App log | [#84](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/84) | - | - | Planned |
| ADM-21 | Attachments, email addresses and phone numbers | [#84](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/84) | - | - | Planned |
| ADM-22 | Scheduled jobs | [#85](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/85) | - | - | Planned |
| ADM-23 | Job list and log | [#85](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/85) | - | - | Planned |
| ADM-24 | Pause or remove a job | [#85](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/85) | - | - | Planned |
| ADM-25 | Job settings | [#85](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/85) | - | - | Planned |
| ADM-26 | Clean-up job | [#85](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/85) | - | - | Planned |
| ADM-27 | Upload and map a CSV file | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-28 | Create only | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-29 | Update only, and create and update | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-30 | Row errors | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-31 | Duplicates | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-32 | Revert | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-33 | Run in the background, silent mode and saved settings | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-34 | Relate by name, and import into a target list | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-35 | Import permission | [#86](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/86) | - | - | Planned |
| ADM-36 | Create and edit a template | [#87](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/87) | - | - | Planned |
| ADM-37 | Record type is fixed | [#87](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/87) | - | - | Planned |
| ADM-38 | Print one record | [#87](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/87) | - | - | Planned |
| ADM-39 | Placeholders and helpers | [#87](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/87) | - | - | Planned |
| ADM-40 | Active status, title and file name | [#87](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/87) | - | - | Planned |
| ADM-41 | Template access | [#87](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/87) | - | - | Planned |
| ADM-42 | Create a calendar | [#88](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/88) | - | - | Planned |
| ADM-43 | Exceptions | [#88](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/88) | - | - | Planned |
| ADM-44 | Who a calendar applies to | [#88](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/88) | - | - | Planned |
| ADM-45 | Effect on scheduling | [#88](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/88) | - | - | Planned |
| ADM-46 | Access | [#88](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/88) | - | - | Planned |
| ADM-47 | Currency list, default and base | [#89](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/89) | - | - | Planned |
| ADM-48 | Exchange rates by date | [#89](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/89) | - | - | Planned |
| ADM-49 | Converted amounts | [#89](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/89) | - | - | Planned |
| ADM-50 | Convert currency | [#89](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/89) | - | - | Planned |
| ADM-51 | Rates through the API | [#89](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/89) | - | - | Planned |
| ADM-52 | Formats and decimals | [#89](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/89) | - | - | Planned |
| ADM-53 | Install, uninstall and remove an extension | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| ADM-54 | App secrets | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| ADM-55 | Address countries | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| ADM-56 | Address map without a key, and integration switches | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| ADM-57 | Web installation wizard | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| ADM-58 | Admin notifications | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| ADM-59 | Alternative file storage | [#121](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/121) | - | - | Planned |
| CUST-01 | Create a record type | [#110](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/110) | - | - | Planned |
| CUST-02 | Edit parameters | [#110](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/110) | - | - | Planned |
| CUST-03 | Optional features | [#110](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/110) | - | - | Planned |
| CUST-04 | Remove a record type | [#110](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/110) | - | - | Planned |
| CUST-05 | Use a custom type | [#110](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/110) | - | - | Planned |
| CUST-06 | Reset to default and export customisations | [#110](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/110) | - | - | Planned |
| CUST-07 | Text fields | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-08 | Number and currency fields | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-09 | Choice fields | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-10 | Date, file, image, address, barcode and colour fields | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-11 | Field parameters | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-12 | Dynamic logic | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-13 | Relationships | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-14 | Cascade removal and read-only links | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-15 | Edit and remove a field | [#111](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/111) | - | - | Planned |
| CUST-16 | Layout Manager | [#112](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/112) | - | - | Planned |
| CUST-17 | Layout sets | [#112](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/112) | - | - | Planned |
| CUST-18 | Label Manager | [#112](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/112) | - | - | Planned |
| CUST-19 | Template Manager | [#112](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/112) | - | - | Planned |
| CUST-20 | Before-save script | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| CUST-21 | API before-save script | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| CUST-22 | Formula sandbox and syntax check | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| CUST-23 | Text, number and logic functions | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| CUST-24 | Date and working time functions | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| CUST-25 | List, object and JSON functions | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| CUST-26 | Record and extended functions | [#122](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/122) | - | - | Planned |
| API-01 | Create, read, update and delete | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-01.1 to API-01.7](test-cases/api-records.md#api-01-create-read-update-and-delete) | [`tests/api/api-crud.spec.ts`](../tests/api/api-crud.spec.ts) | Automated |
| API-02 | Read-only and unknown fields | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-02.1 to API-02.6](test-cases/api-records.md#api-02-read-only-and-unknown-fields) | [`tests/api/api-fields.spec.ts`](../tests/api/api-fields.spec.ts) | Automated |
| API-03 | Link and unlink related records | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-03.1 to API-03.9](test-cases/api-records.md#api-03-link-and-unlink-related-records) | [`tests/api/api-relationships.spec.ts`](../tests/api/api-relationships.spec.ts) | Automated |
| API-04 | Error answers | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-04.1 to API-04.5](test-cases/api-records.md#api-04-error-answers) | [`tests/api/api-errors.spec.ts`](../tests/api/api-errors.spec.ts) | Automated |
| API-05 | Duplicate check and version headers | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-05.1 to API-05.6](test-cases/api-records.md#api-05-duplicate-check-and-version-headers) | [`tests/api/api-headers.spec.ts`](../tests/api/api-headers.spec.ts) | Automated |
| API-06 | Paging and totals | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-06.1 to API-06.7](test-cases/api-records.md#api-06-paging-and-totals) | [`tests/api/api-paging.spec.ts`](../tests/api/api-paging.spec.ts) | Automated |
| API-07 | Attachments | [#49](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/49) | [API-07.1 to API-07.13](test-cases/api-records.md#api-07-attachments) | [`tests/api/api-attachments.spec.ts`](../tests/api/api-attachments.spec.ts) | Automated |
| API-08 | Metadata and layouts | [#113](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/113) | - | - | Planned |
| API-09 | Language and public settings | [#113](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/113) | - | - | Planned |
| API-10 | Application data for the user | [#113](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/113) | - | - | Planned |
| API-11 | OpenAPI description | [#113](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/113) | - | - | Planned |
| API-12 | Create and delete a webhook | [#114](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/114) | - | - | Planned |
| API-13 | Events | [#114](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/114) | - | - | Planned |
| API-14 | Delivery and signature | [#114](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/114) | - | - | Planned |
| API-15 | Retries and automatic removal | [#114](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/114) | - | - | Planned |
| API-16 | Only for readable records, and skipping own changes | [#114](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/114) | - | - | Planned |
| API-17 | Internal addresses | [#114](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/114) | - | - | Planned |
| API-18 | Register a client | [#123](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/123) | - | - | Planned |
| API-19 | Client secrets | [#123](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/123) | - | - | Planned |
| API-20 | Authorise, get, refresh and revoke tokens | [#123](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/123) | - | - | Planned |
| API-21 | Scopes narrow access | [#123](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/123) | - | - | Planned |
| API-22 | Connected apps | [#123](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/123) | - | - | Planned |
| API-23 | OAuth providers and accounts | [#123](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/123) | - | - | Planned |
