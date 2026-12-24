# Test cases: leads

## L1: Create a lead through the API

| | |
|---|---|
| Requirement | R4: An API client can create a lead, and a new lead has the status New |
| Design technique | Use case: main path with the smallest valid input |
| Type | Automated, API, `@smoke` |
| Status | Runs in CI |

**Precondition:** the shared API User exists and may create leads.

| Step | Expected result |
|---|---|
| 1. Send `POST Lead` with only a unique last name | 200 with the ID of the new lead |
| 2. Send `GET Lead/{id}` | 200, the last name is the one sent and the status is New |

## L2: Create a lead in the UI

| | |
|---|---|
| Requirement | R5: A Salesperson can create a lead in the UI, and the saved lead shows the entered values |
| Design technique | Use case: main path with text, email, phone, address, choice and amount fields |
| Type | Automated, UI, `@smoke`, `@critical` |
| Status | Runs in CI |

**Precondition:** Salesperson A is logged in.

**Data:** a unique last name, account name and email address. First name Ada, phone +12015550123, title, website, address, source Web Site, opportunity amount 12500, industry Education and a description.

| Step | Expected result | Source |
|---|---|---|
| 1. Open the lead list and select **Create Lead** | The lead form opens | Observed on 10.1.8 |
| 2. Enter the data and save | The page of the new lead opens | Observed on 10.1.8 |
| 3. Reload the page, so that EspoCRM sends the saved lead again | Every entered value is shown. The phone number appears as "+1 201-555-0123" with the type Mobile, and the amount as "$12,500.00". | The entered data; formats observed on 10.1.8 |

## L4: Empty lead is refused

| | |
|---|---|
| Requirement | R6: An empty lead, or one with only a job title, is refused, and the form says that the name is required |
| Design technique | Equivalence classes. Invalid: no data, only a job title. Valid: each of these with a last name. |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Layer | Step | Expected result | Source |
|---|---|---|---|
| API | 1. Send `POST Lead` without any data | 400, and the answer names the field `name` and the rule `required` | Observed on 10.1.8 |
| API | 2. Send `POST Lead` with a job title only | As in step 1 | Observed on 10.1.8 |
| API | 3. Send each request again with a last name added | 200, so only the name was missing | Observed on 10.1.8 |
| UI | 4. As Salesperson A, open a new lead form and save it without entering anything | "Name is required" is shown | Observed on 10.1.8 |
| UI | 5. Enter a last name in the same form and save | The lead is saved. The browser sent no other request that could save anything, so step 4 saved nothing. | Observed on 10.1.8 |

EspoCRM also accepts an email address, a phone number or an account name in place of a name ([lead definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Lead.json)). That is why step 2 uses a job title. No test covers these three.

## L5: Name length limits

| | |
|---|---|
| Requirement | R7: Through the API, the first name and the last name of a lead can each have up to 100 characters. They are saved in full, and longer ones are refused. |
| Design technique | Boundary values: 100 and 101 characters, for each of the two names |
| Type | Automated, API |
| Status | Runs in CI |

**Source of the limit:** `maxLength` of `firstName` and `lastName` in the [lead definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Lead.json). The status codes were observed on 10.1.8.

| Step | Expected result |
|---|---|
| 1. Create a lead with a first name of 100 characters and read it back | 200, and the first name is complete |
| 2. Create a lead with a first name of 101 characters | 400, and the answer names the field `firstName` and the rule `maxLength` |
| 3. Repeat steps 1 and 2 with the last name | As above, with the field `lastName` |
| 4. Create a lead with 100 characters in both names and read it back | 200, and both names and the full name of 201 characters are complete. The limit applies to each name, not to the full name. |
