---
name: test-audit
description: Audit an existing test suite for low-value checks, duplication, missed faults and excessive setup. Use for explicit test audits and scoped test cleanup. For ordinary feature work, fixes and reviews use focused-testing instead.
---

# Audit existing tests

Follow local testing rules. Read the sibling `focused-testing/SKILL.md` if installed. Use the requested scope and exclusions. A useful audit can leave every test in place.

- **Report** is the default. Inspect and verify without editing the user's checkout. Return findings and stop. Use separate copies for experiments.
- **Trim** applies only when the user asks for changes. Work in reviewable groups within the requested scope. Respect requests to approve a report before editing. Publication requires its own authorization.

## Find candidates in two passes

Record the starting commit and local changes. Check the repository docs and CI for commands, platforms and services. Compare tracked tests, shared data, snapshots and inherited cases with what actually runs. Run the original tests before editing. Record skipped, blocked and excluded areas.

1. **Inspect each area.** Look for copied setup, unused mocks, retired paths and checks that repeat the implementation. Trace each claim through the product code. Could a default, equal inputs, an empty log or an early return let a wrong result pass? For a limit, put a valid item beyond it. For a check that something happens only once, give it a second chance to happen.
2. **Compare across files.** Revisit untouched suites, shared fixtures and large snapshots. Find repeated setup and examples that differ only in data the decision ignores. Compare what each caller actually runs, replaces and checks. Keep distinct checks for scripts, migrations and platforms. Trim large inputs to the fields that affect the outcome. Keep snapshots when the full output matters. Mark any area you did not review.

## Decide by behavior

- **Delete** exact repeats under identical conditions, checks with no useful consequence and tests of retired behavior with no supported caller. Explain any accepted loss of a direct check.
- **Combine** variations of the same decision. Keep each meaningful input and expected result identifiable. Preserve order when it matters and check unaffected neighbors when changing state.
- **Simplify** setup around a valuable check. Exercise other users of shared helpers before narrowing their behavior.
- **Repair** a misleading check when the intended failure matters. Separate unrelated product defects and older gaps from losses caused by the cleanup.
- **Keep** distinct protection. Investigate uncertain cases. If evidence is unavailable, leave the check in place and record what would resolve the question.

Read [the verification procedure](references/verification.md) before making any cuts. Use it when a merge changes a condition that distinguished the original cases, when one layer replaces another, and for disputed or high-risk cuts. In report mode distinguish verified findings from proposals.

## Apply and review

Keep the removal and its replacement together. Keep product edits separate. Review every deleted file and every merged case. Obtain an independent review of the original and revised tests using the verification procedure. Restore useful checks and repeat affected comparisons. Run the required checks on clean product code. Inspect the full diff for unintended edits, unused support and tests that stopped running.

Return a short [audit report](references/report.md). Stop when the agreed scope is accounted for. Never optimize for lines saved or a number of deletions.
