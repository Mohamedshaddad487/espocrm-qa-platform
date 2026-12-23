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

## M1: Login lockout

| | |
|---|---|
| Requirement | R3: Too many failed logins from one IP address are blocked for a time |
| Design technique | Boundary values: 10 failed logins are allowed, the 11th passes the limit |
| Type | Manual |
| Status | **Not executed** |

**Precondition:** a separate, fresh EspoCRM 10.1.8 instance with the **default** failed-login limit. Never use the instance of the automated suite: its limit is raised, and a block would stop every other test. One way is a second worktree with its own port, with the line `ESPOCRM_CONFIG_AUTH_MAX_FAILED_ATTEMPT_NUMBER` removed from its `compose.yaml` before `npm run app:reset`. Do not commit that change.

**Data:** the administrator account, its correct password and any wrong password.

| Step | Expected result |
|---|---|
| 1. Log in with the correct password, then log out | The login works |
| 2. Within 60 seconds, log in 10 times with a wrong password | Each attempt shows "Wrong username/password" |
| 3. Still within the same 60 seconds, log in with the correct password, then log out | The login works, because the limit is not passed yet |
| 4. Still within the same 60 seconds, log in once more with a wrong password | Refused. This is the 11th failure. |
| 5. Immediately log in with the correct password | Refused, although the password is correct |
| 6. Wait until more than 60 seconds have passed since the last failed attempt, then log in with the correct password | The login works again |

**Notes for the tester:** time the attempts, because steps 2 to 5 must fit into 60 seconds. If typing is too slow, start again after a 60 second pause. Record the exact message of step 5.
