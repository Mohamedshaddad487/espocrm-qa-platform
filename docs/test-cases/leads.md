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
