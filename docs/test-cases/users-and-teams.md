# Test cases: users and teams

Users with their types, access info email and own profile, and teams with their members, positions and use as a default team.

**Rules for all cases:**

- **Data:** every test creates its own Users, teams and records. Roles come from [`extra-roles.ts`](../../src/extra-roles.ts). The shared Users, the shared teams, the API User and the built-in administrator are never changed.
- **Administrators:** a test that creates one, or that could turn a User into one, deletes the User afterwards, also when it failed, and checks that. The same holds for a User whom EspoCRM should have refused. The fixtures are in [`temporary-admins.ts`](../../src/temporary-admins.ts).
- **Controls:** every refusal has a control that shows that the same request works for someone else or with another value, and a check that nothing changed or was saved. Where every field of a User is refused (ADM-04.2 to ADM-04.4), the control is only the title, sent by the administrator. ADM-04.5 shows that the administrator can change every field to such values.
- **Tests in `tests/settings`:** EspoCRM writes its configuration when a team gets or loses a member through the team, changes its roles or is deleted, when an API User is created, and when a role or a portal role is saved. The access info email needs an outgoing address, which is a setting. Cases with these steps run in `tests/settings`, one at a time, and have no `@critical` tag for that reason. The parallel cases use the roles that `setup` creates, and portal Users without a portal role.

[UserEntity]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/User.json
[UserAcl]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityAcl/User.json
[UserMassDelete]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/MassAction/User/MassDelete.php
[TeamMassDelete]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/MassAction/Team/MassDelete.php
[UserName]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/User/UserName/Valid.php
[UserNameView]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/user/fields/user-name.js
[UserLabels]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/User.json
[UserSave]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/RecordHooks/User/BeforeCreate.php
[UserDelete]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/RecordHooks/User/BeforeDelete.php
[UserAccess]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/Acl/User/AccessChecker.php
[UserService]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Services/User.php
[Acl]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/acl.json
[AclPortal]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/aclPortal.json
[PasswordService]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/Service.php
[PasswordSender]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/UserSecurity/Password/Sender.php
[TeamEntity]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/Team.json
[TeamDelete]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/RecordHooks/Team/BeforeDeleteCheck.php
[TeamLink]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/RecordHooks/Team/BeforeLinkUserCheck.php
[TeamUnlink]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/RecordHooks/Team/UnsetUserDefaultTeam.php
[Position]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/User/Api/PutTeamUserPosition.php
[OwnTeam]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/User/DefaultTeam/IsUserTeam.php
[Defaults]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/Defaults/DefaultPopulator.php
[DefaultsForm]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/helpers/model/defaults-populator.js
[Types]: https://docs.espocrm.com/administration/users-management/#user-types
[AccessInfo]: https://docs.espocrm.com/administration/users-management/#sending-access-info
[Inactive]: https://docs.espocrm.com/administration/users-management/#user-inactivating
[Teams]: https://docs.espocrm.com/administration/users-management/#teams
[Roles]: https://docs.espocrm.com/administration/roles-management/
[Assignment]: https://docs.espocrm.com/administration/roles-management/#assignment-permission

## Who may change what on a User record

This table and the lists in [`user-support.ts`](../../tests/api/user-support.ts) say the same. The tests send every field on its own.

| Who sends the request | Profile: salutation, first and last name, title, phone number, avatar | Everything else (list below) | Case |
|---|---|---|---|
| Administrator, on another User | Saved | Saved | ADM-04.5 |
| Administrator, on their own record | Title checked: saved | Type and `isActive` checked: ignored | ADM-04.6 |
| Regular User with the edit right, on their own record | Saved | Ignored | ADM-04.1 |
| Regular User without the edit right, on their own record | Refused | Refused | ADM-04.2 |
| Regular User, on another User | Refused | Refused | ADM-04.3 |
| Portal User, on their own record | Refused | Refused | ADM-04.4 |
| Portal User, on another User | Refused | Refused | ADM-04.3 |
| API User with the edit right, on their own record | Saved | Ignored | ADM-04.9 |
| API User, on another User | Refused | Not sent: the title alone is refused | ADM-04.9 |

- **Everything else:** password, user name, email address, gender, avatar colour, roles, teams, position in a team, default team, contact, accounts, working time calendar, layout set, dashboard template, authentication method, `isActive`, type, portals and portal roles.
- **Saved:** 200, and the administrator reads the new value.
- **Ignored:** 200 without an error, and the administrator reads the old value.
- **Refused:** 403, and nothing changed.
- **Avatar:** the image must be one that the sender may read, such as their own upload.
- **Gender and avatar colour** are ignored unless a role allows the field. The roles of these tests do not.
- **Portals and portal roles** are kept only for a portal User, also when the administrator sends them. So for a regular User and an API User, "ignored" says nothing about their rights here. The refusals do, and so does ADM-04.5 for a portal User.
- **Links:** roles and teams cannot be added through the links of a record either: ADM-04.10.
- Users change their own password in another way, with the current one: [AUTH-12](passwords.md#auth-12-change-own-password).

## ADM-01: Create, edit and deactivate a user

| | |
|---|---|
| Requirement | An administrator creates Users, changes them and makes them inactive. The user name is required and unique and has at most 50 characters: small letters, digits and `- _ @ .`. |
| Design technique | State transition: active, inactive, deleted; boundary values; equivalence classes of the characters; decision table: who creates which type |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-01.1 | Happy path | Create a User with a user name and a last name. Change the user name and the names. Make the User inactive, then active again. | A new User is regular and active. Each change is read back. | [Inactive Users][Inactive]; [User fields][UserEntity] |
| ADM-01.2 | Boundary | Create with a user name of 50 characters, and a first name, last name and title of 100 characters of two bytes each. Then create and update with each of them one longer. | The longest are saved as sent. One more answers 400 with `maxLength`, and nothing is saved or changed. | [User fields][UserEntity]; 100 for the name parts observed |
| ADM-01.3 | Negative | Create with `- _ @ .` in the user name. Then create and update with a space, a capital, `é`, `+`, `/`, `<`, an empty value and `null`, and create without a user name. | The first is saved. The others answer 400 with `valid` or `required`, and nothing is saved or changed. | [Hint of the field][UserLabels]; [check of the name][UserName] |
| ADM-01.4 | Negative | Create and rename with the user name of another User, while that User is active, inactive and deleted | 409 while the User is active or inactive, and nothing is saved or changed. After the deletion the name is free. | [Checks before saving][UserSave]; free name observed |
| ADM-01.5 | Roles | A regular User who may read Users, and a portal User, create a regular User and an administrator. Then an administrator creates one. | 403 four times and nothing is saved, then 200 | [Access to Users][UserAccess] |
| ADM-01.6 | Happy path, negative | In the UI, save an empty form, then use a taken user name, then one with capitals and a space. Make the User inactive. | "User Name is required" and "Last Name is required", and nothing is sent. "User Name already exists". The form changes capitals into small letters and the space into `_`. Then the User is inactive. | [User name in the form][UserNameView]; messages observed |

The form requires a last name. The API leaves this check out, as the [User fields][UserEntity] say (`suppressValidationList`), so there is no case for it. Two user names cannot differ only in capitals, because capitals are refused. That an inactive User cannot log in is [AUTH-05](sessions.md#auth-05-inactive-and-unknown-users).

**Boundaries:** ADM-01.2.

**Roles:** ADM-01.5. An API User is ADM-05.4. Who may change a User is in the [table above](#who-may-change-what-on-a-user-record).

## ADM-02: User types

| | |
|---|---|
| Requirement | A User is regular, an administrator, a portal User or an API User. The type decides where the User gets in and what they may do. |
| Design technique | Equivalence classes: the four types, internal and unknown ones; decision table: type against place |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-02.1 | Roles | A regular User, an administrator and a portal User log in, read the list of roles and try the place of the other | Only the administrator reads the roles. The portal User gets 401 in the application, the other two in the portal. | [User types][Types]; status observed |
| ADM-02.2 | Negative | Create and update with the types `system`, `super-admin`, `manager` and `Admin` | 403 for the first two, 400 for the others. Nothing is saved or changed. | [Checks before saving][UserSave]; [User fields][UserEntity] |
| ADM-02.3 | Happy path | The administrator changes a regular User to an administrator and back, while the User is logged in | The User can read the list of roles, then no longer | [User types][Types] |
| ADM-02.4 | Happy path | In the UI, open the list of types in the form, choose **Admin** and save | The list has Regular and Admin only. The User is an administrator. | [User types][Types]; list observed |
| ADM-02.5 | Happy path | In the UI, create a portal User without a contact on the page for portal Users, with a portal and a password | The type is Portal and cannot be chosen. The new User logs in to the portal. | [User types][Types] |
| ADM-02.6 | Happy path, negative | Create an API User with an API key and a password. Use the key, then log in with the password. | The key works. The User is not an administrator. The password gives 401. The user name is also the last name. | [User types][Types]; last name observed |
| ADM-02.7 | Happy path | In the UI, create an API User on the page for API Users | The type is API and cannot be chosen. The key of the User works. | [User types][Types] |

ADM-02.6 and ADM-02.7 are in `tests/settings`, because creating an API User writes the configuration.

**Boundaries:** do not apply. The type is one of a fixed list.

**Roles:** ADM-02.1. Nobody but an administrator can choose a type: ADM-01.5 and ADM-04.1 to ADM-04.4.

## ADM-03: Access info email

| | |
|---|---|
| Requirement | When the administrator chooses it, a new User gets an email with their user name and a link to set a password |
| Design technique | Decision table: chosen, address, active, password given, outgoing mail; state transition of the link |
| Type | Automated, API and UI, with the mail server |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-03.1 | Happy path, negative | Create a regular User, an administrator and a portal User with the choice. Set a password with the link, log in, then use the link again. | One mail each, with the user name, without a password, and with a link to the place where the User logs in. The link is removed after 48 hours. It works once: the second time is 404, and that password does not log in. | [Access info][AccessInfo]; [sending][PasswordService]; 48 hours observed |
| ADM-03.2 | Negative | Create with the choice off, without the choice, inactive, and without an address. Then a User who gets the mail. | The Users are created. Only the last one gets a mail. | [Creating a User][UserService]; [sending][PasswordService] |
| ADM-03.3 | Happy path | Create with a password from the administrator and the choice | The mail has this password and no link. The User logs in with it. | [Mail text][PasswordSender] |
| ADM-03.4 | Negative | Without the outgoing address of the system, create with the choice. Then set the address and create another User. | The first User is created and gets no mail. The second one gets it. | [Sending][PasswordService] |
| ADM-03.5 | Happy path | In the UI, create a User with the box unticked and one with it ticked. Open the link and set a password. | The box appears once there is an address, and is ticked. Only the second User gets a mail, and logs in with the new password. | [Access info][AccessInfo]; behaviour of the box observed |

All of them are in `tests/settings`, because they set the outgoing address of the system.

**Boundaries:** the time and the other limits of a password link are the same for every link: [AUTH-15](passwords.md#auth-15-password-recovery-completion) and [AUTH-17](passwords.md#auth-17-administrator-sends-a-password-link-or-generates-a-password).

**Roles:** ADM-03.1 has the types that log in with a password. Only an administrator creates Users: ADM-01.5.

## ADM-04: A user's own profile

| | |
|---|---|
| Requirement | A User changes their own profile only when their role allows it, and never their rights. Nobody but an administrator changes another User. |
| Design technique | Decision table: who sends the request against the field, as in the [table above](#who-may-change-what-on-a-user-record) |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-04.1 | Roles, security | A User with the edit right sends every field of their own record, one at a time | The profile is saved. The rest is ignored: the old password still works and the User is no administrator. | [Restricted fields][UserAcl]; [access by default][Acl] |
| ADM-04.2 | Roles, security | A User who may only read their record sends every field | 403 each time and nothing changes | [Roles][]; [access to Users][UserAccess] |
| ADM-04.3 | Roles, security | A regular User who may read all Users, and a portal User, send every field of another User | 403 each time and nothing changes | [Access to Users][UserAccess] |
| ADM-04.4 | Roles, security | A portal User sends every field of their own record | 403 each time and nothing changes | [Portal access][AclPortal] |
| ADM-04.5 | Happy path | The administrator changes every field of a regular User, and the portals and portal roles of a portal User | Each value is read back, and the new password works | [User fields][UserEntity] |
| ADM-04.6 | Negative | An administrator sends inactive, the type `regular` and a title for their own record. Then another administrator sends the first two. | Only the title is saved. Then the other two are saved. | [Update of a User][UserService] |
| ADM-04.7 | Roles | In the UI, a User with the edit right opens the form of their record, changes the first name and title and saves | First name, title and phone number have inputs. User name, email address, type, teams, default team, roles and working time calendar are only shown, and the box for active is disabled. There is no password. The changes are saved. | [Restricted fields][UserAcl]; [access by default][Acl] |
| ADM-04.8 | Roles | In the UI, a User without the edit right opens their page and the address of the form | No **Edit**. The form answers "You don't have access to this area." | [Roles][]; message observed |
| ADM-04.9 | Roles | An API User with the edit right sends every field of their own record, then the title of another User | As ADM-04.1. For the other User 403, and nothing changes. The administrator then makes the API User a regular one, because only so the password can be tried: the old one works. | [Restricted fields][UserAcl]; [access by default][Acl] |
| ADM-04.10 | Roles, security | A User who may edit their record and read teams adds a role and a team to it through the links of the User, the role and the team. Then the administrator sets both on the record of the User. | 403 four times. The record is unchanged and accounts stay closed. Then both are saved and accounts are open. | [Links of a User][UserEntity]; [restricted links][UserAcl]; status observed |

ADM-04.9 is in `tests/settings`, because creating an API User writes the configuration.

In ADM-04.10, the links from the User to roles and teams, and from the role to its Users, are read-only for everyone: the administrator gets 403 too. So the control sets the same role and team on the record. For the link from the team, the control with the same request is ADM-06.5.

**Boundaries:** the lengths are in ADM-01.2.

**Roles:** the table above has every type of User.

## ADM-05: Delete a user

| | |
|---|---|
| Requirement | An administrator deletes other Users, never themselves. Nobody else deletes a User. |
| Design technique | Decision table: who deletes whom; state transition: logged in, deleted |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-05.1 | Happy path | Delete a User who is logged in and has an account | The session and a new login give 401, the record of the User 404. The account stays unchanged and keeps the ID of the User, without the name. | Observed |
| ADM-05.2 | Negative, security | An administrator of the test deletes themselves: alone, and in a mass action together with another User. Then only the other User, and another administrator deletes them. | 403 twice, and both Users stay. Then both are deleted. | [Check before deleting][UserDelete]; [mass action][UserMassDelete] |
| ADM-05.3 | Roles, security | A regular User who may read Users, and a portal User, delete another User and themselves | 403 four times and nobody is deleted. The administrator can delete that User. | [Access to Users][UserAccess] |
| ADM-05.4 | Roles | An API User creates a User, deletes another one and themselves | 403 each time and nothing changes. The administrator can do the first two. | [Access to Users][UserAccess] |
| ADM-05.5 | Happy path | In the UI, the administrator chooses **Remove** on the page of a User and confirms | The list opens and the User is deleted | Observed |

ADM-05.4 is in `tests/settings`, because creating an API User writes the configuration.

**Boundaries:** do not apply.

**Roles:** ADM-05.2 to ADM-05.4.

## ADM-06: Teams

| | |
|---|---|
| Requirement | A team has a name, roles, positions, a layout set and a working time calendar. Its members get its roles. Only an administrator changes teams. |
| Design technique | Boundary values; state transition: in the team, out of the team; decision table: who may do what |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-06.1 | Happy path | Create a team with all fields. Change the name and positions, and empty the layout set and calendar. | Both times the values are read back. The roles and the description stay. | [Team fields][TeamEntity] |
| ADM-06.2 | Boundary, negative | Create with a name and a position of 100 characters of two bytes each. Then create and update with one more, a name with `<b>`, an empty position, a text instead of the list, and a role, layout set and calendar that do not exist. | 100 are saved. The others answer 400 with the rule, unknown records 403. Nothing is saved or changed. | [Team fields][TeamEntity]; 403 observed |
| ADM-06.3 | Roles, security | A User without a role is added to a team with a role that reads accounts, and taken out again, on the record of the User | An account answers 403, then 200, then 403 | [Teams][]; [Roles][] |
| ADM-06.4 | Roles | The same through the team: add the User, take the role from the team, give it back, take the User out | 403 before, then 200, 403, 200, 403 | [Teams][]; [Roles][] |
| ADM-06.5 | Roles | A regular User who may read teams, and a portal User, create, change and delete a team, and add and remove a member. Then the administrator. | 403 each time and nothing changes. The administrator can do all five. | [Access to fields and entity types][Acl]; status observed |
| ADM-06.6 | Happy path | In the UI, create a team with all fields, then change the name and the description | The page shows all values after a reload. The name takes 100 characters. | [Team fields][TeamEntity] |

ADM-06.4 and ADM-06.5 are in `tests/settings`, because the change of a member or a role through the team writes the configuration.

**Boundaries:** ADM-06.2.

**Roles:** ADM-06.3 to ADM-06.5. How roles of a User and of teams combine is ROLE-34. Here the layout set and the calendar are only saved: what they do is CUST-17 and ADM-44.

## ADM-07: Team members and positions

| | |
|---|---|
| Requirement | A member has one of the positions of the team or none. A team with members cannot be deleted. |
| Design technique | Equivalence classes of the position; state transition: with members, without members |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-07.1 | Happy path, negative | On the team, give a member each position, none, and then an unknown one, one in small letters, one of another team, an empty one and a number | The first are saved, for this team only. The others answer 400 and the position stays. | [Setting a position][Position] |
| ADM-07.2 | Roles | A member who may read the team, and a portal User, set the position. Then the administrator. | 403 twice and no change, then saved | [Setting a position][Position] |
| ADM-07.3 | Negative | Delete a team with two members, with only an inactive one, together with an empty team in a mass action, and without members | 409 twice. The mass action deletes only the empty team. Without members the team is deleted. | [Check before deleting][TeamDelete]; [mass action][TeamMassDelete] |
| ADM-07.4 | Negative | Add a portal User through the team and on the record of the User. Then add a regular User. | 403, then ignored: the team has no member. The regular User becomes one. | [Check of a member][TeamLink]; ignored observed |
| ADM-07.5 | Happy path | In the UI, open **Change Position** of a member on the page of the team and choose one | The list has an empty value and the positions of the team. The choice is saved and shown. | [Setting a position][Position] |
| ADM-07.6 | Negative, happy path | In the UI, remove a team with a member. Then unlink the member and remove the team. | "Cannot remove the team as it has users.", and the team stays. Then it is removed. | [Check before deleting][TeamDelete] |

ADM-07.3, ADM-07.4 and ADM-07.6 are in `tests/settings`, because they change members through the team or delete a team.

**Boundaries:** one member is enough to keep a team: ADM-07.3. The length of a position is ADM-06.2.

**Roles:** ADM-07.2. Who may add and remove members is ADM-06.5.

## ADM-08: Default team

| | |
|---|---|
| Requirement | New records of a User get the default team of the User, which is one of their own teams |
| Design technique | Decision table: may the User choose teams, has the User a default team, teams in the request |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ADM-08.1 | Roles | Users who cannot choose teams, because of the assignment permission `no` or a read-only field, create accounts: without teams, with an empty list, with the default team, with a team of others, and without having a default team | The account has the default team, or none if the User has none. The team of others is refused with 403 and nothing is saved. With the read-only field it is ignored. | [Default values][Defaults]; [assignment permission][Assignment] |
| ADM-08.2 | Roles | A User with a default team who can choose teams creates accounts through the API without teams, with another team and with the default team | Exactly the teams of the request. EspoCRM adds none, because this is the job of the form. | [Default values][Defaults] |
| ADM-08.3 | Negative | Create and update a User with a default team that is not one of theirs or does not exist, and create one without teams. Then change it to another own team and to none. | 400 with `isUserTeam`, and nothing is saved or changed. Then both are saved. | [Check of the default team][OwnTeam] |
| ADM-08.4 | State transition | Take a User out of another team, then out of the default team, through the team | The default team stays, then it is empty | [Leaving a team][TeamUnlink] |
| ADM-08.5 | Happy path | In the UI, a User who can choose teams saves a new account as it opens, then one with another team. A User without a default team opens the form. | The form has the default team, and the account gets it. The other account gets the other team only. The last form has no team. | [Default values in the form][DefaultsForm] |

ADM-08.4 is in `tests/settings`, because the change of a member through the team writes the configuration.

**Boundaries:** do not apply. There is one default team or none.

**Roles:** ADM-08.1 and ADM-08.2. Who may set teams on a record is ROLE-13.
