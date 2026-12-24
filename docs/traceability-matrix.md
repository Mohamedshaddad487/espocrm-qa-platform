# Traceability matrix

Each row links a requirement to its source, its test case and the test that checks it. Rows are added with each new group of tests.

| Requirement | Source | Case | Checked by | Status |
|---|---|---|---|---|
| R1: A User gets in with the right password and is refused with a wrong one | Observed on 10.1.8 | [P1](test-cases/login-and-permissions.md#p1-valid-login-works-wrong-password-is-refused) | [`tests/ui/login.spec.ts`](../tests/ui/login.spec.ts) | Automated |
| R2: The API refuses requests without valid credentials | [API authentication](https://docs.espocrm.com/development/api/#authentication); status 401 observed on 10.1.8 | [P2](test-cases/login-and-permissions.md#p2-request-without-valid-credentials) | [`tests/api/authentication.spec.ts`](../tests/api/authentication.spec.ts) | Automated |
| R3: Too many failed logins from one IP address are blocked for a time | [`authMaxFailedAttemptNumber` and `authFailedAttemptsPeriod`](https://docs.espocrm.com/administration/config-params/) | [M1](test-cases/login-and-permissions.md#m1-login-lockout) | Manual | Not executed |
| R4: An API client can create a lead, and a new lead has the status New | Observed on 10.1.8 | [L1](test-cases/leads.md#l1-create-a-lead-through-the-api) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts) | Automated |
| R5: A Salesperson can create a lead in the UI, and the saved lead shows the entered values | Observed on 10.1.8 | [L2](test-cases/leads.md#l2-create-a-lead-in-the-ui) | [`tests/ui/leads.spec.ts`](../tests/ui/leads.spec.ts) | Automated |
| R6: An empty lead, or one with only a job title, is refused, and the form says that the name is required | Observed on 10.1.8 | [L4](test-cases/leads.md#l4-empty-lead-is-refused) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts), [`tests/ui/leads.spec.ts`](../tests/ui/leads.spec.ts) | Automated |
| R7: Through the API, the first name and the last name of a lead can each have up to 100 characters. They are saved in full, and longer ones are refused. | [Lead definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Lead.json); status 400 observed | [L5](test-cases/leads.md#l5-name-length-limits) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts) | Automated |
| R8: A new opportunity without a stage starts as Prospecting with 10% | [Opportunity definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json) | [O1](test-cases/opportunities.md#o1-create-an-opportunity) | [`tests/api/opportunities.spec.ts`](../tests/api/opportunities.spec.ts) | Automated |
| R9: When a request sets the stage of an opportunity and no probability, the probability becomes the default of that stage | [Opportunity definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json) | [O2](test-cases/opportunities.md#o2-each-stage-sets-its-default-probability) | [`tests/api/opportunities.spec.ts`](../tests/api/opportunities.spec.ts) | Automated |
| R10: When a Salesperson changes the stage in the UI, also to close or reopen the deal, the saved probability is the default of the new stage | [Sales management](https://docs.espocrm.com/user-guide/sales-management/#probability); [opportunity definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json) | [O3](test-cases/opportunities.md#o3-close-and-reopen-an-opportunity-in-the-ui) | [`tests/hybrid/opportunities.spec.ts`](../tests/hybrid/opportunities.spec.ts) | Automated |
| R11: Through the API, a new opportunity can have a probability from 0 to 100. Values outside are refused. | [Opportunity definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json); status 400 observed | [O4](test-cases/opportunities.md#o4-probability-limits) | [`tests/api/opportunities.spec.ts`](../tests/api/opportunities.spec.ts) | Automated |

## Coverage by inventory row

One row for each feature in the tickets, with its state: automated, manual, or excluded with a reason. Rows are added with each ticket.

| Row | Feature | Ticket | Test cases | Checked by | State |
|---|---|---|---|---|---|
| ENV-04 | Serial project for settings tests | [#36](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/36) | [ENV-04.1 to ENV-04.4](test-cases/environment.md#env-04-serial-project-for-settings-tests) | [`tests/settings/system-settings.spec.ts`](../tests/settings/system-settings.spec.ts) | Automated |
| ENV-05 | Shared builders for extra roles, users and records | [#36](https://github.com/Mohamedshaddad487/espocrm-qa-platform/issues/36) | [ENV-05.1 to ENV-05.4](test-cases/environment.md#env-05-shared-builders-for-extra-roles-users-and-records) | [`tests/api/builders.spec.ts`](../tests/api/builders.spec.ts) | Automated |

## Difference from the EspoCRM documentation

The [example in the EspoCRM docs](https://docs.espocrm.com/administration/roles-management/#example) gives its Salesperson role access to leads and opportunities only. Our Salesperson role can also create, read and edit accounts and contacts, with the same levels as for leads.

The reason is lead conversion. A full conversion creates an account, a contact and an opportunity, and the User needs create access to all three. With the role from the docs, a Salesperson could convert a lead to an opportunity only.

The docs also give the Salesperson role to the team. Here it is given to each User directly, for the reason in the [test plan](test-plan.md#environment).
