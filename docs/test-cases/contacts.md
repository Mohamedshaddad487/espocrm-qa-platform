# Test cases: contacts

The fields of a contact, what EspoCRM accepts in them, and how it finds duplicates.

**Rules for all cases:**

- **Data:** every test creates its own records and its own Users. Roles come from [`extra-roles.ts`](../../src/extra-roles.ts).
- **Who acts:** requests and pages under test belong to a regular User. The API User prepares records and reads the result. The administrator reads metadata and changes settings.
- **Controls:** every refusal has a control that shows that the same request works otherwise, and a check that nothing changed or was saved.

[Trim]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/varchar.json
[AddressParts]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/address.json
[Patterns]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/regExpPatterns.json
[Entity]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Contact.json
[Name]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/fields/personName.json
[NameSql]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Utils/Database/Orm/FieldConverters/PersonName.php
[NameView]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/fields/person-name.ts
[EmailSaver]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/FieldProcessing/EmailAddress/Saver.php
[PhoneSaver]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/FieldProcessing/PhoneNumber/Saver.php
[Limits]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php
[Duplicates]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/DuplicateWhereBuilders/General.php
[CRUD]: https://docs.espocrm.com/development/api/crud/
[Roles]: https://docs.espocrm.com/administration/roles-management/

## CON-01: Create, edit and delete a contact

| | |
|---|---|
| Requirement | A User creates, changes and removes contacts as their role allows. The last name is the only required field. |
| Design technique | State transition: created, changed, removed; equivalence classes of the last name; decision table: action against owner |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| CON-01.1 | Happy path | Create a contact with only a last name, rename it and delete it through the API | 200 each time, then 404 | [CRUD operations][CRUD]; 404 observed |
| CON-01.2 | Negative, boundary | With a first name, email address, phone number and account, create without a last name, with an empty one, only spaces, `null`, `<b>` or `=`. Then with a last name between spaces, and rename to each refused value. | 400 with the field `lastName` and the rule `required` or `pattern`. Nothing else counts instead of the last name. Nothing is saved or changed. The outer spaces are cut off. | [Contact fields][Entity]; [name parts][Name]; [pattern][Patterns]; [spaces cut][Trim] |
| CON-01.3 | Roles | A User who reads all contacts, and edits and deletes only their own, updates and deletes one of nobody, then one of their own | 403 twice and nothing changes, then 200 twice | [Roles][] |
| CON-01.4 | Happy path, negative | In the UI, save a form with only a first name, then enter only a last name. Change it and remove the contact. | "Last Name is required" and nothing is sent. Then the contact is saved, shows the new name and is gone after **Remove**. | [Contact fields][Entity]; messages observed |
| CON-01.5 | Roles | The User of CON-01.3 opens the page of a contact of nobody, then of their own | No **Edit** or **Remove** for the first, both for the second | [Roles][] |

**Boundaries:** the smallest contact has only a last name (CON-01.1). The length of the names is CON-02.

**Roles:** CON-01.3 and CON-01.5.

## CON-02: Name parts and salutation

| | |
|---|---|
| Requirement | Each name part has at most 100 characters. The salutation is one of its options or empty. The setting `personNameFormat` sets the order of the parts. |
| Design technique | Boundary values; equivalence classes: an option, unknown, wrong letter case, not a text, empty; all values of the setting |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| CON-02.1 | Boundary | Create with a first, middle and last name of 100 characters of two bytes each. Then create and update with each of them one longer. | 100 are saved as sent. 101 answer 400 with `maxLength`, and nothing is saved or changed. | [Contact fields][Entity]; [name parts][Name] |
| CON-02.2 | Happy path, negative | Set each salutation of the metadata and the empty value. Then create and update with an unknown one, the option in lower case and a number. | The options are saved. The others answer 400 with `valid`, and nothing is saved or changed. | [Contact fields][Entity] |
| CON-02.3 | Happy path | In the default format, create with a salutation, first, middle and last name. Then empty the first name. | `name` is the first and last name, then only the last name. It holds neither salutation nor middle name. | [Name in the database][NameSql] |
| CON-02.4 | Happy path | In the UI, open the salutation list, choose one, enter both names and save | The list has the empty value and the options. The default form has no middle name and takes 100 characters. The page shows the salutation before the name. | [Name field][NameView]; [Contact fields][Entity] |
| CON-02.5 | Happy path | For each of the four formats: save a contact, change the setting, then read it, open its page and its form | `name` in the API, the name on the page and the inputs of the form follow the format. Only the formats with "Middle" have the middle name. The page adds the salutation. | [Name in the database][NameSql]; [name field][NameView] |

CON-02.5 is in `tests/settings`, because the setting applies to every User.

**Boundaries:** CON-02.1. The setting has four values, all in CON-02.5.

**Roles:** do not apply. The checks and the order are the same for every User.

## CON-03: Several emails and phones

| | |
|---|---|
| Requirement | A contact has several email addresses and phone numbers, one of each primary, each with the flags "opted out" and "invalid" |
| Design technique | State transition of the primary entry; equivalence classes: none, one and two entries marked primary; boundary values of the count |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| CON-03.1 | Happy path | Create with three addresses and three numbers, with flags. Make the second primary and remove the third. Remove the new primary one, then all. | Each entry is read back with its type and flags, the primary one first and in `emailAddress` and `phoneNumber`. The entry that is left becomes primary. Then there is none. | [Email saving][EmailSaver]; [phone saving][PhoneSaver] |
| CON-03.2 | Boundary | Create lists with no entry marked primary, and with both marked. Make the other one primary, then send the first list again. | With none the first is primary, with two the last one. Exactly one is primary. | [Email saving][EmailSaver]; [phone saving][PhoneSaver] |
| CON-03.3 | Negative, boundary | Lists of 10 entries, then of 11 and with a wrong second entry, in a new and a saved contact | 10 are accepted. The others answer 400 with `maxCount`, `emailAddress` or `valid`, and nothing is saved or changed. | [Default limits][Limits]; [Contact fields][Entity] |
| CON-03.4 | Happy path | Two contacts share an address and a number. Flag them on the first one. | The second one has none of the four flags before, and reads them as opted out and invalid too: the flags belong to the address and number. | [Email saving][EmailSaver]; [phone saving][PhoneSaver] |
| CON-03.5 | Happy path | In the form, add two addresses and numbers, make the second ones primary and set flags. Save, then remove the primary ones. | The page shows the flags: struck through for opted out, a sign for invalid. The other entries take over. | [Email saving][EmailSaver]; display observed |

**Boundaries:** CON-03.2 and CON-03.3. The format of a single address or number is as for accounts: [ACC-04](accounts.md#acc-04-website-email-and-phone).

**Roles:** CON-03.1 to CON-03.5 act as regular Users who may edit all contacts. Who may edit a contact at all is CON-01.3.

## CON-04: Address, Do Not Call and description

| | |
|---|---|
| Requirement | A contact has an address, a "Do Not Call" switch and a description. A contact created from an account starts with its billing address. |
| Design technique | State transition of the switch; boundary values of length; decision table: where the contact is created |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| CON-04.1 | Happy path | Create with an address and a description of 12,003 characters. Set Do Not Call, empty the description and the city, unset the switch. | The values are read back as sent. An emptied text is `null`. The switch is off by default. | [Contact fields][Entity]; `null` observed |
| CON-04.2 | Boundary | Create with a street of 255 characters, a city, state and country of 100 and a postal code of 40. Then create and update with each part one longer. | The longest values are saved. One more answers 400 with the field and `maxLength`, and nothing is saved or changed. | [Contact fields][Entity]; [address parts][AddressParts] |
| CON-04.3 | Happy path | From the **Contacts** panel of an account, create a contact with only a last name. Then change the city of the account. | The form starts with the address. The contact has all five parts and the account. It does not follow the later change. | [Panel settings](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/clientDefs/Account.json) |
| CON-04.4 | Negative | From the contact list, create a contact and choose the same account | The address stays empty, in the form and in the saved contact | Observed on 10.1.8 |
| CON-04.5 | Happy path | Enter an address and a description in the form and save | The page shows both. It has no Do Not Call field. | [Detail layout](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/layouts/Contact/detail.json) |
| CON-04.6 | Negative | Create and update with `<`, `>` or `=` in the city, state, country or postal code | 400 with the field and `pattern`, and nothing is saved or changed. The same values without the character are saved. | [Address parts][AddressParts]; [pattern][Patterns] |

The default layouts of 10.1.8 do not show Do Not Call, so it is tested through the API only.

**Boundaries:** CON-04.2. The description has [no length limit][Entity].

**Roles:** do not apply to the fields. Who may edit a contact is CON-01.3. CON-04.3 and CON-04.4 act as a User who may read accounts and not change them.

## CON-05: Duplicate detection

| | |
|---|---|
| Requirement | A new contact with the first and last name, or an email address, of an existing one gives a warning in the UI and 409 in the API |
| Design technique | Equivalence classes: same name, part of the name, same email, other values; decision table: access to the existing record |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| CON-05.1 | Negative | Create a second contact with the same names, in upper case, between spaces and with a salutation. Then with another first or last name, and with the two swapped. | 409 `duplicate` with the existing record, and nothing saved. 200 for the others: both names must match. | [Duplicate check fields](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/scopes/Contact.json); [source at 10.1.8][Duplicates]; letter case and spaces observed |
| CON-05.2 | Boundary | With contacts that have the same last name, one with and one without a first name, create one without a first name | 409 with the contact that has no first name either | [Source at 10.1.8][Duplicates]; observed |
| CON-05.3 | Negative | To a contact with two addresses: other names with the first, in upper case and as the second of a list, and with its second address. Then another address with the same phone number. | 409 for the address, nothing saved. 200 for the other one: a phone number is not compared. | [Source at 10.1.8][Duplicates]; letter case observed |
| CON-05.4 | Boundary | Give an existing contact the name and email address of another | 200. Updates are not checked for contacts. | [Duplicate check](https://docs.espocrm.com/development/duplicate-check/#checking-for-duplicates-when-update) |
| CON-05.5 | Roles | A User who reads only their own contacts creates one with the name, then one with the email address, of a contact of nobody | 200. A User who reads all gets 409. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Duplicate/Finder.php) |
| CON-05.6 | Negative | In the UI, save a contact with a used name, then one with a used email address. Select **Cancel**, save again and select **Create**. | The warning links the existing contact. **Cancel** saves nothing and keeps the form. **Create** saves the contact. | Observed on 10.1.8 |

The header that skips the check, and what the answer shows to a User with a restricted role, are [API-05.1 and API-05.2](api-records.md#api-05-duplicate-check-and-version-headers).

**Boundaries:** CON-05.2 to CON-05.4 show where the check ends.

**Roles:** CON-05.5 and [API-05.2](api-records.md#api-05-duplicate-check-and-version-headers).
