# Test cases: records through the API

Creating, changing and linking records through the REST API, the answers to refused requests, paging and attachments.

**Rules for all cases:**

- **Data:** every test creates its own records and its own Users. Each role in [`extra-roles.ts`](../../src/extra-roles.ts) is created once per run and given to these Users. Lists and totals are narrowed to the test's own names or Users.
- **Who acts:** requests under test are sent as a regular or portal User. The API User prepares records and reads the result. The administrator only locks a record, reads documents and attachments, and sends the control of some refusals.
- **Controls:** every refusal has a control that shows that the same request works otherwise, and a check that nothing changed or was saved.

## API-01: Create, read, update and delete

| | |
|---|---|
| Requirement | A User creates, reads, updates and deletes records as their role allows. PUT and PATCH change only the fields that are sent. |
| Design technique | State transition: created, changed, deleted; decision table: action against role |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| API-01.1 | Happy path | Create an account with several fields and read it | 200 both times. The record holds the sent values and the User as its creator. | [CRUD operations](https://docs.espocrm.com/development/api/crud/); status observed |
| API-01.2 | Happy path | Send one field with PUT, then one field as `null` | Only that field differs from before, apart from the time and number of the change. `null` empties the field. | [CRUD operations](https://docs.espocrm.com/development/api/crud/); `null` observed |
| API-01.3 | Happy path | The same with PATCH | As for PUT | [`patchActionUpdate`](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Controllers/RecordBase.php); observed |
| API-01.4 | Happy path, negative | Read and update a record, then delete it. Then read it, update it and delete it again. | The delete answers `true`. Then 404 each time, also for the API User. | [CRUD operations](https://docs.espocrm.com/development/api/crud/); 404 observed |
| API-01.5 | Negative, roles | Five Users: without create, read, edit or delete, and with all. Each denied User sends the request that their role lacks. | 403 each time, and nothing is created, changed or deleted. The User with all rights can send the same requests. | [Roles](https://docs.espocrm.com/administration/roles-management/) |
| API-01.6 | Boundary | Send PUT and PATCH with no field | 200, and no field changes | Observed on 10.1.8 |
| API-01.7 | Roles | A portal User creates a case, updates it and reads it. Then they delete it, and read and update a case of someone else. | The first three work. The others answer 403 and change nothing. A regular User whose role allows them can send them. | [Portal](https://docs.espocrm.com/administration/portal/) |

**Boundaries:** the smallest update is one without fields (API-01.6). Lengths and ranges of single fields belong to the rows of their entity types.

**Roles:** API-01.5 and API-01.7.

## API-02: Read-only and unknown fields

| | |
|---|---|
| Requirement | Values for read-only fields and unknown fields are ignored. Field level security of a role is applied to the API. |
| Design technique | Equivalence classes: writable, read-only, unknown, restricted by a role |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| API-02.1 | Negative | Create an account and send `id`, `createdAt`, `createdById`, `modifiedAt`, `modifiedById` and `versionNumber` | 200. EspoCRM sets its own values, and the new record has no modifier. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/Service.php); observed |
| API-02.2 | Negative | Send the same fields in an update, together with a description | The description is saved, the other values are not | As API-02.1 |
| API-02.3 | Negative | Create and update with a field that does not exist | 200, the field is not in the record, the known field is saved | Observed on 10.1.8 |
| API-02.4 | Negative, roles | A role may read the website but not change it, and may not see the SIC code. Update both and the description. | Only the description changes. A User without the restriction changes both with the same values. | [Field level security](https://docs.espocrm.com/administration/roles-management/#field-level-security) |
| API-02.5 | Negative, roles | With the same role, create an account with both fields | Both stay empty. They are saved for a User without the restriction. | As API-02.4 |
| API-02.6 | Negative, roles | Read and list the record, search and sort by the hidden field | The answers do not hold the field. Search and sort by it answer 400. A User without the restriction gets the value and can use it. | As API-02.4; status observed |

**Boundaries:** do not apply. A field is writable or not.

**Roles:** API-02.4 to API-02.6.

## API-03: Link and unlink related records

| | |
|---|---|
| Requirement | Records are linked and unlinked by one ID, by several IDs or, where the link offers it, by a search. Both sides are checked against the role. |
| Design technique | State transition: unlinked, linked; decision table: access to each side |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| API-03.1 | Happy path | Link one contact to an account, then two by their IDs, then the first one again | `true`. Each contact is listed once. | [Related records](https://docs.espocrm.com/development/api/relationships/); relating twice observed |
| API-03.2 | Happy path | Unlink one contact, the same one again, then the other two | `true`. The list is empty and the contacts still exist. | [Related records](https://docs.espocrm.com/development/api/relationships/) |
| API-03.3 | Happy path | Link and unlink an opportunity from the side of the account | The opportunity gets the account, then has none | As API-03.2 |
| API-03.4 | Happy path, boundary | Link contacts to a target list with `massRelate`: a search that finds none, then one that finds two of three | Nothing is linked, then exactly the two | [Related records](https://docs.espocrm.com/development/api/relationships/#link); [links that offer it](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/recordDefs/TargetList.json); the answer to an empty search observed |
| API-03.5 | Roles | A User who reads only their own contacts links by a search that matches another contact too, then links that contact by ID, then another contact of their own by ID | The search links only their own contact. The other contact's ID answers 403, their own one is linked. A User who reads all contacts links the rest by the search. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/Service.php) |
| API-03.6 | Negative | `massRelate` on the contacts of an account, which does not offer it | 403 and nothing is linked. The link by ID works. | As API-03.5 |
| API-03.7 | Negative, boundary | Unknown link name, unknown record, unknown foreign ID, no ID and an empty list of IDs | 404 for the unknown ones, `false` without an ID. The links stay as they are. The same User then links and unlinks a known ID. | Observed on 10.1.8 |
| API-03.8 | Negative, roles | A User who may not edit the record, then one who may not edit the other record, links and unlinks | 403 (`noAccessToRecord` or `noAccessToForeignRecord`), links and records unchanged. A User with both rights can. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/Access/LinkCheck.php) |
| API-03.9 | Negative, roles | A User who may read all target lists and edit only their own uses `massRelate` on a list of nobody | 403, nothing linked. The same search works on their own list, and a User with edit access links to the other list. | As API-03.5 |

**Boundaries:** none, one and several records (API-03.1, 03.4, 03.7).

**Roles:** API-03.5, 03.8 and 03.9. Portal Users are left to the portal rows.

## API-04: Error answers

| | |
|---|---|
| Requirement | A refused request answers with the status of its class, and names the reason in the `X-Status-Reason` header where there is one |
| Design technique | Equivalence classes: one for each kind of fault |
| Type | Automated, API |
| Status | Runs in CI |

`{id}` is a record that the test prepared. The control of each request differs only in the fault. Where the fault is the sender, the administrator sends it.

| Case | Request | Status | Reason header | Body |
|---|---|---|---|---|
| API-04.1 | `PUT Opportunity/{id}` with `name: null` | 400 | `Field validation failure; entityType: Opportunity, field: name, type: required.` | `validationFailure` with the field and the rule |
| API-04.1 | `PUT Opportunity/{id}` with an unknown `stage` | 400 | `... field: stage, type: valid.` | `validationFailure` with the field and the rule |
| API-04.1 | `PUT Opportunity/{id}` with an object as `amount` | 400 | `... field: amount, type: valid.` | `validationFailure` with the field and the rule |
| API-04.1 | `PUT Opportunity/{id}` with a string, a number or `null` as the whole body | 400 | `Body is not a JSON object.` | empty |
| API-04.1 | `POST Account` with a body declared as `text/plain` | 400 | `... entityType: Account, field: name, type: required.` The body is not read. | `validationFailure` with the field and the rule |
| API-04.1 | `POST Account` without a name | 400 | the same | `validationFailure` with the field and the rule |
| API-04.1 | `GET Opportunity` with an unknown search condition | 400 | `Unknown where item type 'nope'.` | empty |
| API-04.1 | `GET Opportunity?orderBy=nope` | 400 | `Order by non-existing field 'nope'.` | empty |
| API-04.2 | `PUT Account/{id}` without credentials, with an unknown API key, a wrong password or a wrong token | 401 | none | empty |
| API-04.3 | `PUT Account/{id}` without edit access | 403 | `No edit access.` | empty |
| API-04.3 | `GET Lead` without access to leads | 403 | `No read access.` | empty |
| API-04.3 | `GET ScheduledJob` by a regular User | 403 | `No access to 'ScheduledJob'.` | empty |
| API-04.3 | `POST Contact` with an `accountId` that does not exist | 403 | `Can't relate with non-existing record. entity type: Contact, link: account.` | `cannotRelateNonExisting` |
| API-04.4 | `GET Account/{unknown}` | 404 | `Record {unknown} does not exist.` | empty |
| API-04.4 | `PUT` or `DELETE Account/{unknown}` | 404 | `Record {unknown} not found.` | empty |
| API-04.4 | `GET NoSuchType` | 404 | `Controller 'NoSuchType' does not exist.` | empty |
| API-04.4 | `POST Account/action/noSuchAction` | 404 | `Action POST 'noSuchAction' does not exist in controller 'Account'.` | empty |
| API-04.4 | `GET` on a route that does not exist | 404 | none | HTML page `404 Not Found` |
| API-04.4 | `DELETE Account` (a method that the route does not have) | 405 | none | HTML page `405 Method Not Allowed` |
| API-04.5 | `PUT` on a locked record | 409 | `cannotModifyLockedRecord` | `cannotModifyLockedRecord` |
| API-04.5 | `DELETE` on a locked record | 409 | `cannotRemoveLockedRecord` | `cannotRemoveLockedRecord` |

Two more reasons are tested with API-05: `duplicate`, with a list of the existing records as the body (API-05.1), and `modified`, with `values` and `versionNumber` as the body (API-05.3).

Sources: 400, 403, 404 and 409 are described under [error codes](https://docs.espocrm.com/development/api/#error-codes), and 401 under [authentication](https://docs.espocrm.com/development/api/#authentication). The header and its use are in the [source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Api/ErrorOutput.php), as is the [check of the body](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Api/RequestWrapper.php). The exact texts and bodies, the 401 without a header and the 405 are observed on 10.1.8.

**Boundaries:** do not apply. These are classes of faults, not ranges of values.

**Roles:** API-04.3. A 401 does not depend on a role.

## API-05: Duplicate check and version headers

| | |
|---|---|
| Requirement | A create that matches an existing record is refused unless `X-Skip-Duplicate-Check` is `true`. `X-Version-Number` refuses an update of an outdated version. |
| Design technique | Boundary values of the version number; equivalence classes of the header values |
| Type | Automated, API |
| Status | Runs in CI |

Optimistic concurrency control is on by default for accounts, opportunities, cases, tasks, knowledge base articles and email templates (and PDF templates, which only administrators edit), so these tests change no metadata.

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| API-05.1 | Happy path, boundary | Create an account with an existing name: without the header, with `false`, `1` and an empty value, then with `true` and `TRUE` | 409 `duplicate` with the existing record in the body, and nothing saved. Then 200 twice. | [CRUD operations](https://docs.espocrm.com/development/api/crud/#create); [source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/CreateParamsFetcher.php) |
| API-05.2 | Roles | Create a duplicate as a User who may read it, one for whom a field is hidden, and one who may not read the record | 409 with the record, 409 without the hidden field, and nothing saved. 200 for the last one. | Observed on 10.1.8 |
| API-05.3 | Negative | One User reads a record, another changes it, the first one updates it with the version they read. Then with the current version. Once for each type above that a regular User edits. | 409 `modified` with the saved value and the current version number, record unchanged. Then 200. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/ConcurrencyControl/OptimisticProcessor.php) |
| API-05.4 | Boundary | Change a field with the version one below, one above and with a text. Then send the saved value with an old version. | 409 three times. The saved value is accepted, because nothing would be overwritten. | As API-05.3 |
| API-05.5 | Negative | Update without the header, and update a lead with a wrong version | 200. A lead has no version number. | As API-05.3 |
| API-05.6 | Roles | A User who may read all accounts and edit only their own updates one of nobody with a wrong version | 403, not 409, and nothing changes. The same version answers 409 on their own account, and for a User who may edit all. | As API-05.3 |

**Boundaries:** API-05.1 and API-05.4.

**Roles:** API-05.2 and API-05.6.

## API-06: Paging and totals

| | |
|---|---|
| Requirement | `offset` and `maxSize` cut a list into pages, at most 200 records each. `total` counts what the User may read, or is -1 or -2 where EspoCRM does not count. |
| Design technique | Boundary values of offset and maxSize; equivalence classes: counted and not counted |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| API-06.1 | Happy path | List five records in pages of two, and in reverse order | The right records on each page, `total` 5 each time | [Search parameters](https://docs.espocrm.com/development/api-search-params/) |
| API-06.2 | Boundary | `offset` at the last record, at the end and far past it; `maxSize` 0 | One record, then empty pages, `total` still 5 | Observed on 10.1.8 |
| API-06.3 | Boundary | `maxSize` 200 and 201, for a list and for related records | 200, then 403 `Max size should not exceed 200. Use offset and limit.` | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Core/Record/SearchParamsFetcher.php) |
| API-06.4 | Negative | `order=sideways` | 400. `desc` works. An unknown `orderBy` is in API-04.1. | Observed on 10.1.8 |
| API-06.5 | Roles | A User who reads only their own records lists five of seven. A User who reads all lists them too. | `total` 5 for the first User, also past the end, and 7 for the second | [Roles](https://docs.espocrm.com/administration/roles-management/) |
| API-06.6 | Happy path, boundary | List three emails in pages of 2, 3 and 4, and the page from 2 | `total` -1 while more follow, -2 when none do | [CRUD operations](https://docs.espocrm.com/development/api/crud/#list) |
| API-06.7 | Happy path | The same pages of accounts with `X-No-Total: true` | The same -1 and -2. Without the header `total` is 3. | As API-06.6 |

**Boundaries:** the limit of 200 is the default of `recordListMaxSizeLimit`. The test does not change the setting.

**Roles:** API-06.5.

## API-07: Attachments

| | |
|---|---|
| Requirement | Files are uploaded in one request or in parts, downloaded and copied. Who may read a file depends on the record that holds it. Size and type are limited. |
| Design technique | Boundary values of the size; equivalence classes of types; state transition: being uploaded, complete; roles |
| Type | Automated, API |
| Status | Runs in CI |

| Case | Kind | Steps | Expected result | Source |
|---|---|---|---|---|
| API-07.1 | Happy path | Upload a text file, create a document with it and download it | The same bytes, with the file name and type in the headers. The attachment belongs to the document. | [Attachment](https://docs.espocrm.com/development/api/attachment/) |
| API-07.2 | Happy path | Copy an attachment with `Attachment/copy/{id}` | A new record with the same file and `sourceId`; the original stays | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/Attachment/Service.php); observed |
| API-07.3 | Happy path, boundary | Upload in two parts, and in one part of the whole size. Then send one more part. | `isBeingUploaded` until the declared size is reached, then the whole file. The extra part answers 403. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/Attachment/UploadService.php) |
| API-07.4 | Roles | Attach a file to a post on an account. A User who may read the account but did not upload the file gets it, and one who may not read the account. | 200 for the first, 403 for the second | [Attachment](https://docs.espocrm.com/development/api/attachment/#example-attachment-multiple-field); 403 observed |
| API-07.5 | Negative, roles | Another User tries to put an upload into a document of their own. After the uploader has done that, this User and a portal User, who may read only their own documents, ask for the attachment and file. The regular User also tries to copy, rename and delete it. | 403 each time, nothing changes and no attachment is created. A User who may read the document but did not upload the file gets both. The uploader can copy, rename and delete. | [Roles](https://docs.espocrm.com/administration/roles-management/) |
| API-07.6 | Negative, roles | A User sends a part of an upload of someone else | 403, and the owner's upload is not touched | As API-07.3 |
| API-07.7 | Negative, roles | Upload without access to documents; copy to a type without access | 403, nothing saved. A User with access uploads, and the administrator sends the copy. | [Access check](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/Attachment/AccessChecker.php) |
| API-07.8 | Negative | Upload without a name, without field and parent, to a field that takes no file, as an export file, and as an HTML file, a program and an HTML file declared as text | 400 or 403, nothing saved. A text file is accepted. | [Accepted types](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Document.json); status observed |
| API-07.9 | Negative | Upload to the avatar: a text file, a PNG declared as JPEG, a text with a PNG name, then a real PNG | 403 three times and nothing saved, then 200 | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Tools/Attachment/Checker.php) |
| API-07.10 | Boundary | Declare a size of 20 MB for an inline image and of 256 MB for a file, and one byte more | 200 at the limit. 403 past it, nothing saved. | [Default limits](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php) |
| API-07.11 | Boundary | Upload an inline image whose content is 20 MB, and one byte more, without a declared size | 200 at the limit. 400 past it, nothing saved. | [Source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Classes/Record/Attachment/CreateInputFilter.php); [default limits](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Resources/defaults/config.php) |
| API-07.12 | Negative | Download and copy an unknown attachment; copy without a field or parent type | 404 and 400, no new attachment. The same request without the fault works. | Observed on 10.1.8 |
| API-07.13 | Negative | Send a part that is not a data URL, and a part for an unknown upload | 400 and 404. A correct part then completes the upload. | As API-07.3 |

**Boundaries:** API-07.3, 07.10 and 07.11. The content limit is tested with the inline image limit only: a file of 256 MB would make the run slow.

**Roles:** API-07.4 to API-07.7.
