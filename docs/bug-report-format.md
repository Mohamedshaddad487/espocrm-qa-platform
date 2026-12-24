# Bug report format

Use this for every defect found in EspoCRM, by a test or by a person. One report describes one defect.

**Before you report**

- Reproduce the defect by hand on a clean instance (`npm run app:reset`).
- Name the source of the expected result: the EspoCRM docs, the source at tag 10.1.8, or behaviour observed elsewhere in the application. Without a source it is a question, not a defect.
- Remove passwords, tokens, local paths and personal data from the text and the evidence. Traces and local reports can contain them.
- Send the report to the repository owner in private first. Publish it only after the owner has approved that, and never publish a security issue. See [known defects](test-plan.md#known-defects).

## Template

Copy this and replace everything in angle brackets.

```markdown
# <Short title: what goes wrong, and where>

| | |
|---|---|
| Found by | <test case ID, or exploratory session> |
| Date | <YYYY-MM-DD> |
| Severity | <Critical, High, Medium or Low> |

## Environment

- EspoCRM: <version and image tag>
- Database: <version and image tag>
- Browser: <name and version, or "API only">
- User: <type and role>
- Settings changed from the default: <list, or "none">

## Steps to reproduce

Precondition: <records and rights that must exist>

1. <One action per step, with the exact data>
2. <...>

Reproduced: <number of times> of <number of attempts>

## Expected result

<What should happen>

Source: <link to the docs or the source at the tested version, or where it was observed>

## Actual result

<What happens instead, with the exact message or status code>

## Evidence

<Screenshot, API request and answer, or trace>
```

## Severity

| Severity | Meaning |
|---|---|
| Critical | Data is lost or exposed, or the application cannot be used |
| High | A main task fails or saves wrong data, and there is no reasonable way around it |
| Medium | A task fails, but there is a way around it |
| Low | A small problem that stops no task, such as a wrong label |
