# Test cases: special permissions

What the special permissions of a role give: assigning records and teams, seeing other Users, posting to them, mentioning them and seeing their calendars.

**Rules for all cases:**

- **Who acts:** every request and page under test belongs to a regular User with one role. The administrator and the API User only prepare records and read the result.
- **Controls:** a refused request is sent in the same test, or at another level of the same case, by a User whose level allows it. A refused change leaves the record as it was, and a refused record or post does not exist.
- **Status codes:** 403 for a refusal, observed on 10.1.8.

[Assignment]: https://docs.espocrm.com/administration/roles-management/#assignment-permission
[User]: https://docs.espocrm.com/administration/roles-management/#user-permission
[Message]: https://docs.espocrm.com/administration/roles-management/#message-permission
[Mention]: https://docs.espocrm.com/administration/roles-management/#mention-permission
[Calendar]: https://docs.espocrm.com/administration/roles-management/#user-calendar-permission
[Tooltips]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/i18n/en_US/Role.json
[Defaults]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/acl.json
[Helper]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Acl/AssignmentChecker/Helper.php

## Levels and targets

Each permission offers **all**, **team**, **no** and **not set**. A permission that no role of the User sets is **no** ([Defaults][]), so **not set** has the same expected result as **no**.

The User under test belongs to one team. A permission is used on these targets:

| Target | Who | all | team | no and not set |
|---|---|---|---|---|
| self | The User | allowed | allowed | allowed |
| mate | Another User of the team | allowed | allowed | refused |
| both | A User of the team and of another team | allowed | allowed | refused |
| other | A User of another team only | allowed | refused | refused |

Sources: [Tooltips][] for the levels; **self** observed on 10.1.8.

The roles come from [`special-permissions.ts`](../../src/special-permissions.ts). Each may read and edit all accounts, and may read all Users, teams and meetings. Each sets all five permissions:

| Role | Assignment | Message | User | Mention | User calendar |
|---|---|---|---|---|---|
| specialA | all | all | team | no | not set |
| specialB | all | team | no | not set | all |
| specialC | all | no | not set | all | team |
| specialD | all | not set | all | team | no |
| assignsTeam | team | all | all | all | all |
| assignsNoOne | no | all | all | all | all |
| assignsNotSet | not set | all | all | all | all |

## ROLE-12: Assignment permission (P7)

| | |
|---|---|
| Requirement | The assignment permission limits whom a User can assign an account to |
| Design technique | Decision table: level and target |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-12.1 | Happy path, negative | At each level: create an account assigned to each target | **all** and **team**: as in the table. A refused account does not exist. **no** and **not set**: the account is created, and its assigned User is the creator, whomever the request named. | [Assignment][]; the creator observed |
| ROLE-12.2 | Happy path, negative | At each level: reassign an own account of the team to each target. For **self**, take over an account of the mate. | As in the table. A refused account does not change. | [Assignment][], [Helper][] |
| ROLE-12.3 | Boundary | At each level: create an account without an assigned User, then remove the assigned User of an account that has a team | **all**: both accepted. **team**: creating refused, removing accepted. **no** and **not set**: the new account is assigned to the creator, removing is refused. | [Helper][]; observed |
| ROLE-12.4 | Roles | A Salesperson and a Sales Manager of team A reassign an account of the Salesperson. The Sales Manager tries a User of team B, then themselves. | The Salesperson and the move to team B are refused. The Sales Manager's move within the team is saved. | [Assignment][] |
| ROLE-12.5 | Happy path, negative | In the UI, at **all**, **team** and **no**: open the edit form of an own account and search **Assigned User** for a text that a mate and another User both match | **all** offers both, **team** the mate only. At **no** the field has no input. | [Assignment][]; observed |

**Boundaries:** the target in both teams, and no assigned User.

**Negative input:** the refused targets.

**Roles:** every case. Portal Users have no assignment permission and are not part of this row.

## ROLE-13: Setting teams on a record

| | |
|---|---|
| Requirement | Without the assignment permission **all**, a create or update request cannot add a team that the User does not belong to |
| Design technique | Decision table: level and teams added |
| Type | Automated, API |
| Status | Runs in CI |

The teams are set on an account in a create request or an update request.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-13.1 | Happy path, negative | At each level: add the own team, another team, and both, to an account without teams | **all**: accepted. Other levels: the own team is accepted, the other two are refused and nothing changes. | [Assignment][], [Helper][] |
| ROLE-13.2 | Happy path, negative | At each level: create an account with each of these three sets of teams | The same. A refused account does not exist. | [Assignment][], [Helper][] |
| ROLE-13.3 | Boundary | At each level: add the own team to an account that already has another team, and send both | Accepted: the team that is already on the record does not count against the User | [Helper][] |

**Boundaries:** one foreign team among own ones, and a foreign team that is already there.

**Negative input:** the refused teams.

**Roles:** every case.

## ROLE-14: User permission

| | |
|---|---|
| Requirement | The user permission controls whose stream a User can see, and whether they can see who can access a record |
| Design technique | Decision table: level and target |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-14.1 | Happy path, negative | At each level: request the stream and the own posts of each target, who got one post and wrote another | As in the table. An allowed stream holds the post sent to the target, the allowed own posts the one they wrote. A refused answer holds neither. | [User][], [Tooltips][] |
| ROLE-14.2 | Happy path, negative | At each level: request who can access an account, filtered to the four targets | **all**: the four. **team**: self, mate and both. **no** and **not set**: 403. The access of the mate is: read and stream, no edit and no delete. | [User][]; the list at **team** observed |
| ROLE-14.3 | Roles | In the UI, at **all**, **team** and **no**: open the page of a mate and of another User, then the menu of an account | The **Stream** panel is there as in the table. **View User Access** is in the menu at **all** and **team**, not at **no**. | [User][]; observed |

**Boundaries:** the target in both teams.

**Negative input:** the refused requests. There is no input to validate.

**Roles:** every case.

## ROLE-15: Message permission

| | |
|---|---|
| Requirement | The message permission controls which Users and teams a User can send a post to. A post to a team also needs the assignment permission for that team. |
| Design technique | Decision table: level and target |
| Type | Automated, API and UI |
| Status | Runs in CI |

The roles of ROLE-15.1 and ROLE-15.2 have the assignment permission **all**.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-15.1 | Happy path, negative, boundary | At each level: send a post to each target, then one post to a mate and another User together | As in the table. The post to two is allowed only at **all**. A refused post does not exist. | [Message][], [Tooltips][] |
| ROLE-15.2 | Happy path, negative, boundary | At each level: send a post to the own team, another team, both, and to all internal Users | **all**: allowed. **team**: the own team only. **no** and **not set**: refused. A refused post does not exist. | [Message][], [Tooltips][] |
| ROLE-15.3 | Roles | With message **all** and assignment **team**, **no** or **not set**: send a post to the own team, another team, and both | The own team is allowed, the other two are refused | [Assignment][] |
| ROLE-15.4 | Negative input | Send a post to Users without naming one, and to teams without naming one | 400 and no post. The same post with a target is accepted. | Observed on 10.1.8 |
| ROLE-15.5 | Roles | In the UI, at **all**, **team** and **no**: open the targets of a new post | **all**: Self, Users, Teams, All Internal Users. **team**: Self, Users, Teams. **no**: Self. | [Message][]; observed |

**Boundaries:** one refused target among allowed ones, and the target in both teams.

**Roles:** every case. Posts to portal Users need the portal permission, which is row ROLE-24.

## ROLE-16: Mention permission

| | |
|---|---|
| Requirement | The mention permission controls which Users a post mentions and notifies |
| Design technique | Decision table: level and target |
| Type | Automated, API and UI |
| Status | Runs in CI |

The mentioned Users can see the stream of the account.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-16.1 | Happy path, negative, negative input | At each level: post on an account with a mention of each target and of a user name that does not exist | 200, the post is saved. It records the mentions that the table allows, and no other. Each allowed User but the author gets a notification. | [Mention][], [Tooltips][]; 200 and the missing mention observed |
| ROLE-16.2 | Happy path, negative | In the UI, at **all** and **team**: in a new post, type `@` and the start that the user names of a mate and of another User share | The User is suggested as in the table | [Mention][]; observed |

**Boundaries:** the target in both teams.

**Roles:** every case. The level **no** is not part of ROLE-16.2: the form then searches for no Users, and ROLE-16.1 shows the result of such a post.

## ROLE-17: User calendar permission

| | |
|---|---|
| Requirement | The user calendar permission controls whose calendar and activities a User can see |
| Design technique | Decision table: level and target |
| Type | Automated, API and UI |
| Status | Runs in CI |

Each target has a meeting of their own in three days. The User under test may read all meetings, so that only the calendar permission decides.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ROLE-17.1 | Happy path, negative | At each level: for each target, request the calendar, the activities, the list of planned meetings, the history and the upcoming activities | As in the table: 200 or 403. An allowed calendar and activities hold the meeting, no refused answer does. | [Calendar][]; observed |
| ROLE-17.2 | Happy path, negative | At each level: for each target, request the calendar with a list of Users, the timeline and the busy ranges | 200 in every case. The answer holds the meeting, or its time, only where the table allows it. | [Calendar][]; observed |
| ROLE-17.3 | Boundary | At each level: request the calendar of the own team, another team, and both | **all**: allowed. **team**: the own team only. **no** and **not set**: 403. An allowed answer holds the meetings of the Users of the asked teams. | [Calendar][], [Tooltips][] |
| ROLE-17.4 | Roles | In the UI, at **all**, **team** and **no**: open the page of a mate and of another User | The **Calendar** button is there as in the table | [Calendar][]; observed |

**Boundaries:** the target in both teams, and two teams in one request.

**Negative input:** does not apply. The requests name a User or a team, and there is no value to validate for the permission.

**Roles:** every case.
