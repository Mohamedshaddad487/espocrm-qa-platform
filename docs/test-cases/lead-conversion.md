# Test cases: lead conversion

Shared Users and roles are described in the [test plan](../test-plan.md#environment).

## C1: Convert a lead to an account, a contact and an opportunity

| | |
|---|---|
| Requirement | R16: A Salesperson can convert a lead to an account, a contact and an opportunity in one step. The lead gets the status Converted and points to the three records, and these are linked to each other. |
| Design technique | Use case: main path with all three record types |
| Type | Automated, hybrid, `@smoke`, `@critical` |
| Status | Runs in CI |

**Precondition:** a lead created through the API in team A, assigned to Salesperson A, with a first name and a unique last name and account name. Salesperson A is logged in.

**Data for the opportunity:** a unique name, amount 12500 and close date 2030-01-31. The form does not fill in the name and the close date, and this lead has no amount.

| Step | Expected result | Source |
|---|---|---|
| 1. Open the lead and select **Convert** | The conversion form opens | [Converting](https://docs.espocrm.com/user-guide/sales-management/#converting) in the EspoCRM docs |
| 2. Select **Account**, **Contact** and **Opportunity** | The fields of each record appear | Observed on 10.1.8 |
| 3. Enter the data for the opportunity and select **Convert** | The page of the lead opens and shows the status Converted | [Converting](https://docs.espocrm.com/user-guide/sales-management/#converting) for the status; the page observed on 10.1.8 |
| 4. Send `GET Lead/{id}` | The status is Converted, and the lead has the IDs of a created account, contact and opportunity | [Converting](https://docs.espocrm.com/user-guide/sales-management/#converting) |
| 5. Read the three records by these IDs | The account has the account name of the lead, the contact has the name of the lead, and the opportunity has the entered name, amount and close date | The entered data; the names observed on 10.1.8 |
| 6. Compare the links in the same answers | The contact belongs to the account. The opportunity belongs to the account, and the contact is its only contact. | Observed on 10.1.8; the links are defined for [contacts](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Contact.json) and [opportunities](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json) in the source at 10.1.8 |

## C3: Conversion with a missing create permission

| | |
|---|---|
| Requirement | R17: Through the API, a User who may not create one of the requested records cannot convert a lead, and the lead does not change |
| Design technique | Decision table |
| Type | Automated, API, `@critical` |
| Status | Runs in CI |

**Decision table.** Every request asks for an account, a contact and an opportunity.

| Rule | Create account | Create contact | Create opportunity | Expected result |
|---|---|---|---|---|
| 1 | no | any | any | 403, and the lead does not change |
| 2 | yes | no | any | 403, and the lead does not change |
| 3 | yes | yes | no | 403, and the lead does not change |

The tests use "yes" for "any", so that only one permission is missing in each rule.

**Precondition:** each rule has its own new role and its own new regular User with that role. The role allows reading and editing all leads, and everything else that a conversion needs except the one permission.

| Step, for each rule | Expected result | Source |
|---|---|---|
| 1. As the User, change the description of a new lead. This is a control: the User can reach and edit the lead. | 200 | [Actions and levels](https://docs.espocrm.com/administration/roles-management/#actions) in the EspoCRM docs |
| 2. As the User, read the lead | The status is New | Observed on 10.1.8 |
| 3. As the User, send `POST Lead/action/convert` for this lead with all three records | 403 | The **Create** [action](https://docs.espocrm.com/administration/roles-management/#actions) in the EspoCRM docs; status 403 observed on 10.1.8 |
| 4. As the User, read the lead again | The complete answer is the same as in step 2 | Observed on 10.1.8 |
| 5. Control: give the role the missing permission, and repeat steps 1, 3 and 4 with another new lead | 200 in step 3, and then the status is Converted | As above |

## M4: Convert a lead twice

| | |
|---|---|
| Requirement | R18: The page of a converted lead does not offer to convert it again. A second attempt from a form that was already open warns about the account and the contact that exist. |
| Design technique | State transitions: New to Converted, then a second attempt from Converted |
| Type | Manual |
| Status | **Not executed** |

**Precondition:** a clean EspoCRM 10.1.8 instance, and a User who can create leads, accounts, contacts and opportunities. The administrator is fine.

**Data:** a lead with a first name, a last name and an account name that no other record has. For the opportunity: a name, an amount and a close date.

| Step | Expected result | Source |
|---|---|---|
| 1. Open the lead in two browser tabs and select **Convert** in both | Both tabs show the conversion form | [Converting](https://docs.espocrm.com/user-guide/sales-management/#converting) in the EspoCRM docs |
| 2. In the first tab, select **Account**, **Contact** and **Opportunity**, enter the opportunity data and select **Convert** | The page of the lead shows the status Converted, and the **Converted To** panel shows the three records | [Converting](https://docs.espocrm.com/user-guide/sales-management/#converting) |
| 3. Look at the buttons at the top of this page | **Convert** is not there | Observed on 10.1.8 |
| 4. In the second tab, fill in the form in the same way and select **Convert** | A warning says that the record might already exist. It lists the account and the contact of step 2. | Observed on 10.1.8 |
| 5. Select **Cancel** in the warning, then open the lead again | The status is still Converted, and **Converted To** still shows the three records of step 2 | [Source of the warning at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/modals/duplicate.js): **Cancel** only closes it |

**Notes for the tester:** write down the exact text of the warning in step 4. If anything else happens, describe it in the [bug report format](../bug-report-format.md).
