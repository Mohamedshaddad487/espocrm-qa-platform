# Test cases: login and permissions

Shared Users and roles are described in the [test plan](../test-plan.md#environment).

## P1: Valid login works, wrong password is refused

| | |
|---|---|
| Requirement | R1: A User gets in with the right password and is refused with a wrong one |
| Design technique | Equivalence classes: valid password, wrong password |
| Type | Automated, UI, `@smoke` |
| Status | Runs in CI |

**Precondition:** the shared User Salesperson A exists. No one is logged in.

| Step | Expected result |
|---|---|
| 1. Open the application and log in as Salesperson A with the correct password | The application opens and its menu shows the User's name |
| 2. In a new session, log in as Salesperson A with a wrong password | "Wrong username/password" is shown and the login form stays |

## P2: Request without valid credentials

| | |
|---|---|
| Requirement | R2: The API refuses requests without valid credentials |
| Design technique | Equivalence classes: no credentials, unknown API key, wrong password, valid API key |
| Type | Automated, API |
| Status | Runs in CI |

| Step | Expected result |
|---|---|
| 1. Request the lead list with a valid API key | 200, so the request itself is correct |
| 2. Send the same request without credentials | 401 |
| 3. Send it with an unknown API key | 401 |
| 4. Send it as Salesperson A with a wrong password | 401 |

## Rules for P3 to P6

- **Who acts:** every request and every page about a permission belongs to a regular User with one of the shared roles. The API User only creates the leads.
- **Sources:** the expected access comes from [actions, levels and the example in the EspoCRM docs](https://docs.espocrm.com/administration/roles-management/#levels), applied to the [roles of this project](../test-plan.md#environment). The Salesperson role [differs from the docs example](../traceability-matrix.md#difference-from-the-espocrm-documentation), but not for leads. The docs do not give status codes, messages or menus, so these were observed on 10.1.8.
- **Refused changes:** the lead is read before and after the refused request, and the two complete answers must be equal.
- **Controls:** each refusal has a control, so that it cannot pass for another reason. The steps name them.

## P3: Salesperson sees only the leads of their own team

| | |
|---|---|
| Requirement | R12: A Salesperson can read and list the leads of their own team, but not those of another team |
| Design technique | Decision table: User of team A or B, lead of team A or B |
| Type | Automated, API and UI, `@critical` |
| Status | Runs in CI |

**Data:** two new leads that differ only in name and team: one in team A, one in team B. Neither is assigned to anyone, so only the team can give access.

| Layer | Step | Expected result |
|---|---|---|
| API | 1. Send `GET Lead/{id}` for the team A lead as Salesperson A | 200 |
| API | 2. Send it for the team B lead as Salesperson A | 403 |
| API | 3. As Salesperson A, request the lead list, limited to these two leads | Only the team A lead |
| API | 4. Repeat steps 1 to 3 as Salesperson B with the teams swapped. This is the control: the lead that is refused to one User is there and readable for the other. | 200 for the team B lead, 403 for the team A lead, and only the team B lead in the list |
| API | 5. Read each lead again as the Salesperson of its team | Nothing has changed |
| UI | 6. As Salesperson A, search the lead list for the text that both names start with | The team A lead is shown, and it is the only result |
| UI | 7. Control: do the same search as Salesperson B | The team B lead is shown, and it is the only result |

## P4: Salesperson edits only their own leads

| | |
|---|---|
| Requirement | R13: A Salesperson can edit a lead assigned to them, but not a lead of the same team that is assigned to someone else |
| Design technique | Equivalence classes: own lead, lead of a teammate |
| Type | Automated, API and UI, `@critical` |
| Status | Runs in CI |

**Data:** leads in team A. The own lead is assigned to Salesperson A, the teammate's lead to Sales Manager A.

| Layer | Step | Expected result |
|---|---|---|
| API | 1. As Salesperson A, change the description of the own lead and read it back | 200, and the new description is saved |
| API | 2. As Salesperson A, read the teammate's lead. This is a control: the lead is readable, so step 3 is about editing. | 200 |
| API | 3. As Salesperson A, change the description of the teammate's lead | 403, and nothing has changed |
| API | 4. Control: send the request of step 3 as Sales Manager A | 200, and the new description is saved |
| UI | 5. As Salesperson A, open the own lead, select **Edit**, change the title and save. Reload the page. | "Saved" is shown, and the new title is still there after the reload |
| UI | 6. As Salesperson A, open the page of the teammate's lead and its "..." menu | The name and the menu are shown, but no **Edit** button |
| UI | 7. Control: repeat step 6 with the own lead | **Edit** is there |

**Not covered:** the row menu in the lead list, the preview that **View** opens from the list, and the pencil icons next to the fields.

## P5: Salesperson cannot delete a lead

| | |
|---|---|
| Requirement | R14: A Salesperson cannot delete a lead, even one assigned to them |
| Design technique | Equivalence classes: a role without and a role with the right to delete |
| Type | Automated, API and UI, `@critical` |
| Status | Runs in CI |

**Data:** a lead in team A, assigned to Salesperson A. In the lead list, each User works with a lead assigned to themselves.

| Layer | Step | Expected result |
|---|---|---|
| API | 1. As Salesperson A, change the description. This is a control: EspoCRM takes the lead for their own. | 200 |
| API | 2. As Salesperson A, send `DELETE Lead/{id}` | 403. The lead can still be read, is still in the list, and nothing has changed. |
| API | 3. Control: send the same request as Sales Manager A | 200 |
| UI | 4. As Salesperson A, open the page of the lead and its "..." menu | The menu offers **Duplicate** but not **Remove** |
| UI | 5. As Salesperson A, open the menu of the lead in the lead list | It offers **Edit** but not **Remove** |
| UI | 6. As Salesperson A, select the lead in the list and open **Actions** | The menu offers **Follow** but not **Remove** |
| UI | 7. Control: repeat steps 4 to 6 as Sales Manager A | **Remove** is there each time |

**Who created the lead matters:** the setting **Allow to remove created records** lets Users remove records that they created a short time ago, even if their role does not allow removal. It is off on the instance of the suite, and the API User creates the lead, so it does not affect this case. No test covers the setting.

## P6: Sales Manager edits and deletes a lead of the team

| | |
|---|---|
| Requirement | R15: A Sales Manager can edit and delete a lead of their team that is assigned to someone else |
| Design technique | Use case: main path |
| Type | Automated, API |
| Status | Runs in CI |

**Data:** a lead in team A, assigned to Salesperson A.

| Step | Expected result |
|---|---|
| 1. As Sales Manager A, change the description | 200 |
| 2. Read and list the lead as Sales Manager A and as Salesperson A | Both see the new description, and the lead is still assigned to Salesperson A |
| 3. As Sales Manager A, send `DELETE Lead/{id}` | 200 |
| 4. Read and list the lead again as both Users | 404, and the lead is not in the list |

Step 4 expects 404 and not 403. EspoCRM answers 403 for a lead that exists but is out of reach, as in P3, and 404 for one that does not exist for the User. Step 2 shows that both could reach it before.

## M1: Login lockout

| | |
|---|---|
| Requirement | R3: Too many failed logins from one IP address are blocked for a time |
| Design technique | Boundary values: 10 failed logins are allowed, the 11th passes the limit |
| Type | Automated, API, in the `settings` project |
| Status | Runs in CI |

**Precondition:** the limit of failed logins has its default, 10. The instance has a raised limit, so the test sets the default and puts the raised limit back afterwards, also when it fails. The period is never changed, so it is the default of EspoCRM, 60 seconds.

**Two addresses:** EspoCRM blocks an IP address, and all other tests share one with the administrator. So the logins of this case come from a container with its own address. Before it lowers the limit, the test waits until the failed logins of earlier tests no longer count.

**Data:** a new regular User, their correct password and a wrong password. Each login is a `GET App/user`, the request that the login form sends.

| Step | Expected result | Source |
|---|---|---|
| 1. From the container, log in with the correct password | 200 | Control |
| 2. Log in 10 times with a wrong password | 401 each time | Status observed on 10.1.8 |
| 3. Log in with the correct password | 200, because the limit is reached but not passed | [`authMaxFailedAttemptNumber`](https://docs.espocrm.com/administration/config-params/) in the EspoCRM docs |
| 4. Log in once more with a wrong password | 401. This is the 11th failure. | As in step 2 |
| 5. Log in with the correct password | 403, although the password is correct | As in step 3; status observed on 10.1.8 |
| 6. From the address of the other tests, log in as the same User, and send a request as the administrator | 200 for both: only the address of the container is blocked | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Authentication/Hook/Hooks/FailedAttemptsLimit.php) |
| 7. From the container, repeat the login of step 5 about once a second until it works | 403 at first, then 200. This is not earlier than 60 seconds after the first failure, and it happens within 75 seconds of step 6. | [`authFailedAttemptsPeriod`](https://docs.espocrm.com/administration/config-params/) in the EspoCRM docs |

The block ends when the first failure is older than the period, because only 10 failures are left then. Refused logins during the block do not make it longer.

**Not covered:** what the login form shows during the block, because the browser has the same address as all other tests. Also not covered is the separate limit for one user name, which is off by default.
