# Test cases: accounts

The fields of an account, what EspoCRM accepts in them, and how it finds duplicates.

**Rules for all cases:**

- **Data:** every test creates its own records and its own Users. Roles come from [`extra-roles.ts`](../../src/extra-roles.ts).
- **Who acts:** requests and pages under test belong to a regular User. The API User prepares records and reads the result. The administrator reads metadata, changes settings and keeps the address countries.
- **Controls:** every refusal has a control that shows that the same request works otherwise, and a check that nothing changed or was saved.

[Entity]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Account.json
[CRUD]: https://docs.espocrm.com/development/api/crud/
[Roles]: https://docs.espocrm.com/administration/roles-management/

## ACC-01: Create, edit and delete an account

| | |
|---|---|
| Requirement | A User creates, changes and removes accounts as their role allows. The name is the only required field. |
| Design technique | State transition: created, changed, removed; equivalence classes of the name; decision table: action against owner |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ACC-01.1 | Happy path | Create an account with only a name, rename it and delete it through the API | 200 each time, then 404 | [CRUD operations][CRUD]; 404 observed |
| ACC-01.2 | Negative, boundary | Create without a name, with an empty one, only spaces, `null`, `<b>` or `=`. Then create with a name between spaces, and rename to each refused value. | 400 with the field `name` and the rule `required` or `pattern`. Nothing is saved or changed. The spaces around a name are cut off. | [Account fields][Entity]; [pattern](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/regExpPatterns.json); [spaces cut](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/varchar.json) |
| ACC-01.3 | Roles | A User who reads all accounts, and edits and deletes only their own, updates and deletes one of nobody, then one of their own | 403 twice and nothing changes, then 200 twice | [Roles][] |
| ACC-01.4 | Happy path, negative | In the UI, save an empty form, then enter only a name. Change the name and remove the account. | "Name is required" and nothing is sent. Then the account is saved, shows the new name and is gone after **Remove**. | [Account fields][Entity]; messages observed |
| ACC-01.5 | Roles | The User of ACC-01.3 opens the page of an account of nobody, then of their own | No **Edit** or **Remove** for the first, both for the second | [Roles][] |

**Boundaries:** the smallest account has only a name (ACC-01.1). The length of the name is ACC-02.

**Roles:** ACC-01.3 and ACC-01.5. A missing right to create, read, edit or delete accounts at all is [API-01.5](api-records.md#api-01-create-read-update-and-delete).

## ACC-02: Name length

| | |
|---|---|
| Requirement | A name has at most 249 characters |
| Design technique | Boundary values |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ACC-02.1 | Boundary | Create a name of 249 characters of two bytes each, then one of 250, and rename to 250 | 249 characters are saved as sent. 250 answer 400 with `maxLength`, and nothing is saved or changed. | [Account fields][Entity] |

**Boundaries:** 249 and 250.

**Roles:** do not apply. The limit is the same for every User.

## ACC-03: Type, industry and SIC code

| | |
|---|---|
| Requirement | Type and industry accept their options or nothing. A SIC code has at most 40 characters. |
| Design technique | Equivalence classes: an option, unknown, wrong letter case, not a text, empty; boundary values |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ACC-03.1 | Happy path, negative | For type and industry: create with an option. Create and update with an unknown value, the option in lower case and a number. Then empty the field. | 400 with the rule `valid`, nothing saved or changed. The option and the empty value are saved. | [Account fields][Entity] |
| ACC-03.2 | Boundary | Create with a SIC code of 40 characters, then create and update with 41 | 40 are saved. 41 answer 400 with `maxLength`, nothing saved or changed. | [Account fields][Entity] |
| ACC-03.3 | Happy path | Open both lists in the form, choose one option in each and save | The lists offer the empty value and exactly the options of the metadata, the industries sorted by label. The saved account shows both. | [Account fields][Entity] |

The default layouts of 10.1.8 [do not show the SIC code](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/layouts/Account/detail.json), so it is tested through the API only.

**Boundaries:** ACC-03.2. The lists have no range.

**Roles:** do not apply. Restricted fields are [API-02](api-records.md#api-02-read-only-and-unknown-fields).

## ACC-04: Website, email and phone

| | |
|---|---|
| Requirement | Invalid websites, email addresses and phone numbers are refused with 400, and the form says which |
| Design technique | Equivalence classes: valid and invalid forms; boundary values of length and count |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ACC-04.1 | Happy path, negative, boundary | Websites: a domain, an address with `https` between spaces and one of 255 characters. No dot, a space, only `http://` and 256 characters. | The valid ones are saved without the outer spaces. The others answer 400 with `valid` or `maxLength`, on create and update. | [Website check](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/UrlType.php); [limit of 255](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/VarcharType.php) |
| ACC-04.2 | Happy path, negative, boundary | Email addresses: one with `+` between spaces and one of 254 characters. No `@`, no domain, no name, a space, a domain without a dot and 255 characters. | As ACC-04.1, with the rule `emailAddress` | [Email check](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/EmailType.php); the limit of 254 is observed |
| ACC-04.3 | Happy path, negative | Phone numbers: international, with and without spaces. Without `+`, in national form, with a letter and too short. | The valid ones are saved without spaces and hyphens. The others answer 400 with `valid`. | [Phone check](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldValidators/PhoneType.php); [international format](https://docs.espocrm.com/administration/phone-numbers/); [clean-up](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/FieldSanitizers/Phone.php) |
| ACC-04.4 | Negative, boundary | Lists of addresses and numbers: 10 entries, then 11, a wrong second entry and an unknown phone type | 10 are accepted. The others answer 400 with `maxCount`, `emailAddress` or `valid`, and nothing is saved. | [Default limits](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php); [Account fields][Entity] |
| ACC-04.5 | Negative | Enter an invalid value in all three fields of the form and save, then correct them | A message for each field and nothing is sent. Then one request saves the account. | Messages observed on 10.1.8 |
| ACC-04.6 | Boundary | Turn the international format off. Create with a number of 36 characters, then of 37. | 200, then 400 with `maxLength` | [Phone number length](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/entityDefs/PhoneNumber.json) |

**Boundaries:** ACC-04.1, 04.2, 04.4 and 04.6. With the international format on, no valid number comes near 36 characters. An email address of 255 characters is already invalid, so the field limit of 255 is never reached.

**Roles:** do not apply. The checks are the same for every User.

## ACC-05: Billing and shipping address

| | |
|---|---|
| Requirement | The form copies the billing address to the shipping address. It suggests cities, states and countries that an administrator configured. |
| Design technique | State transition of the copy button; equivalence classes: configured value, other value, nothing configured, refused characters; boundary values of length |
| Type | Automated, UI; API for roles and lengths |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ACC-05.1 | Happy path | Fill in the billing address, select **Copy Billing**, then change the billing city and save | The button shows only while billing has a value and shipping has none. All five parts are copied. The shipping city does not follow the later change. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/client/modules/crm/src/views/account/fields/shipping-address.js) |
| ACC-05.2 | Happy path, negative | Set two cities in **Settings**, type the start of one into both addresses, choose it. Then enter another city and save. The same for states. | Only the matching value is suggested. A value that is not in the list is saved too. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/fields/address.ts) |
| ACC-05.3 | Happy path | Add two address countries, type the start of one into both addresses and choose it | Only the matching country is suggested | [Countries](https://docs.espocrm.com/administration/addresses/#countries) |
| ACC-05.4 | Roles | A regular User adds an address country | 403 and nothing saved. The administrator can. | [Countries](https://docs.espocrm.com/administration/addresses/#countries); status observed |
| ACC-05.5 | Negative | With no city list, state list or address country, type into the three inputs. Then configure one value for each and type the same again. | No suggestion at first, then the value | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/fields/address.ts); [countries](https://docs.espocrm.com/administration/addresses/#countries) |
| ACC-05.6 | Boundary | For billing and shipping: create with a street of 255 characters, a city, state and country of 100 and a postal code of 40. Then create and update with each part one longer. | The longest values are saved as sent. One more answers 400 with the field and `maxLength`, and nothing is saved or changed. | [Address parts](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/address.json) |
| ACC-05.7 | Negative | For billing and shipping: create and update with `<`, `>` or `=` in the city, state, country or postal code | 400 with the field and `pattern`, and nothing is saved or changed. The same values without the character are saved. | [Address parts](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/address.json); [pattern](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/regExpPatterns.json) |

ACC-05.2 to ACC-05.5 are in `tests/settings`, because settings and address countries apply to every User. The city and state lists are restored by the settings check. Address countries are records, so the tests remove their own, also those of a run that was killed, and check that.

**Boundaries:** ACC-05.6.

**Roles:** ACC-05.4. Only the administrator changes settings: [ENV-04.3](environment.md#env-04-serial-project-for-settings-tests).

## ACC-06: Duplicate detection

| | |
|---|---|
| Requirement | A new account with the name or an email address of an existing one gives a warning in the UI and 409 in the API |
| Design technique | Equivalence classes: same name, same email, other values; decision table: access to the existing record |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| ACC-06.1 | Negative | Create a second account with the same name, in upper case and between spaces. Then with another name. | 409 `duplicate` with the existing record, and nothing saved. 200 for the other name. | [Duplicate check fields](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/scopes/Account.json); [source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/DuplicateWhereBuilders/General.php); letter case and spaces observed |
| ACC-06.2 | Negative | Another name with the same email address, in upper case, and as the second address of a list. Then with another address. | As ACC-06.1 | As ACC-06.1; letter case observed |
| ACC-06.3 | Boundary | Two accounts with the same phone number and website | 200 both times, and both accounts hold the two values. Only name and email are compared. | As ACC-06.1 |
| ACC-06.4 | Boundary | Give an existing account the name and email address of another | 200. Updates are not checked for accounts. | [Duplicate check](https://docs.espocrm.com/development/duplicate-check/#checking-for-duplicates-when-update) |
| ACC-06.5 | Roles | A User who reads only their own accounts creates one with the email address of an account of nobody | 200. A User who reads all gets 409. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Duplicate/Finder.php) |
| ACC-06.6 | Negative | In the UI, save an account with a used name, then one with a used email address. Select **Cancel**, save again and select **Create**. | The warning links the existing account. **Cancel** saves nothing and keeps the form. **Create** saves the account. | Observed on 10.1.8 |

The header that skips the check, and what the answer shows to a User with a restricted role, are [API-05.1 and API-05.2](api-records.md#api-05-duplicate-check-and-version-headers).

**Boundaries:** ACC-06.3 and ACC-06.4 show where the check ends.

**Roles:** ACC-06.5 and [API-05.2](api-records.md#api-05-duplicate-check-and-version-headers).
