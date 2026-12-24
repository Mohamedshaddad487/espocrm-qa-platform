# Test cases: passwords

Changing a password, the rules for a strong one, recovery with **Forgot Password?**, and passwords from the administrator. Sessions and the login form are in [login form and sessions](sessions.md).

**Rules for all cases:**

- **Data:** every test creates its own Users. No test uses a shared User or changes the password of the `admin` User. Where a case is about administrators, it creates another User of the type Admin.
- **Check of a password:** a password works when the login with it answers 200, and does not when it answers 401. The check of a change is that the new password works and the old one does not. The check of a refusal is the other way round.
- **Mail:** a new instance has no outgoing mail. The tests of AUTH-14 to AUTH-17 give EspoCRM a group email account on the [test mail server](../test-plan.md#tests-that-need-mail) and set its address as the system's own. They read each mail from that server.
- **Secrets:** no test title, message of a check or address in the report has a link, its ID or a password that EspoCRM generated.

## AUTH-12: Change own password

| | |
|---|---|
| Requirement | A User can change their own password with the current one. The new password works at once, the old one stops working, and the open sessions of the User end. |
| Design technique | Equivalence classes: right, wrong, empty and missing current password; boundary values: length; roles |
| Type | Automated, UI and API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-12.1 | Happy path, roles | As a regular User, a portal User and an administrator, send `PUT UserSecurity/password` with the current and a new password | 200. The new password works, and the old one does not. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/Service.php); status observed |
| AUTH-12.2 | Negative | Send the request without the current password, with an empty one, with a wrong one, and with the new one in its place. Then send it with the right one. | 400 for the missing one, 403 for the others, and the old password still works. Then 200. | Same source; status observed |
| AUTH-12.3 | Negative, roles | As a regular User whose role can edit the own User record and read all others, change the title and the password of the own record, then the password of another User. Send the last request as the administrator. | The title is saved, but not the password. 403 for the other User, whose old password still works. 200 for the administrator. | [Field access in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityAcl/User.json); status observed |
| AUTH-12.4 | Boundary | Change to a password of 151 characters, then to one of 150 | 403, and the old password still works. Then 200, and the login with the new password works. | [User definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/User.json); status observed |
| AUTH-12.5 | Happy path | Open two sessions of a User and change the password in the first one | Both sessions have ended. The session of another User is alive. | Observed on 10.1.8 |
| AUTH-12.6 | Happy path, negative | On the page of the own User, select **Change Password**. Confirm the new password with another text, then enter a wrong current password, then the right values. Load the page again. | "not confirmed properly", then "Wrong password", and nothing changes. Then "Password has been changed" and the login form, which refuses the old password and accepts the new one. | Observed on 10.1.8 |

## AUTH-13: Password strength rules

| | |
|---|---|
| Requirement | The administrator can require a length, a number of letters, digits and special characters, and both cases. A new password that breaks a rule is refused. |
| Design technique | Boundary values: just below and just at the limit of each rule, limits of the settings; roles |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-13.1 | Boundary, negative | With one rule on at a time, change the own password to one just below the limit, then to one just at it: 9 and 10 characters; 2 and 3 letters; 2 and 3 digits; 1 and 2 special characters; no and one capital letter; no and one small letter | Below: 403 with the reason "Password is weak.", and the old password still works. At the limit: 200, and the new password works. | [Password strength](https://docs.espocrm.com/administration/passwords/) in the EspoCRM docs; special characters: [source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/Checker.php) |
| AUTH-13.2 | Roles, negative | With a length of 10, try 9 and then 10 characters: as a portal User for the own password, as the administrator for an existing User, and as the administrator for a new User | 403 each time for 9 characters: the old passwords still work, and the new User does not exist. 200 for 10 characters. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Services/User.php); status observed |
| AUTH-13.3 | Boundary | Set the required length to 0, 1, 150 and 151, letters and digits to -1, 0, 150 and 151, and special characters to -1, 0, 50 and 51 | The values from 1 to 150, 0 to 150 and 0 to 50 are saved. The others are refused with 400, and the setting keeps its value. | [Setting definitions in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/Settings.json); status observed |
| AUTH-13.4 | Happy path, negative | With a length of 10, change the own password in the UI to one with 9 characters, then to one with 10 | "Must be at least 10 characters long." is shown and nothing is sent. Then the password is changed. | Observed on 10.1.8 |

That only the administrator can change settings is covered by [ENV-04.3](environment.md#env-04-serial-project-for-settings-tests).

## AUTH-14: Password recovery request

| | |
|---|---|
| Requirement | **Forgot Password?** asks for the user name and the email address, and sends one link to that address. A second request is refused until the link is used or has expired. |
| Design technique | Decision table: user name and address right, wrong or missing; state transition: no link, open link, used link; roles |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-14.1 | Happy path, roles | For a regular User, a portal User and an administrator, send `POST User/passwordChangeRequest` without a login, with the user name and the address. The portal User uses the address of the portal. | 200. The address has one mail. Its link leads to this instance, and for the portal User to the portal. The old password still works. | [Password recovery](https://docs.espocrm.com/administration/passwords/) in the EspoCRM docs; link observed |
| AUTH-14.2 | Negative | Send the request with the address of another User, with an unknown user name, without the address and without the user name. Then send the right data. | 404 twice and 400 twice, and nobody gets a mail. Then 200 and one mail. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/RecoveryService.php); status observed |
| AUTH-14.3 | Negative | Send the request twice. Use the link, and send the request again. | The second request is refused with 403, and there is still one mail. After the link is used, 200 and a second mail. | Same docs; status observed |
| AUTH-14.4 | Happy path, negative | On the login page, select **Forgot Password?**. Submit the empty form, then a wrong address, then the right data. Do the last step again. | Messages that both fields can not be empty. Then "Username/Email Address not found". Then a message that the link was sent, and one mail. Then "Forbidden, please try later", and no second mail. | Observed on 10.1.8 |

**Boundaries:** the only one is the time during which a second request is refused. It is the time of the link, so AUTH-15.4 checks that a new request works after it.

## AUTH-15: Password recovery completion

| | |
|---|---|
| Requirement | The link opens a form that sets a new password. It works once, and for 3 hours by default. |
| Design technique | State transition: open, used and expired link; boundary values: before and after the time; roles |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

**Time of the link:** EspoCRM plans a background job for the end of this time. Jobs run here [only when a test starts them](../test-plan.md#tests-that-run-a-background-job), so AUTH-15.4 runs the job queue. It sets the time to 10 seconds with the config parameter `passwordRecoveryRequestLifetime`. AUTH-15.3 checks the default as the planned time of the job.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-15.1 | Happy path, negative, roles | For a regular User, a portal User and an administrator, set a new password with the ID in the link (`POST User/changePasswordByRequest`). Send the request again with another password. | 200. The new password works, and the old one does not. Then 404, and the password stays. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/Service.php); status observed |
| AUTH-15.2 | Negative | Send the request with an unknown ID, without the ID, without a password, with a password that breaks a strength rule, and with one of 151 characters. Then send the right data. | 404, 400, 400, 403 and 403. The old password still works. Then 200, so the link was not used up. | Same source; status observed |
| AUTH-15.3 | Happy path | Request a link and read the time of its job | 3 hours after the request | [Config parameters](https://docs.espocrm.com/administration/config-params/) in the EspoCRM docs |
| AUTH-15.4 | Boundary, negative | Set the time to 10 seconds and request a link. Run the job queue and use the link, before and after the time is over. Request a new link and use it. | Before: the link works. After: 404, and the old password still works. The new link works. | Same docs; status observed |
| AUTH-15.5 | Happy path | Log in, request a link and set a new password with it | The session is alive after the request and has ended after the change | Same source as AUTH-15.1; status observed |
| AUTH-15.6 | Happy path, negative | Select the link in a browser. Confirm the new password with another text, then with the same one. Select **Login** and log in. Select the link again. | "not confirmed properly", and the old password still works. Then "Password has been changed." and the login works. The link then shows that the request is not found, and no form. | Observed on 10.1.8 |

## AUTH-16: Recovery switches

| | |
|---|---|
| Requirement | The administrator can turn recovery off for everyone, for administrators, or for internal Users, and can have the form show the same message for a wrong address as for the right one |
| Design technique | Decision table: switch and type of the User |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

| Switch | Regular User | Administrator | Portal User |
|---|---|---|---|
| All off, as on a new instance | gets a link | gets a link | gets a link |
| **Disable password recovery** | refused | refused | refused |
| **Disable password recovery for admin users** | gets a link | refused | gets a link |
| **Disable password recovery for internal users** | refused | refused | gets a link |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-16.1 | Negative, roles | Request a link. Turn recovery off for everyone. Request a link for one User of each type, and use the first link. Turn recovery on again and repeat. | 403 each time, no mail, and the old password still works. Then 200 each time. | [Password recovery](https://docs.espocrm.com/administration/passwords/) in the EspoCRM docs; status observed |
| AUTH-16.2 | Negative, roles | Turn recovery off for administrators. Request a link for one User of each type. Turn the switch off and repeat the refused request. | As in the table, with 403 and no mail for a refusal. Then 200. | Same docs; status observed |
| AUTH-16.3 | Negative, roles | The same with the switch for internal Users | As in the table, with 403 and no mail for a refusal. Then 200. | [Description in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/Settings.json); status observed |
| AUTH-16.4 | Negative | Request a link with a wrong address. Turn on **Prevent email address exposure on password recovery form**. Send the right data, a wrong address and an unknown user name, then the right data again. | 404 with the switch off. With it on, 200 with the same body four times. Only the right address gets a mail, and only one. | Same source; status observed |
| AUTH-16.5 | Happy path | With exposure prevented, enter a wrong address in the form of the login page. Then turn recovery off for everyone and load the page again. | The form shows the same message as for a sent link, and there is no mail. Then the login page has no **Forgot Password?**. | Observed on 10.1.8 |

**Boundaries:** do not apply. Each switch is on or off.

## AUTH-17: Administrator sends a password link or generates a password

| | |
|---|---|
| Requirement | The administrator can send a User a link to set a password, or a generated password. Both go to the email address of the User and need outgoing mail. |
| Design technique | Decision table: who sends the request, state of the User, mail set up or not; roles |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-17.1 | Happy path, roles | As the administrator, send `POST UserSecurity/password/recovery` for a regular User, a portal User and another administrator. Set a password with the link in the mail. | 200, and the old password works until the link is used. Then the new one works and the old one does not. The job of the link is planned 2 days after the request. | [Existing users](https://docs.espocrm.com/administration/passwords/) and [config parameters](https://docs.espocrm.com/administration/config-params/) in the EspoCRM docs |
| AUTH-17.2 | Happy path, roles | Set the length of generated passwords to 14. Send `POST UserSecurity/password/generate` for the same types of Users. | 200. The mail has a password of 14 characters, which works. The old one does not. | [Existing users](https://docs.espocrm.com/administration/passwords/) in the EspoCRM docs; length: [setting in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/Settings.json) |
| AUTH-17.3 | Roles, negative | Send both requests as a regular User whose role can read the User, as a portal User, and without a login. Then send them as the administrator. | 403, 403 and 401. No mail, and the old password still works. Then 200 and two mails. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/Service.php): administrators only; status observed |
| AUTH-17.4 | Negative | Send both requests for an unknown User, without a User, and for a User without an address. Give this User an address and send both again. Send a link to an inactive User, make the User active, and send it again. | 404 for the unknown User and 400 without one. For the User without an address, a refusal with that reason, and the old password still works. 200 for the same User with an address. 403 and no mail for the inactive User, then 200. | Same source; status observed |
| AUTH-17.5 | Negative | Take the system's own address away, so that EspoCRM has no outgoing mail. Send both requests. Set up the mail again and repeat. | Both are refused with that reason, there is no mail, and the old password still works. Then 200 and two mails. | Same source |
| AUTH-17.6 | Happy path | As the administrator, open the page of a User and select **Send Password Change Link** and **Send**, then **Generate New Password** and **Yes**. Open the menu on the page of a User without an address. | One mail with a link and one with a password, which works. For the User without an address, the menu has neither. | Observed on 10.1.8 |

**Boundaries:** the length of a generated password is one value here. Its limits are those of the setting.

The mail with access data for a new User belongs to ADM-03 in the [coverage matrix](../coverage-matrix.md#all-rows).
