# Test cases: search

The text filter of a list, global search in the top bar, the screens that it suggests, full-text search, phone numbers and the history of searches.

**Rules for all cases:**

- **Data:** every test creates its own records and searches for words and numbers that only they hold.
- **Hidden records:** Salesperson A reads the records of team A. A record of team B with the same word or number must not be found. A record of team A in the same query or list is the control. LIST-01.4, 02.3, 04.3 and 05.4 also show that the API User or the administrator finds the other record.
- **Settings:** cases that change a setting or turn on full-text search are in `tests/settings`. The setting is restored after each test. Full-text search for accounts is turned off again, with a rebuild, also when the test fails.

[TextDocs]: https://docs.espocrm.com/user-guide/text-search/#list-view-text-search
[GlobalDocs]: https://docs.espocrm.com/user-guide/text-search/#global-search
[FullTextDocs]: https://docs.espocrm.com/user-guide/text-search/#full-text-search
[PhoneDocs]: https://docs.espocrm.com/administration/phone-numbers/
[ConfigDocs]: https://docs.espocrm.com/administration/config-params/
[RoleDocs]: https://docs.espocrm.com/administration/roles-management/
[Account]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Account.json
[Filter]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Select/Text/DefaultFilter.php
[Length]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Select/Text/ConfigProvider.php
[Service]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/GlobalSearch/Service.php
[Get]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/GlobalSearch/Api/Get.php
[Defaults]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php
[Navbar]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/global-search/global-search.js
[AdminPanel]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/app/adminPanel.json
[SearchView]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/record/search.ts
[History]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/helpers/misc/stored-text-search.js

## LIST-01: Text filter in a list

| | |
|---|---|
| Requirement | The search box of a list finds records by the fields set as text filter fields. A text finds what starts with it, and `*` stands for any text. |
| Design technique | Equivalence classes: start, middle and end of a value; configured and other fields; boundary values of the length |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-01.1 | Happy path | Search the lead list for the start of the first name, last name, full name in both orders, account name and email address, and once in capitals | The lead is found each time | [List text search][TextDocs]; [text filter][Filter]; capitals observed |
| LIST-01.2 | Happy path, negative | Search accounts for `*middle*`, `*end` and `start*end`, then for the middle and the end without `*`, and for `end*` | The first three find the account. Without `*` in front it is not found. | [Wildcard][TextDocs]; [text filter][Filter] |
| LIST-01.3 | Negative | Search accounts for the name, then for a word that only the website holds, and one that only the description holds | Only the name finds the account | [Text filter fields of accounts][Account] |
| LIST-01.4 | Roles | As Salesperson A, search for a word that a record of team A and one of team B hold, and for the name of the hidden one | Only the record of team A. The API User finds both. | [Roles][RoleDocs] |
| LIST-01.5 | Roles | The same as Salesperson A in the search box of the account list | The list shows only the account of team A | [Roles][RoleDocs] |
| LIST-01.6 | Boundary | Search for four characters from the middle of a name. Turn on "Use 'contains' operator when filtering varchar fields", then search for four and for three characters from the middle, and for three from the start. | Before: nothing. After: four characters are found in the middle, three only at the start. | [The option][TextDocs]; [minimum length 4][Length] |

**Boundaries:** LIST-01.6 covers the shortest text that "contains" applies to, 4. A search text has no maximum length of its own, so there is no case for one.

**Roles:** LIST-01.4 and LIST-01.5. Portal users belong to the portal tickets.

## LIST-02: Global search

| | |
|---|---|
| Requirement | One search in the top bar, or `GET GlobalSearch`, finds accounts, contacts, leads and opportunities, and shows the type and the status of each |
| Design technique | Equivalence classes: configured and other types, readable and hidden records; boundary values |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-02.1 | Happy path | Search for a word in an account, a contact, a lead and an opportunity | All four, each with its type. The lead has its status and the opportunity its stage. | [Global search][GlobalDocs]; [result of the search][Service] |
| LIST-02.2 | Negative | Search for a word in an account and a case | Only the account, although the case list finds the case | [Types of global search][Defaults] |
| LIST-02.3 | Roles | As Salesperson A, search for a word in four records of team A and four of team B | Only the four of team A. The API User finds all eight. | [Access check][Service]; [Roles][RoleDocs] |
| LIST-02.4 | Roles | As a User who may read accounts but not contacts, search for a word in both | Only the account. The API User finds both. | [Access check][Service] |
| LIST-02.5 | Negative | Send the request without `q`, with an empty `q`, and then with a word | 400 twice, then the record | [Check of the request][Get] |
| LIST-02.6 | Boundary | With two matching records, ask for at most 1, 200 and 201 | One record, both, and 403 | [`recordListMaxSizeLimit`][Defaults] |
| LIST-02.7 | Happy path, roles | As Salesperson A, type a word into the search box in the top bar and press Enter | The panel shows the account, the lead with "In Process" and the opportunity with "Proposal", each with its type, and not the lead of team B | [Global search][GlobalDocs] |
| LIST-02.8 | Boundary | Press Enter with one character, with one character between spaces, and with two | Only the two characters are searched | [Search box][Navbar] |

**Boundaries:** LIST-02.6 and LIST-02.8. The API also takes one character.

**Roles:** LIST-02.3, LIST-02.4 and LIST-02.7.

## LIST-03: Navigation suggestions

| | |
|---|---|
| Requirement | While a User types in the search box in the top bar, EspoCRM suggests the screens whose name, or a word of it, starts with the text |
| Design technique | Equivalence classes: start and middle of a name, screens with and without access |
| Type | Automated, UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-03.1 | Happy path, boundary | As Salesperson A, type `a`, then `ACC`, and choose the suggestion | "Accounts" is suggested both times, and its list opens | [Suggestions][GlobalDocs]; [matching][Navbar] |
| LIST-03.2 | Negative | Type `Acc`, then `ccounts` | "Accounts", then nothing | [Matching][Navbar] |
| LIST-03.3 | Roles | As a User who may read accounts only, type `Acc` and `Cont`. Salesperson A types `Cont`. | The User gets "Accounts" but not "Contacts". Salesperson A gets "Contacts". | [Access check][Navbar] |
| LIST-03.4 | Roles | As a new administrator and as Salesperson A, type `Manag` | Only the administrator gets "Entity Manager", found by its second word | [Administration screens][AdminPanel] |

**Boundaries:** one character is enough (LIST-03.1). There is no upper limit.

**Roles:** LIST-03.3 and LIST-03.4.

## LIST-04: Full-text search

| | |
|---|---|
| Requirement | With full-text search on for a type and the database rebuilt, a search finds whole words anywhere and takes `+`, `-`, `*` and quoted phrases |
| Design technique | State transition: off and on; decision table of the operators |
| Type | Automated, API and UI, in `tests/settings` |
| Status | Runs in CI |

Accounts have full-text search off on a new instance, so these cases turn it on in the Entity Manager through the API and rebuild.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-04.1 | Happy path, boundary, negative | Search for a word in the middle of a name before and after turning full-text search on. Then search for a word of four characters, for the start of a word with and without `*`, and with `ft:` for a word and for an email address. | Before: nothing. After: whole words, words of four characters and starts with `*` are found. The start of a word without `*` is not. The email address is found without `ft:` only. | [Full-text search, minimum word length][FullTextDocs] |
| LIST-04.2 | Happy path, negative | In a list and in global search: `+a +b`, `+a -b`, `b c`, `"a b"`, `"b c"` and `-b` | Both words; the first without the second; either word; the phrase as typed; nothing; nothing | [Operators][FullTextDocs]; `-` alone observed |
| LIST-04.3 | Roles | As Salesperson A, search for words that an account of team A and one of team B hold, with several operators, in a list and in global search | Only the account of team A. The API User finds both in the list. | [Roles][RoleDocs] |
| LIST-04.4 | Happy path, roles | As Salesperson A, type `+a -b` into the search box of the account list | The list shows only the account of team A with the first word and not the second | [Operators][FullTextDocs] |
| LIST-04.5 | Roles | As a Sales Manager, turn full-text search on and rebuild. Then do it as the administrator. | 403 twice and nothing changes. For the administrator it works. | [Roles][RoleDocs]; 403 observed |

**Boundaries:** LIST-04.1: the documented minimum word length of 4, and a start of a word with `*`.

**Roles:** LIST-04.3 to LIST-04.5.

## LIST-05: Phone number search

| | |
|---|---|
| Requirement | A phone number is found by its digits. The code of a preferred country, by default the United States and Germany, may be left out. |
| Design technique | Equivalence classes of the ways to write a number |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-05.1 | Happy path | In the contact list and in global search, search for a number with `+` and its code, with the code and no `+`, without the code, and formatted with brackets, spaces and dashes | The contact is found each time, for the code of the United States and of Germany | [Numeric search, search without country code][PhoneDocs] |
| LIST-05.2 | Negative | Search for a British number with and without its code, and for an American one without its code but with `+` | A code that is not preferred cannot be left out. After `+` the digits must start with the code. | [Preferred codes only][PhoneDocs]; [`+`][Filter] |
| LIST-05.3 | Boundary, negative | Search for a number without its last digit, for its last digits without and with `*`, and with a letter in front | A part is found from the start, and elsewhere only with `*`. A text with a letter finds no number. | [Number in the text filter][Filter] |
| LIST-05.4 | Roles | As Salesperson A, search for a number that a contact of team A and one of team B share | Only the contact of team A, in the list and in global search | [Roles][RoleDocs] |
| LIST-05.5 | Happy path, roles | As Salesperson A, type a formatted number into the search box of the contact list | The list shows only the contact of team A | [Numeric search][PhoneDocs] |

**Boundaries:** LIST-05.3: a part of a number. The longest number is a rule of the field, not of the search.

**Roles:** LIST-05.4 and LIST-05.5.

## LIST-06: Search history

| | |
|---|---|
| Requirement | EspoCRM keeps the text searches of each list and suggests them. A User can turn this off in the Preferences. |
| Design technique | State transition: on, off, on; boundary values of the number of suggestions |
| Type | Automated, UI |
| Status | Runs in CI |

Every case uses a new User and starts without earlier searches.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-06.1 | Happy path | Search the account list twice, type the start in capitals and choose the older search. Reload. Search the contact list. | Both searches, the newer first. The chosen one is put into the box. They stay after a reload, and each list has its own. | [History][TextDocs]; [order and matching][History]; [each type][SearchView] |
| LIST-06.2 | Negative | Type a text from the middle of an earlier search, then its start | Nothing, then the search | [Matching][History] |
| LIST-06.3 | Boundary | Make seven searches with the same start and type it, then make an eighth | All seven, then the newest seven | [`autocompleteLimit` = 7][SearchView] |
| LIST-06.4 | Happy path | Remove one suggestion, then reload | Only the other one is suggested | [Remove][SearchView] |
| LIST-06.5 | Negative | Search, turn on "Disable text filter storing" in the Preferences, search again, then turn it off | While it is on, nothing is suggested. After it is off, the first search is suggested and the second is not. | [Turning it off][TextDocs]; [not stored][SearchView] |

**Boundaries:** LIST-06.3. EspoCRM keeps up to 100 searches for each list. No case makes 101, because at most seven are ever shown, so the limit cannot be seen without removing them one by one.

**Roles:** the history is not a permission of a role, so the cases use a regular User.
