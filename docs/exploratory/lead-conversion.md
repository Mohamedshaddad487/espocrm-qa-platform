# Exploratory charter: lead conversion

| | |
|---|---|
| Status | **Not executed** |
| Goal | Explore how a Salesperson turns a lead into an account, a contact and an opportunity, to learn whether the customer data arrives complete, correct and linked |
| Time box | 60 minutes, with the last 10 for the summary |
| Environment | A clean EspoCRM 10.1.8 instance (`npm run app:reset`), Chromium |
| Test data | Your own new leads: one with only a last name, and one with every field filled in |

C1 and C3 already cover the main path and missing permissions, and M4 covers a second attempt. See the [test cases](../test-cases/lead-conversion.md). Use the session for what they do not show.

## Areas to explore

- **Choice of records:** one, two, three or none of the record types.
- **Data carried over:** names, address, email, phone, source, amount, campaign, description, assigned User and teams.
- **The form:** required fields, unusual or long values, and changing the suggested values before converting.
- **Leaving the form:** **Cancel**, the Back button of the browser, and a reload.
- **Existing customers:** a lead whose account or contact is already in EspoCRM.
- **Roles:** what a Salesperson and a Sales Manager see and can do.
- **After the conversion:** the page of the lead, its **Converted To** panel, and the way from each new record to the others.
- **History:** meetings, calls, tasks and documents that belonged to the lead.

## Session

To be filled in by the tester. Report a defect in the [bug report format](../bug-report-format.md).

| | |
|---|---|
| Tester | |
| Date | |
| Time spent | |

### Notes

**Not executed.**

### Questions and ideas for new test cases

**Not executed.**

### Summary

**Not executed.**
