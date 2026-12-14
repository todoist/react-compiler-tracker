---
name: focused-testing
description: Keep test changes small and useful during feature work, bug fixes, refactors, and test reviews. Use before adding or changing tests. Reuse sufficient coverage unchanged, consolidate overlap, and add checks only for important behavior within the task.
---

# Focused Testing

Use the least test code needed to protect the requested behavior. A changed function or file does not need a new test of its own. Follow repository checks without inventing targets for test count, test lines, or coverage.

## Choose before editing

Read the requirement, the decision in production code and the nearest tests. Identify the result a user, caller or operator relies on. Search for that result in shared tests and callers. Check what actually runs on the affected platform and what the setup replaces.

- **Already covered:** run the existing test unchanged. Do not strengthen it merely because you can.
- **Changed scenario:** update the existing case or test table. Preserve cases that still protect supported behavior.
- **Missing important behavior:** extend the nearest suitable test. Add a separate test only when the outcome or setup needs one.
- **Removed or migrated behavior:** trace remaining callers, including upgrades, scripts and offline tools. Retire obsolete cases and their unused setup with the change. Keep a check against an unwanted effect when its absence is still a requirement.
- **Refactor or cleanup:** preserve useful coverage and remove overlap. Do not turn cleanup into a coverage expansion. Report other possible gaps in the task response.

Before adding an assertion, case, fixture, or helper, name the important fault within this task that the existing tests would miss. A different input value, error reason, or test layer alone is not a new fault. If it is already caught, reuse that coverage unchanged.

## Consolidate overlapping checks

Before combining cases, ask which mistake each case can catch on its own. Compare what is present, missing or left to a default. A shared setup that supplies every option can hide a new dependency on an optional value. Keep the smallest input that exposes each distinct mistake.

Test variations where the decision is made. At other layers, cover distinct risks such as a missing request field, a platform difference or recovery after a lost response. Check that the proposed replacement exercises the same important condition before removing a case.

Follow local conventions without copying excessive setup. Prefer a named table row for variations with the same setup and action. Supply only the data that matters. Reuse a helper when it makes each case easier to read. Keep unrelated scenarios separate.

Preserve differences such as zero versus missing, order, changed versus unaffected records and failure before versus after a write. Remove repeated checks and unused setup. Check other users of a shared test double before narrowing its behavior.

During cleanup, consolidate before strengthening tests. Change a retained test only as needed to preserve important behavior. Do not replace deleted tests with optional coverage. If the test code grows, check which additions can be left out before calling the cleanup complete.

## Check meaningful results

Derive expected values from requirements, worked examples, or checked fixtures. Do not compute them with the code being tested or copy its output without checking it.

Choose inputs that make mistakes visible. Different IDs expose field swaps. Set the initial state so a missing update would fail. For a negative check, prove the relevant action ran. If a warning must omit a token, check both the warning and the absence of the token.

Assert results callers depend on. An external request's contents can be a real contract. Private helper calls, internal call order, and intermediate objects usually are not. Avoid exact error wording unless callers depend on it. Tests should survive internal changes that preserve behavior.

Avoid checks only for source text, compiler guarantees, framework mechanics, simple getters, or forwarding calls. Check the meaningful result that depends on them. A documented protocol value or default can itself be a contract.

Use real local components when setup is small and reliable. Replace slow or external dependencies only where necessary. Avoid layers of mocks that mostly verify themselves. Follow stricter repository-specific testing rules, including any ban on mocking frameworks. Keep test-only helpers out of production APIs.

## Verify and stop

For bug fixes, show that the new or changed test fails for the original bug and passes with the fix, where practical. For other important new checks, identify the wrong result that would fail the test. If uncertain, try that fault in an isolated copy with separate build caches, then rerun on clean code. Do not add mutation tools or a new test framework for this process.

If a small task needs large unrelated fixtures, brittle timing, or expensive infrastructure to add a test, use the closest useful existing check, dry run, or temporary script. State any important gap.

Run relevant tests and required repository checks. Review the whole test diff, including setup. Fewer test names alone do not mean less test code. Remove temporary files and unused support. Do not weaken assertions or delete failing tests to reduce the diff. Stop once the requested behavior has useful coverage. Keep the report short and put optional follow-up findings in the task response.
