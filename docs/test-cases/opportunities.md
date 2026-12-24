# Test cases: opportunities

**Default probabilities**, used in O1 to O3:

| Prospecting | Qualification | Proposal | Negotiation | Closed Won | Closed Lost |
|---|---|---|---|---|---|
| 10 | 20 | 50 | 80 | 100 | 0 |

**Source:** `probabilityMap` in the [opportunity definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json). The [documentation](https://docs.espocrm.com/user-guide/sales-management/#probability) confirms 100% for Closed Won and 0% for Closed Lost, and says that the other stages have values in between.

EspoCRM allows every change of stage (observed on 10.1.8: all 30 changes from one stage to another, through the API). The cases check the stage and the probability that result, not blocked changes.

## O1: Create an opportunity

| | |
|---|---|
| Requirement | R8: A new opportunity without a stage starts as Prospecting with 10% |
| Design technique | Use case: main path with only the required fields |
| Type | Automated, API, `@smoke` |
| Status | Runs in CI |

**Data:** a unique name, amount 12500 and close date 2030-01-31. No stage and no probability.

| Step | Expected result | Source |
|---|---|---|
| 1. Send `POST Opportunity` with the data | 200 with the ID of the new opportunity | Observed on 10.1.8 |
| 2. Send `GET Opportunity/{id}` | 200, the values are the ones sent, the stage is Prospecting and the probability is 10 | The entered data; the default stage in the opportunity definition; the table above |

## O2: Each stage sets its default probability

| | |
|---|---|
| Requirement | R9: When a request sets the stage of an opportunity and no probability, the probability becomes the default of that stage |
| Design technique | State transitions: each of the six stages is entered twice, once by a new opportunity and once from another stage |
| Type | Automated, API, `@critical` |
| Status | Runs in CI |

| Step | Expected result | Source |
|---|---|---|
| 1. For each stage, create an opportunity with that stage and no probability, and read it back | The stage is the one sent and the probability is its default | The table above |
| 2. For each stage, create an opportunity in the stage before it, send `PUT Opportunity/{id}` with only the new stage, and read it back. Prospecting is entered from Closed Lost. | 200, and as in step 1 | The table above; status 200 observed on 10.1.8 |

Step 2 is needed because the form in O3 sends the probability together with the stage. Only a request without a probability shows that EspoCRM itself sets it.

## O3: Close and reopen an opportunity in the UI

| | |
|---|---|
| Requirement | R10: When a Salesperson changes the stage in the UI, also to close or reopen the deal, the saved probability is the default of the new stage |
| Design technique | State transitions: one path of five changes through all six stages |
| Type | Automated, hybrid, `@critical` |
| Status | Runs in CI |

**Precondition:** an opportunity created through the API, assigned to Salesperson A, with the stage Prospecting and 10%. Salesperson A is logged in and opens it.

| Step: edit the opportunity, choose the stage and save | Kind of change | Expected probability |
|---|---|---|
| 1. Negotiation | An open deal moves on | 80 |
| 2. Closed Won | Close as won | 100 |
| 3. Proposal | Reopen a won deal | 50 |
| 4. Closed Lost | Close as lost | 0 |
| 5. Qualification | Reopen a lost deal | 20 |

**After each step:** "Saved" is shown (observed on 10.1.8), and the page shows the new stage and its probability. The page would also show values that were not saved, so `GET Opportunity/{id}` must then return the same two values (source: the table above).

**Why these changes:** they move an open deal on, close it as won and as lost, and reopen it from both. No stage comes up twice and all six probabilities differ, so a value left from an earlier step cannot pass.

**Not covered in the UI:** the other 25 changes, such as back to an earlier open stage, or from one closed stage to the other. O2 covers Closed Won to Closed Lost in the API. No test covers Closed Lost to Closed Won.

## O4: Probability limits

| | |
|---|---|
| Requirement | R11: Through the API, a new opportunity can have a probability from 0 to 100. Values outside are refused. |
| Design technique | Boundary values: -1, 0, 100 and 101 |
| Type | Automated, API |
| Status | Runs in CI |

**Source of the limits:** `min` and `max` of `probability` in the [opportunity definition in the source at 10.1.8](https://github.com/espocrm/espocrm/blob/10.1.8/application/Espo/Modules/Crm/Resources/metadata/entityDefs/Opportunity.json). The status codes were observed on 10.1.8.

**Data:** every request sends the stage Proposal. Its default is 50, so a sent value that EspoCRM ignored would be noticed.

| Step | Expected result |
|---|---|
| 1. Create an opportunity with the probability 0 and read it back | 200, and the probability is 0 |
| 2. Repeat step 1 with 100 | 200, and the probability is 100 |
| 3. Send `POST Opportunity` with the probability -1 | 400, and the answer names the field `probability` and the rule `min` |
| 4. Repeat step 3 with 101 | 400, and the answer names the field `probability` and the rule `max` |
