# Verify a proposed cut

Give a fresh reviewer the starting revision, requested scope, exclusions and change. Have them inspect the requirements and code before reading the author's findings. Use a separate session or an independent engineer where available and authorized. If unavailable, mark independent review pending. Do not claim it happened.

## Challenge the change

For each deleted file, account for every behavior. For a retired path, check that no supported caller remains. For an exact repeat, compare inputs, setup and assertions. An accepted loss of a trivial direct check needs a reason. Do not invent a replacement.

For each merged case, compare the old and new inputs, defaults and expected results. Watch for values that used to vary independently but now always appear together. If a distinguishing condition changes, try a fault that affects only that condition. For example, make an optional field required when another field is absent. If you cannot run the comparison, keep the original condition.

Compare both suites for each distinct risk. Consider access, saved data, retries, sync, upgrades, dates and platform differences. Check for missed duplication as well as lost protection.

1. Run the original and proposed tests on the same correct product revision in isolated copies. Preserve local work. Separate or disable shared build caches. Use disposable test data. Confirm both versions actually run the intended tests.
2. Make the same temporary mistake in each copy. Choose one that distinguishes the cases. For example, omit a zero offset while preserving other offsets. A general crash cannot prove the claim.
3. Run both sets of tests. Record the case that fails and why. An unrelated exception, compile error or unavailable service is inconclusive.

| Original catches fault | Revised catches fault | Decision                                                                       |
| ---------------------- | --------------------- | ------------------------------------------------------------------------------ |
| Yes                    | Yes                   | Evidence for this fault only. Check other distinct risks.                      |
| Yes                    | No                    | Restore the smallest effective check and repeat.                               |
| No                     | Yes                   | Confirm the new check protects required behavior.                              |
| No                     | No                    | Check the setup or record an earlier gap. This does not establish duplication. |

4. Discard the temporary fault and rerun on clean code. Do not commit altered product code or experiments. Keep disputed checks if the comparison cannot be completed.
5. Compare the review with the author's findings. Resolve disagreements with evidence. Check required platforms, skipped tests and support files before recommending a merge.
