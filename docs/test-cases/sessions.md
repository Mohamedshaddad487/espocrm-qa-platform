# Test cases: login form and sessions

A session is what EspoCRM calls an auth token: every login creates one. Logging in with a right and a wrong password is covered by [P1 and P2](login-and-permissions.md).

**Rules for all cases:**

- **Data:** every test creates its own Users, because it ends sessions or deactivates a User. No test uses a shared User.
- **Check of a session:** an API session is alive when `GET App/user` answers 200, and has ended when it answers 401. In the browser, the page is loaded again and shows either the menu of the User or the login form.
- **Controls:** every refusal has a control that shows that the same User, password or request works otherwise.

## AUTH-04: Login form validation

| | |
|---|---|
| Requirement | The login form asks for a user name before it sends anything. User names are accepted in any letter case, passwords only as they are. |
| Design technique | Equivalence classes: empty, blank, other letter case, right |
| Type | Automated, UI and API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-04.1 | Negative | In the login form, enter a password and no user name, and select **Log in**. In a second test, enter only spaces as the user name. Then enter the right user name. | "Username can not be empty" is shown, no login request is sent and the form stays. With the user name, the login works. | Observed on 10.1.8 |
| AUTH-04.2 | Happy path | Log in through the API with the user name as it was created, in capitals and in mixed case | 200 each time | Observed on 10.1.8 |
| AUTH-04.3 | Negative | Log in through the API with an empty user name, with an empty password, and with the password in capitals. Then use the right data. | 401 three times, then 200 | Observed on 10.1.8 |
| AUTH-04.4 | Happy path | Log in through the form with the user name in capitals | The application opens and its menu shows the User's name | Observed on 10.1.8 |

**Boundaries:** the only limit is an empty user name. The length limits of user names and passwords matter when a User is created or a password is changed, not in this form.

**Roles:** do not apply. The form does not know the User before the login. AUTH-05 covers regular and portal Users.

## AUTH-05: Inactive and unknown users

| | |
|---|---|
| Requirement | A User who is not active and a user name that does not exist are both refused |
| Design technique | Equivalence classes: active, inactive, unknown; roles |
| Type | Automated, UI and API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-05.1 | Negative, roles | As a regular User, then as a portal User: log in through the API. The administrator makes the User inactive. Log in again, and use the session from before. The administrator makes the User active. Log in once more. | 200 for the active User. While the User is inactive, 401 for the login and for the open session. Then 200 for the login, with the same password. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Authentication/Authentication.php); status observed |
| AUTH-05.2 | Negative | Log in through the API with an unknown user name and the password of an existing User. Then use the name of that User. | 401, then 200 | Observed on 10.1.8 |
| AUTH-05.3 | Negative | In the login form, log in with an unknown user name, then as an inactive User. The administrator makes the User active. Log in again. | "Wrong username/password" both times, so the form does not tell which of the two it is. Then the login works. | Observed on 10.1.8 |

**Boundaries:** do not apply. A User is active or not, and exists or not.

## AUTH-06: Logout

| | |
|---|---|
| Requirement | A logout returns to the login page and ends that session only. Other sessions of the User continue. |
| Design technique | State transition: active, ended; two sessions of one User |
| Type | Automated, UI and API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-06.1 | Happy path, roles | As a regular User, then as a portal User: open two API sessions and log out of the first with `POST App/destroyAuthToken` | The first session has ended, and the second is alive | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Authentication/Authentication.php); status observed |
| AUTH-06.2 | Negative | Send the logout request with an unknown token, then without a token | 200 with the answer `false`, then 400. Both sessions of the User are alive. | Observed on 10.1.8 |
| AUTH-06.3 | Happy path | Log in as one User in two browsers and keep a copy of both saved sessions. Select **Log Out** in the first browser. Load both pages again, and open both copies in new browsers. | The first browser shows the login form, also after loading again. Its copy does too, so EspoCRM has ended the session and not only the page. The second browser and its copy are still logged in. | Observed on 10.1.8 |

**Boundaries:** do not apply. A logout has no values with a limit.

## AUTH-07: Token lifetime and idle time

| | |
|---|---|
| Requirement | **Auth Token Max Idle Time** ends sessions that have not been used for that time, and **Auth Token Lifetime** ends sessions that are older than that time. Each setting is tested on its own, with the other one set to 0. Both are in hours, and 0 means no limit. |
| Design technique | Boundary values: before and after the time, 0 and below 0; equivalence classes: used and unused session |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

**How it works:** the background job `AuthTokenControl` applies these settings; a request alone does not end an old session. The test runs the job itself. The time is one minute, and the test repeats the job until the sessions have ended. One run of the job ends at most 500 sessions, so the test first ends the old sessions of other tests.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-07.1 | Happy path, boundary | Set the idle time to one minute and the lifetime to 0. Open three sessions of one User: one unused, one used every few seconds, one in a browser that is then closed. Run the job at once and again after a minute. Then open a new session, set the lifetime to one minute and the idle time to 0, and run the job again. Open the closed browser. | With the idle time: at once, no session ends. After a minute, the unused session and that of the browser end, and the used one does not. With the lifetime: the used session, now older than a minute, ends, and the new one does not. The browser shows the login form, and the User can log in again. | [Descriptions of both settings in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/Settings.json); [job](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/Jobs/AuthTokenControl.php) |
| AUTH-07.2 | Happy path | Read both settings of an instance on which nobody has changed them | Lifetime 0, idle time 48 | [Defaults in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php) |
| AUTH-07.3 | Boundary, negative | Set each setting to 0, 0.5, -1 and a text | 0 and 0.5 are saved. -1 and the text are refused with 400, and the setting keeps its value. | [Setting definitions in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/Settings.json); status observed |

**Roles:** the settings are for all Users. That only the administrator can change settings is covered by [ENV-04.3](environment.md#env-04-serial-project-for-settings-tests). A portal can have its own values, which belong to the test cases for portals.

## AUTH-08: One token per user

| | |
|---|---|
| Requirement | With **Only one auth token per user** on, a new login ends the older sessions of that User |
| Design technique | Decision table: setting on or off, login succeeds or fails |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-08.1 | Happy path, roles | As a regular User, then as a portal User: open two API sessions with the setting off. Turn it on and log in a third time. | With the setting off, both sessions are alive. After the third login, only the new session is. The session of another User is alive too. | [Description in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/Settings.json); status observed |
| AUTH-08.2 | Negative | With the setting on, try to log in with a wrong password, then with the right one | The failed login does not end the open session. The successful one does. | Observed on 10.1.8 |
| AUTH-08.3 | Happy path | With the setting on, log in as one User in one browser, then in a second one. Load both pages again. | The first browser is logged in until the second login, and then shows the login form. The second one is logged in. | Observed on 10.1.8 |

**Boundaries:** do not apply. The setting is on or off.

## AUTH-09: Return to the requested page after login

| | |
|---|---|
| Requirement | A person who opens the address of a page while logged out gets to that page after the login |
| Design technique | Use case: main path with a failed login in between |
| Type | Automated, UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-09.1 | Happy path, negative | While logged out, open the address of a lead that is assigned to the User. Log in with a wrong password, then with the right one. | The login form is shown and nothing of the lead. After the failed login the form stays. After the right one, the page of the lead opens at the same address. | Observed on 10.1.8 |

**Boundaries:** do not apply. An address has no limit to test here.

**Roles:** the User is a Salesperson. What a User may see after the login does not depend on how the page was opened: the cases for permissions, such as [P3](login-and-permissions.md#p3-salesperson-sees-only-the-leads-of-their-own-team), cover it.

## AUTH-10: Session ends while the page is open

| | |
|---|---|
| Requirement | When a session has ended while a page is open, the next action leads to the login page. A form with unsaved input stays open instead, with a message. |
| Design technique | State transition; equivalence classes: page with and without unsaved input |
| Type | Automated, UI |
| Status | Runs in CI |

**Data:** a Salesperson with a lead. The administrator ends the session through the API while the page is open.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-10.1 | Happy path | Open the lead list. The session ends. Go to the contacts without loading the application again. Log in. | The lead is listed before the session ends. Then the login form is shown. After the login, the address is still that of the contacts. | Observed on 10.1.8 |
| AUTH-10.2 | Negative | Open the lead for editing and enter a title. The session ends. Select **Save**. | "Logged out. The session is inactive." is shown, and the entered title is still in the form. The saved lead has no title. | Observed on 10.1.8 |

**Boundaries:** do not apply. A session is alive or has ended; the time limits belong to AUTH-07.

**Roles:** do not apply. The page reacts to the refused request in the same way for every User.

## AUTH-11: Revoke all tokens of a user

| | |
|---|---|
| Requirement | The administrator can end every session of a User. Other Users can do this only for themselves. |
| Design technique | Decision table: who sends the request, whose sessions |
| Type | Automated, UI and API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-11.1 | Happy path | Open two API sessions of a regular User, then of a portal User. As the administrator, send `POST User/{id}/revokeAllAuthenticationTokens`. | Both sessions have ended. The session of another User is alive, and the User can log in again. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Api/PostRevokeAllAuthenticationTokens.php); status observed |
| AUTH-11.2 | Roles, negative | Send the request for a User as another regular User, whose role can read that User, then as a portal User. Control: send it as the administrator. | 403, and both sessions of the User are alive. For the administrator 200, and the session has ended. | Same source; status observed |
| AUTH-11.3 | Roles | As a regular User, send the request for oneself | 200, and both sessions have ended | Same source; status observed |
| AUTH-11.4 | Happy path | Log in as one User in two browsers. As the administrator, open the page of the User and select **Security**, **Revoke all authentication tokens** and **Yes**. Load the pages again. | Both browsers show the login form. The browser of another User is still logged in. | Observed on 10.1.8 |

**Boundaries:** do not apply. The request has no values with a limit.
