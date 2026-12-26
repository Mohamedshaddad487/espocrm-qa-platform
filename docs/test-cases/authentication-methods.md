# Test cases: API authentication and access restrictions

How API Users and tokens authenticate, and what the administrator can do about who gets in. These are functional tests of the methods that EspoCRM offers. They are not security tests.

**Rules for all cases:**

- **Data:** every test creates its own Users, administrators and API Users. Only AUTH-23.4 and AUTH-27.6 also use shared Users, who read a page or are refused.
- **Who gets in:** the check is `GET App/user`, the request that the login form sends. 200 means that EspoCRM lets the sender in.
- **Refusals:** each one has a control: the same request works for another User, with the right data or without the restriction. A refused request must leave the key, the session or the record as it was. Where a request only asks to be let in, nothing could change.
- **API Users:** EspoCRM writes its configuration when one is created. So all tests with a new API User are in the `settings` project, where no other test runs at the same time.
- **Secrets:** keys, signatures, tokens and cookies are never in a test title, a message or an address, because the log is public.
- **Sources:** the source of a case is about its rule. The status codes were observed on 10.1.8.

## AUTH-23: API key

| | |
|---|---|
| Requirement | An API User gets in with their API key. A new key ends the old one, and only an administrator can generate it. |
| Design technique | Equivalence classes: valid, empty, shortened, changed and replaced key; state of the User; roles |
| Type | Automated, API, in the `settings` project |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-23.1 | Happy path | For two API Users, send a request with their key in the header `X-Api-Key` | 200, and the answer names the User of that key | [Authentication by API Key](https://docs.espocrm.com/development/api/) in the EspoCRM docs |
| AUTH-23.2 | Negative, boundary | Send an empty key, the key without its last character, and the key with another last character. Then send the right key. | 401 three times, then 200 | Observed on 10.1.8 |
| AUTH-23.3 | Happy path | As the administrator, generate a new key (`POST UserSecurity/apiKey/generate`) | The new key works, and the old one answers 401. The key of another API User still works. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/ApiService.php) |
| AUTH-23.4 | Roles, negative | Generate a new key as a Sales Manager who can read the API User, and as a portal User, who cannot read them. Then do it as the administrator. | 403 twice, and the old key still works. Then 200, and the old key has ended. | Same source: administrators only |
| AUTH-23.5 | Negative | As the administrator, generate a key without an ID, for an unknown ID and for a regular User. Then do it for an API User. | 400, 404 and 403. The key of the API User still works. Then 200. | Same source |
| AUTH-23.6 | Negative | Use the key, make the API User inactive, and make them active again | 200, then 401, then 200 | Observed on 10.1.8 |

An unknown key is also part of [P2](login-and-permissions.md#p2-request-without-valid-credentials).

## AUTH-24: HMAC

| | |
|---|---|
| Requirement | An API User with the method HMAC gets in when each request is signed with the secret key |
| Design technique | Equivalence classes: each part of the signature right or wrong; state of the User |
| Type | Automated, API, in the `settings` project |
| Status | Runs in CI |

**Format:** the header `X-Hmac-Authorization` holds `apiKey:signature` in Base64. The signature is the HMAC-SHA-256 of the method, a space, a slash and the path, such as `GET /Account`, as a hexadecimal number. The tests compute it themselves.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-24.1 | Happy path | As an API User whose role gives access to their own accounts, create, change, read, list and delete an account with signed requests. The list request has a query, which is not signed. | 200 each time. The account has the API User as its creator, has the changed description and is in the list. After the deletion it answers 404. | [HMAC Authentication](https://docs.espocrm.com/development/api/) in the EspoCRM docs; query observed on 10.1.8 |
| AUTH-24.2 | Negative | Change an account with the secret key of another API User, with the signature of another method and of another path, with an unknown API key, and with the API key alone in `X-Api-Key`. Then send the right signature. | 401 five times, and the account does not change. Then 200, and the description is saved. | Same docs; status observed |
| AUTH-24.3 | Happy path, negative | Generate new keys as the administrator. Sign with both new keys, with both old ones, and with the new API key and the old secret key. | 200, 401 and 401 | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/ApiService.php) |
| AUTH-24.4 | Negative | Sign a request, make the API User inactive, and make them active again | 200, then 401, then 200 | Observed on 10.1.8 |

**Boundaries:** do not apply. A signature is right or wrong. **Roles:** who may generate the keys is the subject of AUTH-23.4.

## AUTH-25: Token with cookie secret

| | |
|---|---|
| Requirement | A login can ask for a token secret, as the login form does. EspoCRM sets it as a cookie, and the token then works only together with this cookie. |
| Design technique | Decision table: token with or without a secret; right, other, empty and missing cookie |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-25.1 | Happy path, negative, roles | As a regular User, a portal User and an administrator, log in twice with the header `Espo-Authorization-Create-Token-Secret`. Use the first token with its cookie, without a cookie, with an empty one and with the cookie of the second session. Use both tokens with their own cookies. | Each login sets the cookie `auth-token-secret`. 200, then 401 three times. Then 200 for both. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Authentication/Authentication.php) |
| AUTH-25.2 | Happy path | Log in without this header, and use the token without a cookie | No cookie is set, and the token works | Same source |
| AUTH-25.3 | Happy path | Log in twice, and log out in the first session | The cookie is removed. The first token answers 401, also with its old cookie. The second session is alive. | Same source |

**Boundaries:** do not apply. A cookie is right or wrong.

## AUTH-26: IP address restriction

| | |
|---|---|
| Requirement | With the restriction on, only listed addresses and ranges get in. Excluded Users get in from any address, and portals are not affected. |
| Design technique | Decision table: check on or off, address listed or not, type of the User, excluded or not; boundary values of a range |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

**Addresses:** the address that is refused belongs to a container of its own. The address of all tests stays on the list, except in AUTH-26.6. A container cannot choose its address, so AUTH-26.4 sends its requests inside the container of EspoCRM, from addresses that start with 127.

**The administrator is never locked out:** `admin` is on the list of excluded Users in the same request that turns the check on, or before it.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-26.1 | Happy path, negative, roles | For a regular User and an administrator: fill in the list without the address of the container, and leave the check off. Turn it on. Add the address to the list. Each time, log in from the container and send a request there in an open session. | 200, then 403, then 200, for the login and the session. While the container is refused, the same User gets in from the listed address. | [IP address whitelist](https://docs.espocrm.com/administration/security/#ip-address-whitelist) in the EspoCRM docs; sessions: [source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Authentication/Hook/Hooks/IpAddressWhitelist.php) |
| AUTH-26.2 | Happy path, negative | Exclude one of two Users from the check, and log in as both from the container. Then exclude the other one instead. | 200 for the excluded User and 403 for the other one, both times | [Description in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/Settings.json) |
| AUTH-26.3 | Roles | Send a request from the container as an API User and as a portal User, before and after turning the check on | 200 for both before. After: 403 for the API User and 200 for the portal User. | Same description: "Portals are not affected by restriction."; API User observed |
| AUTH-26.4 | Boundary | List the range `127.0.1.8/29` and log in from .7, .8, .15 and .16. List only `127.0.1.8` and log in from .7, .8 and .9. | 200 for .8 and .15, and 403 for .7 and .16. Then 200 for .8, and 403 for .7 and .9. Before the check is on, the refused addresses get in. | Same description: "A list of IP addresses or ranges in CIDR notation." |
| AUTH-26.5 | Boundary, negative | Save the items `192.0.2.1`, `192.0.2.0/24`, `192.0.2.1/32`, `2001:db8::1` and `2001:db8::/128`. Then try `192.0.2.256`, `192.0.2`, `192.0.2.0/`, `192.0.2.0/x`, `2001:db8::/129` and `example.com`. | 200, and the item is saved. Then 400 for this field, and the list stays. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/Settings/AuthIpAddressWhitelist/Valid.php) |
| AUTH-26.6 | Happy path, negative | As an excluded administrator, open **Administration > Authentication**, select **Restrict access by IP address**, add another address and save. Log in as a regular User in the browser. Exclude this User and log in again. | The settings are saved. "Access denied" is shown and the form stays. Then the login works. | Observed on 10.1.8 |

**Does not apply here:** a login from an IPv6 address, because the network of the containers has only IPv4. AUTH-26.5 checks only that the list accepts such an address.

## AUTH-27: Log in as another user

| | |
|---|---|
| Requirement | An administrator can open a session as a regular User with their own password. The administrator's own session goes on. |
| Design technique | Decision table: type of the User who logs in and of the other User; equivalence classes of the password |
| Type | Automated, UI and API. AUTH-27.7 is in the `settings` project. |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-27.1 | Happy path, negative | As an administrator, open the page of a regular User and select **Log in** in the "..." menu. Open the **Login Link** in a second browser session. Enter a wrong password, then the own one. Load the page again, and log out. | The form names the administrator and the User. "Wrong username/password" is shown. Then the menu shows the name of the User and no **Administration**, also after loading again. After the logout, the first session still shows the administrator and **Administration**. | [Logging in as another user](https://docs.espocrm.com/administration/users-management/#logging-in-as-another-user) in the EspoCRM docs; messages observed on 10.1.8 |
| AUTH-27.2 | Happy path, roles | Log in as another User through the API, with the header `X-Another-User`. In this session, read the User and the list of roles. Read the roles in the administrator's own session. | The answer names the other User. 200 for the User and 403 for the roles. 200 in the administrator's session. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Authentication/Authentication.php) |
| AUTH-27.3 | Negative | The User has another password than the administrator. Log in as this User with a wrong password, without one, with the password of the User and with that of the administrator. | 401 three times, then 200 | Same docs as AUTH-27.1: "Requires re-entering admin password" |
| AUTH-27.4 | Roles, negative | Send the request of AUTH-27.2 as a regular User and as a portal User. Repeat their login without the header, and the request as an administrator. | 401, then 200 and 200 | Same source as AUTH-27.2 |
| AUTH-27.5 | Negative | As an administrator, log in as another administrator, as a portal User, as an unknown User and as a regular User | 401 three times, then 200 | Same source as AUTH-27.2 |
| AUTH-27.6 | Roles, negative | As an administrator, open the menu on the pages of another administrator, a portal User and a regular User. As a Sales Manager, open the own page and that of a User of the team. | **Log in** is only in the menu for the regular User. The Sales Manager finds it on neither page. | Observed on 10.1.8 |
| AUTH-27.7 | Negative | Set the config parameter `authAnotherUserDisabled`. Log in as another User, and open the menu on the page of a regular User. Take the parameter away and repeat. | 401, while the own login works, and no **Log in** in the menu. Then 200, and the item is back. | [Config parameters](https://docs.espocrm.com/administration/config-params/) in the EspoCRM docs; status observed |

**Boundaries:** do not apply. There is no limit in this feature.

## AUTH-28: Maintenance mode

| | |
|---|---|
| Requirement | In maintenance mode, only administrators have access. Open sessions of others are refused, and go on when the mode is off again. |
| Design technique | Decision table: type of the User, new login or open session, mode on or off |
| Type | Automated, UI and API, in the `settings` project |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| AUTH-28.1 | Happy path, negative, roles | For a regular User, a portal User and an administrator: log in, use an open session, and log in with a wrong password. Do it before the mode is on, while it is on, and after it. | Before and after: 200, 200 and 401. While it is on: the same for the administrator, and 503, 503 and 401 for the others. | [`maintenanceMode`](https://docs.espocrm.com/administration/config-params/) in the EspoCRM docs; status observed |
| AUTH-28.2 | Negative | Send a request with the key of an API User, before, during and after the mode | 200, 503 and 200 | Same docs; status observed |
| AUTH-28.3 | Happy path, negative | As an administrator, select **Maintenance Mode** in **Administration > Settings** and save. As a regular User, log in, and open another page in an open session. Log in as the administrator. Turn the mode off in the same place, and load the page of the open session again. | The regular User sees "The application currently is in maintenance mode." both times, and the login form stays. The administrator gets in and sees a notice. After the mode is off, the regular User goes on without a new login. | Observed on 10.1.8 |

**Boundaries:** do not apply. The mode is on or off. **Not covered:** background jobs while the mode is on.
