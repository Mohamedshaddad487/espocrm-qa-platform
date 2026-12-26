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

EspoCRM also accepts an email address, a phone number or an account name in place of a name ([lead definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Lead.json)). That is why step 2 uses a job title. [LEAD-05](#lead-05-one-identifying-field-is-enough) covers these three.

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

**Rules for the cases LEAD-05 to LEAD-12:**

- **Data:** every test creates its own leads.
- **Who acts:** API requests belong to a new regular User whose role allows to create, read and edit all leads ([`leadAndAccountEditor`](../../src/extra-roles.ts)). UI steps belong to Salesperson A. The acting User or the API User reads the results.
- **Controls:** every refusal has a control that shows that a valid value is saved, and a check that nothing was saved or changed.
- **Roles:** the rules of these fields are the same for every User, so role cases do not apply. Access to leads is P3 to P6.

[Lead]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Lead.json
[Address]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/address.json
[Phone]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/PhoneType.php
[Email]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/EmailType.php

## LEAD-05: One identifying field is enough

| | |
|---|---|
| Requirement | A new lead with only a first name, a last name, an email address, a phone number or an account name is saved. The request of LEAD-05.2, which sends none of these, is refused. |
| Design technique | Equivalence classes: each identifying field alone, and none of them |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-05.1 | Happy path | Through the API, create a lead with only one of the five fields, once for each | 200, and the value is also the name of the lead | [Lead definition][Lead]; observed |
| LEAD-05.2 | Negative | Create with a salutation, job title, website, city, source, amount and description. Then add an account name. | 400 with the field `name` and the rule `required`, and nothing is saved. Then 200. | [Lead definition][Lead]; observed |
| LEAD-05.3 | Happy path | In the UI, save a form with only an account name | The lead is saved and named after the account | Observed on 10.1.8 |

**Boundaries:** one identifying field (LEAD-05.1) and none (LEAD-05.2, and [L4](#l4-empty-lead-is-refused) for the empty form).

## LEAD-06: Email validation

| | |
|---|---|
| Requirement | The invalid email addresses of LEAD-06.2 and LEAD-06.3 are refused |
| Design technique | Equivalence classes: valid and invalid forms; boundary values of the length |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-06.1 | Happy path, boundary | Create with an address with `+` and a subdomain between spaces, and with one of 254 characters | Both are saved, the first without the spaces | [Email validator][Email]; observed |
| LEAD-06.2 | Negative, boundary | Create and update with: no `@`, no domain, no local part, a space, two `@`, two dots, `localhost`, two addresses with a comma, 255 characters, and an invalid second address of a list | 400 with the field `emailAddress` and the rule `emailAddress`. Nothing is saved or changed. | [Email validator][Email]; observed |
| LEAD-06.3 | Negative | In the UI, save with `plain`, then with a valid address | "Email should be a valid email" and nothing is sent, then the lead is saved | Observed on 10.1.8 |

**Boundaries:** 254 and 255 characters.

## LEAD-07: Phone validation

| | |
|---|---|
| Requirement | A phone number is given in the international format. The numbers listed in LEAD-07.2 and LEAD-07.3 are refused. |
| Design technique | Equivalence classes: ways to write a number, and invalid values; boundary values of the digits of a number of the United States |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-07.1 | Happy path | Create with a number written with spaces, with dashes, with brackets and a dot, and with a German number | Saved as `+` and digits only | [Phone validator][Phone]; observed |
| LEAD-07.2 | Negative, boundary | Create and update with: no `+`, brackets without a country code, `00` in place of `+`, 9 and 11 digits after `+1`, `+1` alone, `abc`, and a number with `x` as its last character | 400 with the field `phoneNumber` and the rule `valid`. Nothing is saved or changed. | [Phone validator][Phone]; observed |
| LEAD-07.3 | Negative | In the UI, save with `201555`, then with 10 digits | "Phone is invalid" and nothing is sent. Then the lead is saved, and the number has the code `+1` of the country that the form offers first. | Observed on 10.1.8 |

**Boundaries:** 9, 10 and 11 digits after `+1`. The number of digits that is valid depends on the country.

## LEAD-08: Length limits of other fields

| | |
|---|---|
| Requirement | Job title, city, state and country have at most 100 characters, account name, website and street 255, and the postal code 40 |
| Design technique | Boundary values |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-08.1 | Boundary | Create a lead with every field at its limit. The values have characters of two bytes each, the website excepted. | Saved in full | [Lead definition][Lead], [address fields][Address]; 255 observed where the definition names no limit |
| LEAD-08.2 | Boundary, negative | For each field, create and update with one character more | 400 with the field and the rule `maxLength`. Nothing is saved or changed. | As above |

The names of a lead are [L5](#l5-name-length-limits). **Negative input** other than the length is in LEAD-09 to LEAD-12.

## LEAD-09: Dropdown fields

| | |
|---|---|
| Requirement | Status, source, industry and salutation accept only listed options. Source, industry and salutation can also be empty. |
| Design technique | Equivalence classes: an option, unknown, wrong letter case, not a text, empty |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-09.1 | Happy path, negative | For each list, set each option through the API. The industries are those of accounts, and the test sets Advertising, Education, Wholesale and the empty value. Then create and update with an unknown value, an option in the wrong letter case and a number, and for the status also with an empty value and `null`. | Each option is saved. The others are answered with 400 and the rule `valid`, and nothing is saved or changed. | [Lead definition][Lead]; observed |
| LEAD-09.2 | Happy path | Open the four lists in the form, choose one option in each and save | The lists offer the options of LEAD-09.1, and every industry of the metadata sorted by label. The saved lead shows the chosen values. | [Lead definition][Lead]; observed |

**Boundaries:** do not apply, the lists have no range.

## LEAD-10: Several emails and phone numbers

| | |
|---|---|
| Requirement | A lead keeps several email addresses and phone numbers. One of each is primary, and each can be marked as opted out or invalid. |
| Design technique | State transition of the entries: added, marked, made primary, removed; boundary values of the count |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-10.1 | Happy path | Create with three addresses and three numbers, one opted out and one invalid. Then make the second the primary one and remove the third. | Every entry keeps its marks. The primary entry is the email address and phone number of the lead. | [Lead definition][Lead]; observed |
| LEAD-10.2 | Boundary | Create with two entries of each kind, with none and with both marked as primary | Exactly one of each is primary | Observed on 10.1.8 |
| LEAD-10.3 | Boundary, negative | Create with 10 addresses and 10 numbers. Then create and update with 11 of either, an invalid second address or number, and a number of the type `Pager`. | 10 are saved. The rest is answered with 400, and nothing is saved or changed. | [Email validator][Email], [phone validator][Phone] |
| LEAD-10.4 | Happy path | In the UI, add a second address and number, mark them, save, then remove the primary ones | The page shows the marks, and the remaining entries become primary | Observed on 10.1.8 |

**Boundaries:** 2 entries (LEAD-10.2), 10 and 11 (LEAD-10.3).

## LEAD-11: Opportunity amount and currency

| | |
|---|---|
| Requirement | An amount of zero or with decimals is saved. A negative amount, the texts of LEAD-11.2 and a currency that is not in the list are refused. |
| Design technique | Boundary values around zero; equivalence classes: numbers, text, currencies |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-11.1 | Happy path, boundary | Create with 0, 0.01, 1234.56 in USD and the text `10.5` | Saved as numbers, in USD | [Lead definition][Lead]; observed |
| LEAD-11.2 | Negative, boundary | Create and update with -0.01, -1, `abc`, `12abc`, `1,5` and an amount in EUR | 400 with the rule `min`, `valid` or `validCurrency`. Nothing is saved or changed. | [Lead definition][Lead]; observed |
| LEAD-11.3 | Negative | In the UI, save with -1, then with 1234.5 | "Opportunity Amount shouldn't be less than 0" and nothing is sent. Then the lead shows "$1,234.50". | Observed on 10.1.8 |

**Boundaries:** -0.01, 0 and 0.01. The currency list of a new instance holds only USD, and the cases use that list.

## LEAD-12: Do Not Call, website, address and description

| | |
|---|---|
| Requirement | The values of LEAD-12.1 for Do Not Call, website, address and description are saved as sent through the API. The websites of LEAD-12.2 are refused, and so are `<`, `>` and `=` in the city, state, country and postal code. |
| Design technique | Equivalence classes: valid values, invalid websites and characters |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LEAD-12.1 | Happy path | Create with Do Not Call, a website with `https://`, a street of two lines, city, state, postal code, country and a description with line breaks and `< > & "`. Then turn Do Not Call off. | Saved as sent | [Lead definition][Lead]; observed |
| LEAD-12.2 | Negative | Create and update with `<`, `>` or `=` in the city, state, country or postal code, then update and create with the websites `notaurl`, `exa mple.com` and `http://` | 400 with the rule `pattern` or `valid`. Nothing is saved or changed. | [Address fields][Address], [Lead definition][Lead]; observed |
| LEAD-12.3 | Happy path | In the UI, enter a website with `https://`, an address and a description of two lines | The page shows them. The form removes `https://`, because the [lead definition][Lead] sets `strip` for the website. The form and the page have no field for Do Not Call. | Observed on 10.1.8 |

The default layouts of 10.1.8 [do not show Do Not Call](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/layouts/Lead/detail.json), so it is tested through the API only.

**Boundaries:** the lengths are LEAD-08.
