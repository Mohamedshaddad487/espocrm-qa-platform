# Test cases: filters

The field filters of a list, the date operators, the yes/no and saved filters, and the search parameters of the REST API.

**Rules for all cases:**

- **Data:** every test creates its own records. Each check has records that the filter keeps and records that it must take out. An API case narrows the query to the IDs or the names of its own records, and a list in the browser is narrowed by a search for them, or holds only the records of a new User.
- **Hidden records:** a record that the User may not read matches the filter too, and must not be found. The API User or the administrator finds it, which is the control. A filter only reads, so there is no change to check.
- **Dates:** fixed dates are far from any limit, such as 2030. A case that is relative to today works out its records from the date of the run. If the date changes while it runs, it creates new records and checks once more. A failure on an unchanged date is not repeated. So the cases are safe around midnight and at the end of a month, quarter or year.
- **Time zones:** the zones used have no daylight saving time.
- **Settings:** the fiscal year is a system-wide setting, so its case is in `tests/settings`.

[Search]: https://docs.espocrm.com/development/api-search-params/
[RoleDocs]: https://docs.espocrm.com/administration/roles-management/
[Where]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Select/Where/ItemGeneralConverter.php
[DateTime]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Select/Where/DefaultDateTimeItemTransformer.php
[Checker]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Select/Where/Checker.php
[Bool]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Select/Bool/Applier.php
[Fetcher]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/SearchParamsFetcher.php
[Todays]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Classes/Select/Meeting/PrimaryFilters/Todays.php
[SearchView]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/record/search.ts
[EnumView]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/fields/enum.ts
[DateView]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/fields/date.ts
[SaveDialog]: https://github.com/espocrm/espocrm/blob/10.1.8/client/src/views/modals/save-filters.js
[UserDefs]: https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/metadata/clientDefs/User.json

## LIST-07: Filter by field type

| | |
|---|---|
| Requirement | Text, number, date, enum, link, boolean and multi-value fields each have their own operators |
| Design technique | Equivalence classes of operators, one case for each class and data type; boundary values of numbers |
| Type | Automated, API and UI |
| Status | Runs in CI |

The classes are equality, pattern, comparison, range, membership, linked records, list of values, yes/no and empty. Date operators are in LIST-08.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-07.1 | Happy path, negative | Text: `equals`, `notEquals`, `in` and `notIn` on the SIC code, also with a part of the value and in capitals | The whole value must match, in any case of letters | [Operators][Search]; capitals observed |
| LIST-07.2 | Happy path, negative | Text: `startsWith`, `endsWith`, `contains`, `notContains`, `like` and `notLike` | Each finds the values that fit its pattern | [Operators][Search]; [conversion][Where] |
| LIST-07.3 | Happy path | Text: the conditions of "Is Empty" and "Is Not Empty" on a value, no value and an empty text | The empty text is stored as no value. Empty finds the last two. | [Operators][Search]; [conversion][Where] |
| LIST-07.4 | Boundary | Number: each comparison with 40 on the probabilities 39, 40 and 41 | Only "or equals" and `equals` include 40 | [Operators][Search] |
| LIST-07.5 | Boundary, negative | Number: `between` 100 and 200 on the amounts 99, 100, 200 and 201 and none; the same ends in reverse order; `isNull` and `isNotNull` | Both ends are included. Reversed ends find nothing. | [Conversion][Where]; reverse order observed |
| LIST-07.6 | Happy path | Enum: any of, none of and empty on the account type, as the list view sends them | None of includes records without a type | [Enum filter][EnumView] |
| LIST-07.7 | Happy path | Link: `equals`, `notEquals`, `in`, `notIn`, `isNull` and `isNotNull` on the account of an opportunity | Each finds the opportunities that fit. `notEquals` and `notIn` leave out records without an account. | [Operators][Search]; the last observed |
| LIST-07.8 | Happy path | Boolean: `isTrue` and `isFalse` on "Do Not Call", also on a record saved without a value | A record without a value counts as no | [Operators][Search] |
| LIST-07.9 | Happy path | Several linked records: any of, all of, none of, is linked and is not linked, on the accounts of contacts | Each finds the contacts that fit | [Linked with][Search] |
| LIST-07.10 | Happy path | List of values: any of, all of, none of, empty and not empty, on the positions of teams | Each finds the teams that fit | [Array operators][Search] |
| LIST-07.11 | Negative | Send an unknown operator, an unknown field, `in` with a text and `between` with one value, then each as it should be | 400 each time, then the record | [Check of the condition][Checker]; [conversion][Where] |
| LIST-07.12 | Roles | As Salesperson A, filter for a value that records of team A and team B hold | Only the record of team A. The API User finds both. | [Roles][RoleDocs] |
| LIST-07.13 | Roles | As a User who may not read the SIC code, filter by it. Then as a User who may. | 400, then the record | [Check of the condition][Checker]; status observed |
| LIST-07.14 | Roles | As Salesperson A, filter contacts by an account of team B. The API User does the same, and Salesperson A filters by an account of team A. | 400 for the first only | [Check of linked records][Checker]; status observed |
| LIST-07.15 | Negative, roles | As Salesperson A and as the administrator, filter by a field of the linked account, by an expression, by a sub-query and by "not". Then by the link itself. | 400 four times for both, then the contact | [Check of the condition][Checker]; observed |
| LIST-07.16 | Happy path | In the account list, filter the website with "Starts With", then add the type "Partner" | The list shows the matching accounts each time | [Filters of a list][SearchView] |
| LIST-07.17 | Happy path | In the opportunity list, filter the probability with "Greater Than" 50, then add an account. One opportunity belongs to another account. | The list shows the matching opportunities each time | [Filters of a list][SearchView] |
| LIST-07.18 | Happy path | In the contact list, filter by an account. One contact is linked to another account. | Only the contact of that account | [Filters of a list][SearchView] |
| LIST-07.19 | Happy path | As an administrator, choose "All" in the list of Users and filter "Is Active" for "No" | Only the inactive User | [Default filter "Active"][UserDefs] |

**Boundaries:** LIST-07.4 and LIST-07.5 are the limits of the comparisons. A filter value has no length limit of its own: the longest SIC code is a rule of the field, not of the filter.

**Roles:** LIST-07.12 to LIST-07.15.

## LIST-08: Date operators

| | |
|---|---|
| Requirement | A date can be filtered relative to today, by month, quarter, year and fiscal period, and by given dates. Results follow the time zone. |
| Design technique | Boundary values: the first and the last day inside each period, and one day outside |
| Type | Automated, API and UI, and one case in `tests/settings` |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-08.1 | Happy path, boundary | Close dates yesterday, today and tomorrow: today, past and future | One record each | [Operators][Search] |
| LIST-08.2 | Boundary | Last 7 days, last 3 days, next 3 days and last 0 days, with records on the days next to today | The last day of the span and today are included, one day further is not | [Conversion][Where] |
| LIST-08.3 | Boundary | Older than 5 days and after 5 days, with records 5 and 6 days away | Only the records 6 days away | [Conversion][Where] |
| LIST-08.4 | Happy path, boundary | On, not on, before, after and between with given dates | Before and after leave the day out. Between includes both ends. | [Operators][Search] |
| LIST-08.5 | Boundary | Current, last and next month, with the first and last day of each month | Exactly the days of that month | [Conversion][Where] |
| LIST-08.6 | Boundary | Current and last quarter, in the same way | Exactly the days of that quarter | [Conversion][Where] |
| LIST-08.7 | Boundary | Current and last year, in the same way | Exactly the days of that year | [Conversion][Where] |
| LIST-08.8 | Happy path, boundary | On, before, after and between on the start of meetings, in the zones UTC+14, UTC and UTC-10 | The day is the day of the zone | [Conversion of date and time][DateTime] |
| LIST-08.9 | Boundary | With meetings at the start and end of today and of this month in UTC+14, filter today and current month in that zone | The meetings from the first to the last second are found, one second before or after the month is not, and neither is one second before or after today | [Conversion of date and time][DateTime] |
| LIST-08.10 | Happy path | Filter "today" on a date field in UTC+14 and in UTC-12, whose dates always differ | Each finds the record of its own date | [Conversion][Where] |
| LIST-08.11 | Negative | On a meeting, send an unknown time zone, and a text that is not a date and time | 400, then the meeting with correct values | [Conversion of date and time][DateTime] |
| LIST-08.12 | Roles | As Salesperson A, filter a close date that records of team A and team B have | Only the record of team A. The API User finds both. | [Roles][RoleDocs] |
| LIST-08.13 | Happy path, boundary | Two new Users, in UTC+2 and UTC-10, choose "Today's" in the meeting list. Each meeting is today for one of them only. | Each sees their own meeting | ["Today's"][Todays] |
| LIST-08.14 | Happy path, boundary | In the opportunity list, filter the close date "On" a day, then "Between" two days | The day, then both days | [Date filter][DateView] |
| LIST-08.15 | Boundary | Set the fiscal year to start on 1 February. Filter current and last fiscal year and fiscal quarter. | Exactly the days of each period | [Conversion][Where] |
| LIST-08.16 | Boundary | On meetings, filter past, future, last 3 days and next 3 days, with meetings one hour from now and at both ends of the days | Past and future divide at now. The days are counted up to now and from now. | [Conversion of date and time][DateTime] |

**Boundaries:** LIST-08.2 to LIST-08.9, LIST-08.15 and LIST-08.16.

**Roles:** LIST-08.12. Time zones belong to a User, not to a role.

## LIST-09: Combining filters

| | |
|---|---|
| Requirement | Field filters must all match. Yes/no filters match if any of them applies. |
| Design technique | Decision table: each record fails one of the conditions |
| Type | Automated, API and UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-09.1 | Happy path, negative | Two and three field filters, then two values of one field that exclude each other | Only records that match all. The last finds nothing. | [Where][Search] |
| LIST-09.2 | Happy path | The text filter, the primary filter "Customers" and a field filter, together and two at a time | Each record that fails one is left out | [Search parameters][Search] |
| LIST-09.3 | Happy path | "Only My", "Followed", both, and both with a field filter | Both together give records of either, and the field filter still applies | [Combined with "or"][Bool] |
| LIST-09.4 | Roles | Follow two accounts, move one to another team, filter "Followed" | Only the account that the User may still read, although both are still followed | [Roles][RoleDocs] |
| LIST-09.5 | Happy path | In the account list, filter the website, then turn on "Only My" | Only the own account with that website | [Filters of a list][SearchView] |

**Boundaries:** do not apply: there is no limit on the number of filters.

**Roles:** LIST-09.4. An unknown yes/no filter is in LIST-12.5.

## LIST-10: Saved filters

| | |
|---|---|
| Requirement | A User can save, use and remove their own named filters |
| Design technique | State transition: not saved, saved, used, removed |
| Type | Automated, UI and API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-10.1 | Happy path, roles | Save a filter. In a new session choose it, remove it and reload. | It filters in the same way, also leaving out the account of someone else. Afterwards it is gone. | [Save and remove][SearchView] |
| LIST-10.2 | Roles | One User saves a filter. Another one opens the filter menu. | Only the first User has it | [Stored for the User][SearchView] |
| LIST-10.3 | Roles | A User reads and changes the Preferences of another, which hold the saved filters | 403 twice and nothing changes. The owner can read them. | [Roles][RoleDocs]; 403 observed |
| LIST-10.4 | Negative | Open the menu without a field filter. Add one, save without a name, then with a name. | Nothing to save at first. Without a name, the dialog shows an error and nothing is saved. | [Save dialog][SaveDialog] |

**Boundaries:** the name is required (LIST-10.4) and has no maximum length, so there is no case for a long one.

**Roles:** LIST-10.1 to LIST-10.3.

## LIST-11: Reset and remove filters

| | |
|---|---|
| Requirement | Filters can be removed one by one, and reset returns the list to its default |
| Design technique | State transition: default, filtered, default |
| Type | Automated, UI |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-11.1 | Happy path | Add two filters, remove one, then use Reset and reload | The other filter still applies. After Reset the default list, also after the reload, and no Reset button. | [Remove and reset][SearchView] |
| LIST-11.2 | Happy path | Sort by name, search, then use Reset | No search text, no sort column, all records | [Reset][SearchView] |
| LIST-11.3 | Happy path | Save a filter, then choose "All" | The default list, without the field filter | [Choosing a filter][SearchView] |

**Boundaries:** LIST-11.1: the Reset button is hidden when there is nothing to reset. There are no values to put at a limit.

**Roles:** the same for every role. The cases use a new User who sees only their own records.

## LIST-12: Search parameters in the API

| | |
|---|---|
| Requirement | The API takes `where`, `textFilter`, `primaryFilter`, `boolFilterList`, `select`, `orderBy`, `order`, `offset` and `maxSize` up to 200. An unknown operator, field, filter or sort order gives 400. An unknown name in `select` or an unknown parameter is left out (LIST-12.6). |
| Design technique | Equivalence classes: known and unknown names; boundary values of `maxSize` |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-12.1 | Happy path | Sort by the SIC code both ways, take the second record with `offset` and `maxSize`, and select two fields | As asked. Fields not selected are not there. | [Search parameters][Search] |
| LIST-12.2 | Happy path | `textFilter`, then with `primaryFilter`, with `boolFilterList`, and with both | Each parameter narrows the list | [Search parameters][Search] |
| LIST-12.3 | Happy path, negative | Send `where` and the other parameters as one JSON value in `searchParams`, then a broken JSON value | The same result, then 400 | [`searchParams`][Fetcher] |
| LIST-12.4 | Boundary | `maxSize` 200 and 201 with a filter | 200, then 403 | [Limit][Fetcher] |
| LIST-12.5 | Negative | An unknown operator, field, primary filter, yes/no filter, sort field and sort direction, each next to a known one | 400 for the unknown, 200 for the known | [Check of the condition][Checker]; [yes/no filters][Bool]; the others observed |
| LIST-12.6 | Negative | Select a field that does not exist, and send a parameter that does not exist | Both are left out, without an error | Observed on 10.1.8 |
| LIST-12.7 | Roles | As Salesperson A, use the text and primary filter on records of two teams | Only the record of team A, also in `total`. The API User counts both. | [Roles][RoleDocs] |
| LIST-12.8 | Roles | As a User who may not read the SIC code, select it and sort by it. Then as a User who may. | It is not in the answer, and sorting is refused with 400. The other User gets both. | [Roles][RoleDocs]; 400 observed |

**Boundaries:** LIST-12.4. The API paging cases cover `offset` and `maxSize` alone.

**Roles:** LIST-12.7 and LIST-12.8.

## LIST-13: Nested and/or conditions

| | |
|---|---|
| Requirement | Groups of conditions can be combined in one request |
| Design technique | Decision table of two fields |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| LIST-13.1 | Happy path | A group "or", alone and next to a condition | Either condition in the group; the group and the condition together | [Groups][Search] |
| LIST-13.2 | Happy path, boundary | "and" inside "or", "or" inside "and", and ten levels | Each as written | [Groups][Search]; [conversion][Where] |
| LIST-13.3 | Negative | An unknown operator and an unknown field deep inside a group, then a correct condition | 400, then the matching records without one that does not match | [Check of the groups][Checker] |
| LIST-13.4 | Roles | As Salesperson A, an "or" that matches records of two teams. As a User who may not read the SIC code, a group that uses it. | Only the record of team A. The hidden field is refused, the group without it works. | [Check of the groups][Checker]; [Roles][RoleDocs] |

**Boundaries:** LIST-13.2. EspoCRM documents no limit of the depth.

**Roles:** LIST-13.4. The groups "not" and sub-queries are refused through the API (LIST-07.15).
