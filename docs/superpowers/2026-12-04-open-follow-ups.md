# Open follow-ups after v1 (2026-12-04)

Final review verdict: ready to use. None of these block use.

## From the re-review
- R1: index 0003 makes the Zápasy list read every finished match; use a partial index on unfinished rows.
- R2: the 60 s ranking replay grows with history (~6 tab-hours of D1 budget a day at 1,000 matches); cache the ranking.
- R3: the live screen stops polling once a match is paused, so viewers never see it resume.
- R4: an old merge cannot be split once one of its moved rows was purged.
- R5: undoing a tournament change can restore a stale manual bracket order.
- R6: the sign-in hint inside the header menu is skipped by keyboard and screen readers.

## From the final review (minors)
1. The edit form rewrites fields the user did not touch.
2. After a 409 the edit form keeps its stale values.
4. A paused match cannot be cancelled without resuming it.
5. A match can be stuck at 10:x if the finish step never runs.
6. Paging by time alone can skip items (matches, history).
7. The "Turnaj" chip filters on the client; past 50 matches it shows an empty list.
8. The player picker is not usable from the keyboard or a screen reader.
9. Both "+1 gól" buttons have the same accessible name.
10. Removing a tournament entrant has no confirmation.
11. With a manual bracket order, a reseeding group edit is allowed after the bracket started.
12. The recovery history entry names the wrong actor; invite creation is not logged.
13. No length limits on player and tournament names.
14. The API lets a hidden player be seated in a new match.
15. Migration 0002 assumes `DROP TABLE match` cascades on D1 (true today; re-check before reusing the pattern).
16. Write routes have no Origin check and rely on SameSite=Lax; every worker under `*.baghouse.workers.dev` is same-site.
17. The streak badge is capped at five.
- `/sprava` says "0 passkeys" (Czech plural).
- `index.test.ts` health check timed out once under load (5 s default).
