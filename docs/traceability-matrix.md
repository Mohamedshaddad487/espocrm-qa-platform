# Traceability matrix

Each row links a requirement to its source, its test case and the test that checks it. Rows are added with each new group of tests.

| Requirement | Source | Case | Checked by | Status |
|---|---|---|---|---|
| R1: A User gets in with the right password and is refused with a wrong one | Observed on 10.1.8 | [P1](test-cases/login-and-permissions.md#p1-valid-login-works-wrong-password-is-refused) | [`tests/ui/login.spec.ts`](../tests/ui/login.spec.ts) | Automated |
| R2: The API refuses requests without valid credentials | [API authentication](https://docs.espocrm.com/development/api/#authentication); status 401 observed on 10.1.8 | [P2](test-cases/login-and-permissions.md#p2-request-without-valid-credentials) | [`tests/api/authentication.spec.ts`](../tests/api/authentication.spec.ts) | Automated |
| R3: Too many failed logins from one IP address are blocked for a time | [`authMaxFailedAttemptNumber` and `authFailedAttemptsPeriod`](https://docs.espocrm.com/administration/config-params/) | [M1](test-cases/login-and-permissions.md#m1-login-lockout) | Manual | Not executed |
| R4: An API client can create a lead, and a new lead has the status New | Observed on 10.1.8 | [L1](test-cases/leads.md#l1-create-a-lead-through-the-api) | [`tests/api/leads.spec.ts`](../tests/api/leads.spec.ts) | Automated |

## Difference from the EspoCRM documentation

The [example in the EspoCRM docs](https://docs.espocrm.com/administration/roles-management/#example) gives its Salesperson role access to leads and opportunities only. Our Salesperson role can also create, read and edit accounts and contacts, with the same levels as for leads.

The reason is lead conversion. A full conversion creates an account, a contact and an opportunity, and the User needs create access to all three. With the role from the docs, a Salesperson could convert a lead to an opportunity only.

The docs also give the Salesperson role to the team. Here it is given to each User directly, for the reason in the [test plan](test-plan.md#environment).
