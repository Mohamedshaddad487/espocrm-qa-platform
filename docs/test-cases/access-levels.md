# Test cases: access levels

What a role gives on records: each action at each level, team isolation, scopes without access, several roles, the baseline role, deleting own new records, and categories.

**Rules for all cases:**

- **Who acts:** every request and page under test belongs to a regular or portal User, never to the API User. The API User and the administrator prepare records and read the result. The roles are the [shared Users' roles](../test-plan.md#environment) and those of [`extra-roles.ts`](../../src/extra-roles.ts).
- **Controls:** every refusal has a control, and a check that the record did not change.
- **Status codes:** 403 for a refusal and 404 for a deleted record, both observed on 10.1.8.

[Roles]: https://docs.espocrm.com/administration/roles-management/
[Levels]: https://docs.espocrm.com/administration/roles-management/#levels
[Table]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Acl/Table/DefaultTable.php
[Checker]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Acl/DefaultAccessChecker.php
[RoleList]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Acl/Table/DefaultRoleListProvider.php
[Config]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php

## The decision table

The cases of ROLE-05 and ROLE-11 take their roles and their expected answers from [`access-levels.ts`](../../src/access-levels.ts). A record is **own** when it is assigned to the User, **team** when it is assigned to someone else and belongs to a team of the User, and **other** when neither applies. Source: [Levels][].

| Level | Own | Team | Other |
|---|---|---|---|
| all | allowed | allowed | allowed |
| team | allowed | allowed | refused |
| own | allowed | refused | refused |
| no | refused | refused | refused |

Create has no ownership: it is yes or no.

## ROLE-05: All action and level combinations

| | |
|---|---|
| Requirement | Create is yes or no. Read, edit, delete and stream reach the records that their level names. |
| Design technique | Decision table: action, level and ownership |
| Type | Automated, API |
| Status | Runs in CI |

The cases use accounts. For edit, delete and stream, the roles read every record, so that only the level of the action decides. In each of these roles the three levels differ.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-05.1 | Happy path, negative | For each level of **Read**: read an own, a team and an other account | 200 or 403, as in the table. Nothing changes. | [Levels][] |
| ROLE-05.2 | Happy path, negative | For each level of **Edit**: change the description of the three accounts | As in the table. An allowed change is saved, a refused one changes nothing. | [Levels][] |
| ROLE-05.3 | Happy path, negative | For each level of **Delete**: delete the three accounts | As in the table. A deleted account answers 404, a refused one is unchanged. | [Levels][] |
| ROLE-05.4 | Happy path, negative | For each level of **Stream**: request the stream of the three accounts | As in the table | [Levels][] |
| ROLE-05.5 | Happy path, negative | With create **yes** and with create **no**: create an account | 200 and the account exists, or 403 and there is none | [Actions](https://docs.espocrm.com/administration/roles-management/#actions) |

**Boundaries:** the lowest and the highest level, `no` and `all`, and the two levels between them.

**Negative input:** the refused cells. Saving a role with a wrong level is about editing roles, which is row ROLE-31.

**Roles:** every case. Portal roles have other levels and are not part of this row.

## ROLE-06: Team isolation on opportunities, accounts and contacts (P8)

| | |
|---|---|
| Requirement | The rules of [P3 to P6](login-and-permissions.md#p3-salesperson-sees-only-the-leads-of-their-own-team) for leads also apply to opportunities, accounts and contacts |
| Design technique | Decision table: User of team A or B, record of team A or B, own record or a teammate's |
| Type | Automated, API and UI |
| Status | Runs in CI |

The shared Users act: Salesperson A and B read their team and edit their own records, and may not delete. Sales Manager A edits and deletes the records of the team. Each case runs for all three record types.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-06.1 | Negative, roles | As each Salesperson, read, list and request the stream of the record of the other team | 403, and the list does not hold it. The Salesperson of its team reads, lists and streams it. Nothing changes. | [Levels][] |
| ROLE-06.2 | Happy path, negative | As Salesperson A, change an own record and a teammate's. Then Sales Manager A changes the teammate's. | 200, then 403 with nothing changed, then 200 | [Levels][] |
| ROLE-06.3 | Roles | Delete a record of Salesperson A as that User, then as Sales Manager A | 403 and unchanged, then 200 and 404 | [Levels][] |
| ROLE-06.4 | Negative | In the UI, both Salespersons search the list for the text that both names start with | Each finds only the record of their own team | [Levels][] |
| ROLE-06.5 | Roles | In the UI, Salesperson A opens an own record and a teammate's | **Edit** only on the own record | [Levels][]; buttons observed |

**Boundaries:** do not apply. The rules have no range; the edge between own and team record is ROLE-06.2.

**Negative input:** the refused requests. There is no input to validate.

## ROLE-07: Scope disabled or no role

| | |
|---|---|
| Requirement | A User without access to a scope cannot see or change its records: the API refuses, there is no tab, and a direct link shows an error page |
| Design technique | Equivalence classes: the scope disabled in a role, not listed in a role, no role at all |
| Type | Automated, API and UI |
| Status | Runs in CI |

The scope is accounts.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-07.1 | Negative, roles | With each of the three: list, read, create, edit, delete, request the stream, follow, list the contacts of an account and link one. The account is assigned to the User. Then a User with access sends the same calls. | 403 for each call, and the account, its contacts and the new name are unchanged. 200 for the other User. | [Permission table][Table]: what no role names is refused |
| ROLE-07.2 | Negative, roles | In the UI, with a role that disables accounts and with no role: look at the tabs and open the list, a record and the create form by their links | No **Accounts** tab. Each link shows an error page that says the address cannot be handled. A User with access has the tab, and the three links open the list, the record and the form. | Observed on 10.1.8 |

**Happy path:** the control of both cases.

**Boundaries:** do not apply. Access to a scope is on or off.

## ROLE-08: Several roles combined

| | |
|---|---|
| Requirement | With several roles, the most permissive level wins, whether a role comes from the User or from a team |
| Design technique | Decision table: source of each of two roles; level of each action |
| Type | Automated, API |
| Status | Runs in CI |

The first role reads all accounts, edits none and disables contacts. The second reads only own accounts, has the edit level all and reads contacts. Neither deletes. The records belong to another User and team.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-08.1 | Happy path, roles | With the roles from User and User, User and team, team and User, team and team: read and edit the account, read the contact, delete the account | 200 three times, then 403 and the account is unchanged | [Roles][]: more permissive wins; [Permission table][Table] |
| ROLE-08.2 | Negative | Give a User only one of the two roles, directly and through a team, and repeat the reads. With the first role alone, also edit. | Each role alone refuses what only the other gives, so ROLE-08.1 needs both | [Levels][] |
| ROLE-08.3 | Boundary | One role reads own accounts, a team's role reads the team's. Read an account of a team of the User and one of another team, both assigned to someone else. | 200, then 403: `team` wins over `own` and gives no more | [Levels][] |

**Negative input:** does not apply. Nothing is entered.

## ROLE-09: Baseline role

| | |
|---|---|
| Requirement | One role can apply to all internal Users underneath their own roles |
| Design technique | State transition: without, with and again without the baseline; equivalence classes: internal and portal User |
| Type | Automated, API and UI, in the `settings` project |
| Status | Runs in CI |

The baseline role reads all accounts, unless a case says otherwise.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-09.1 | Happy path, boundary | A User without a role reads an account before the baseline is set, while it is set and after it is taken away. Also edit while it is set. | 403, 200, 403. The edit is refused and changes nothing. | [Roles][], baseline role |
| ROLE-09.2 | Roles | A User with own access reads and edits under the baseline, and a User whose role disables accounts reads. Then the baseline disables accounts. | The higher level wins on both sides: the baseline adds reading, the own role keeps editing own records only, and a disabled scope takes nothing away | [Roles][]; [role list][RoleList] |
| ROLE-09.3 | Negative, roles | With the baseline set, a portal User without access and an internal User without a role read the account | 403 for the portal User, 200 for the internal User | [Roles][]: internal Users |
| ROLE-09.4 | Negative, roles | A Sales Manager sets the baseline role, then the administrator | 403 and the setting is unchanged, then 200 | Status observed on 10.1.8 |
| ROLE-09.5 | Happy path | In the UI, a User without a role looks at the tabs before and after the baseline is set, and opens an account | No **Accounts** tab before. Then the tab and the account. | [Roles][]; tabs observed |

## ROLE-10: Deleting your own new records

| | |
|---|---|
| Requirement | Off as installed. When on, a User can delete a record that they created, for a set time, 24 hours as installed, if it is still assigned to them. |
| Design technique | Decision table: setting, creator, assigned User, age |
| Type | Automated, API and UI; ROLE-10.2 to ROLE-10.5 in the `settings` project |
| Status | Runs in CI |

The User is Salesperson A, whose role creates leads and does not delete them.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-10.1 | Negative | As installed, create a lead assigned to yourself and delete it. Then the Sales Manager deletes it. | 403 and unchanged, then 200 | [Default of `aclAllowDeleteCreated`][Config] |
| ROLE-10.2 | Happy path | Turn the setting on, create a lead and delete it | 200, then 404 | [Access check][Checker] |
| ROLE-10.3 | Negative, roles | Delete a lead that the API User created and assigned to you, and an own one that is now assigned to someone else. Then assign the own one back. | 403 twice and nothing changes, then 200 | [Access check][Checker] |
| ROLE-10.4 | Boundary | Check that the period is 24 hours. Set it to 3 seconds, wait longer and delete an own lead. Set 24 hours again and repeat. | 403 and unchanged, then 200 | [Default period][Config]; [access check][Checker] |
| ROLE-10.5 | Happy path, negative | In the UI, open a lead that someone else created and an own new one | **Remove** only on the own one, and it deletes the lead | [Access check][Checker]; buttons observed |

**Boundaries:** the period is shown with a short value. The cases do not wait 24 hours.

## ROLE-11: Category and folder scopes

| | |
|---|---|
| Requirement | Knowledge Base categories, document folders, target list categories and email template categories have their own access levels |
| Design technique | Decision table: action, level and ownership, for each of the four scopes |
| Type | Automated, API |
| Status | Runs in CI |

These scopes have the levels all, team and no, and no stream. A category is **team** when it belongs to a team of the User, and **other** when it does not. The administrator creates them. Source: the scope definitions of [Knowledge Base categories](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/scopes/KnowledgeBaseCategory.json), [document folders](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/scopes/DocumentFolder.json), [target list categories](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/scopes/TargetListCategory.json) and [email template categories](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/scopes/EmailTemplateCategory.json).

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-11.1 | Happy path, negative | For each level of **Read**: read a team and an other category | As in the decision table. Nothing changes. | [Levels][] |
| ROLE-11.2 | Happy path, negative | For each level of **Edit**: change the description of both | As in the table. A refused change changes nothing. | [Levels][] |
| ROLE-11.3 | Happy path, negative | For each level of **Delete**: delete both | As in the table. A refused deletion changes nothing. | [Levels][] |
| ROLE-11.4 | Happy path, negative | With create **yes** and with create **no**: create a category | 200 and it exists, or 403 and there is none | [Actions](https://docs.espocrm.com/administration/roles-management/#actions) |
| ROLE-11.5 | Roles | A User who reads and edits all articles and documents, and has no access to categories and folders, reads an article and a document, then reads and edits a category and a folder. Then a User with access reads and edits them. | 200 for the article and the document. 403 for the category and the folder, which are unchanged. 200 for the other User. | [Permission table][Table] |

**Boundaries:** the levels `no` and `all`, and `team` between them.

**Negative input:** the refused cells. The fields of a category are not part of this row.
