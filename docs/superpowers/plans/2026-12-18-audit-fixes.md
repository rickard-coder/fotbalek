# Audit Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix every bug and security finding from the 2026-12-18 audit, plus the agreed UX tweaks, without changing how the app looks beyond what is listed.

**Architecture:** Three independent tracks with disjoint file ownership, built in parallel git worktrees and merged into `main`: (1) match data rules + match forms + read-model privacy, (2) live matches + auth/platform security, (3) names, labels and small UX. Server rules live in `worker/domain` / `worker/services`; the client mirrors them only for hints, the server is the authority.

**Tech Stack:** Cloudflare Workers + D1 + Drizzle, Hono + zod (`validated()` → 400 "Neplatný požadavek."), better-auth (passkeys only), React + TanStack Router/Query, shadcn/ui + Tailwind v4, vitest (`@cloudflare/vitest-plugin`), biome. Use **bun**, never node/npm.

**Spec:** The audit reports `/private/tmp/claude-501/s/172792014139/scratchpad/audit/bugs.md` (bug ids B-M1…B-L8) and `/private/tmp/claude-501/s/172792014139/scratchpad/audit/security.md` (S-M1…S-L5, H1…H8), plus the controller's browser findings (QA-1…QA-4) and the user's decisions, all restated below. Read the report entries your track cites before coding them.

## Global Constraints

- Work only in your track's worktree and only on the files your track owns (listed per task). If you must touch another track's file, keep the hunk minimal and say so in your report.
- Do NOT push, deploy, or touch the remote database. Commit locally in your worktree. Commit messages describe the user-visible fix plainly and never spell out attack steps.
- TDD: every server rule gets a failing test first (route-level tests in `worker/routes/*.test.ts` or domain tests). Client pure helpers get unit tests; client tests importing shared code use relative imports (`../../lib/x`), not `@/`.
- All user-facing copy is Czech and matches the app's tone. Refusals use `throw new Refusal(status, message)`.
- `bun run typecheck`, `bun run lint`, and `bun run test` must all pass in your worktree before you report.
- Constants (put them next to the rule that uses them, exported if another file needs them):
  - `LOCK_MS` = 7 days (exists in `worker/domain/permissions.ts`)
  - `EARLIEST_PLAYED_AT = Date.UTC(2020, 0, 1)`
  - `FUTURE_SLACK_MS = 5 * 60 * 1000`
  - `MAX_DURATION_MINUTES = 180`
  - `REOPEN_MS = 10 * 60 * 1000` (taking back a winning goal)
  - `RECOVERY_INVITE_MS = 24 * 60 * 60 * 1000`; join invites keep 7 days
  - `MAX_OPEN_JOIN_INVITES = 5` per member
- Exact refusal copy:
  - member date older than the lock: 400 "Datum zápasu musí být v posledních 7 dnech."
  - future date: 400 "Datum zápasu nemůže být v budoucnosti."
  - date before 2020: 400 "Neplatné datum zápasu."
  - duration over the cap: 400 "Délka zápasu může být nejvýš 180 minut."
  - invalid/duplicate swap: the existing "Prohození pozic musí být při stavu, který v zápase nastal."
  - live control by an outsider: 403 "Živý zápas může řídit jen jeho hráč, kdo ho založil, nebo správce."
  - reopen too late or after later changes: 409 "Vítězný gól už nejde vrátit."
  - tournament match with a follow-up: 409 "Na tenhle zápas už v turnaji navazuje další."
  - too many open invites: 409 "Máš moc otevřených pozvánek. Nějakou nejdřív zruš."
  - rate limited: 429 "Moc požadavků najednou, zkus to za chvíli."

## Review Focus

1. A member logging last night's match at 23:50 local time when it's now 00:10: must be accepted (inside 7 days, not future). Test with a timestamp a few minutes old.
2. An admin fixing an old match (> 7 days): still allowed to edit and to set any date ≥ 2020 that is not in the future.
3. Emoji names (`Transhonza 🫃👨‍🍼`, ZWJ sequences) must survive name cleaning unchanged; only invisible/bidi/control characters go.
4. The deployed SPA must still load and switch theme with the new CSP (no inline script left; theme applied before first paint).
5. Passkey sign-in and the invite/recovery flow must still work after `disabledPaths`, rate limiting and the preview-by-POST change (run the existing auth tests and one manual flow).

---

## Task 1 (Track 1): Match data rules, match forms, read-model privacy

**Files (owned):**
- `worker/services/record-match.ts`, `worker/services/edit-match.ts`, `worker/services/swap-roles.ts`, `worker/services/list-matches.ts`, `worker/services/list-history.ts`, `worker/services/list-live-matches.ts`, `worker/services/get-tournament.ts`, `worker/services/load-finished-matches.ts`, `worker/services/older-than.ts`
- `worker/domain/elo.ts`, `worker/domain/role-swaps.ts`, `worker/domain/permissions.ts`, new `worker/domain/played-at.ts`
- tournament/players/history route input schemas in `worker/services/*` for H8 (not invites/auth/live)
- `src/features/matches/when-fields.tsx`, `record-result-page.tsx`, `edit-match-form.tsx`, `role-swap-row.tsx`, `score-stepper.tsx`, `src/lib/format.ts`, `src/lib/permissions.ts`, plus client files that read `createdBy`
- tests: `worker/routes/matches.test.ts`, `worker/routes/live.test.ts` (swap toggle only), `worker/domain/*.test.ts`, new client unit tests

**Interfaces produced:**
- `checkPlayedAt({ playedAt, now, admin }: { playedAt: number; now: number; admin: boolean }): void` in `worker/domain/played-at.ts`. Throws the refusals above.
- Public match, live and tournament payloads replace `createdBy: string` with `mine: boolean` (true when the signed-in viewer created it). Track 2's live page reads `mine` through `src/lib/permissions.ts`, so keep the helper names and change only their inputs.

Items:
- [ ] **Dates (B-M3, B-L4, S-M1, S-M2).** In `recordMatch` and `editMatch` (only when `playedAt` is sent), call `checkPlayedAt`: always ≥ `EARLIEST_PLAYED_AT` and ≤ `now + FUTURE_SLACK_MS`; non-admins also ≥ `now − LOCK_MS`. `durationMinutes` gets `.max(MAX_DURATION_MINUTES)`. Tests: a member gets 400 for 8 days ago, 1 day ahead, and `9e15`. A member succeeds 3 minutes ago. An admin succeeds 30 days ago. Duration 181 gets 400.
- [ ] **Date field limits.** `when-fields.tsx` sets `max` to the current local minute, and `min` to now − 7 days for members, or 2020-01-01 for an admin. The record page sends `playedAt` = the moment of submit when the user didn't touch the date, keeping real seconds (B-L1 part 2).
- [ ] **Date display can't crash.** In `src/lib/format.ts` (and every formatter the security report lists for S-M2), a non-finite or out-of-range timestamp formats as "—" instead of throwing. Add a unit test.
- [ ] **Same-time order (B-L1).** Order by `playedAt`, then `createdAt`, then `id`, both in `inPlayOrder` (`worker/domain/elo.ts`) and in the matches list query; the list goes newest first. Keep `/api/matches` pagination exact by adding the `createdAt` to the cursor. Test: 3 matches with an identical `playedAt` are rated and listed in entry order.
- [ ] **Role swaps (B-L3, S-M3).**
  - A swap point is valid only if each score is ≤ that side's final score and both scores are < `GOAL`. A swap at or after the end is refused.
  - Duplicate `(side, scoreBlue, scoreOrange)` entries are refused, and zod caps the array at `.max(4 * GOAL)`.
  - Live `swap-roles`: swapping the same side again at the same score removes the earlier swap instead of appending.
  - `role-swap-row.tsx` caps the winner's stepper at `GOAL − 1`.
  - Tests:
    - in a 10:5 match, swaps at 10:0, 10:5 and 9:6 are refused, and one at 9:5 is accepted;
    - a duplicate is refused;
    - a live double swap at the same score leaves 0 swaps.
- [ ] **History load (S-M3).** `listHistory` stops selecting full `before`/`after` snapshots for every row: select only the columns or `json_extract` fields the summary and `canUndo` need. Hide `entity = 'account'` changes from signed-out viewers. Test: a signed-out viewer sees no account events; a signed-in viewer still does.
- [ ] **"upraveno" (B-L5).** Count only update changes that were not reverted. Test: record → edit → undo the edit gives `edited: false`.
- [ ] **Deleted tournament (B-L2).**
  - `editMatch` treats a soft-deleted tournament as no tournament: a lineup change doesn't re-place the match and clears its tournament placement.
  - The edit form's Turnaj select shows "Bez turnaje" when the tournament isn't in the list.
  - Test: delete a tournament, then change a player in one of its matches → 200.
- [ ] **No raw user ids in public payloads (H5).** Swap `createdBy` for `mine` (computed from the session) in `/api/matches`, `/api/live`, `/api/tournaments/:id`, and anywhere else the payload is public. Update `src/lib/permissions.ts` and its callers. Tests: a signed-out viewer gets `mine: false` and no `createdBy` key; the creator gets `mine: true`.
- [ ] **Input bounds (H8) for match, player, tournament and history inputs (not live, auth or invites):**
  - id strings `.max(64)`;
  - names before cleaning `.max(200)`;
  - lineup arrays `.max(2)`;
  - entrant arrays `.max(64)`;
  - `before`/`beforeId` bounded.

  Test: an oversized array returns 400.
- [ ] **Typeable score (user request).**
  - In `ScoreStepper`, the number becomes `<input inputMode="numeric" pattern="[0-9]*">` styled like today's number.
  - Focus selects all. It accepts integers 0–10. Empty or invalid input restores the last valid value on blur.
  - −/+ stay. This applies on Zapsat výsledek and Upravit zápas, not the live screen.
  - Pure helper `parseScore(text: string): number | null` with a unit test: "7" gives 7, "10" gives 10, "11", "" and "a" give null.
- [ ] **Upravit zápas navigates to /zapasy after a successful save**, like Zapsat výsledek.
- [ ] Commit per item group. Run all checks.

## Task 2 (Track 2): Live matches + auth/platform security

**Files (owned):**
- `worker/routes/live.ts`, `worker/services/undo-goal.ts`, `worker/services/score-goal.ts`, `worker/services/finish-won-match.ts`, `worker/services/resume-match.ts`, `worker/services/pause-match.ts`
- `src/features/live/*`, `src/features/home/paused-list.tsx`
- `worker/auth/*`, `worker/index.ts`, `worker/env.ts`, `wrangler.jsonc`, `vitest.config.ts`, `worker/jobs/purge-deleted.ts`
- `worker/routes/invites.ts`, `worker/services/create-invite.ts`, `worker/services/redeem-invite.ts`, `worker/routes/admin.ts`, `worker/routes/me.ts`
- `src/features/auth/*`, `src/features/admin/*`, the account page (`/ucet`)
- `index.html`, new `public/theme.js`, new `public/_headers`
- tests: `worker/routes/live.test.ts` (not the swap-toggle test), `worker/auth/*.test.ts`, `worker/routes/permissions.test.ts`, `worker/index.test.ts`

**Interfaces consumed:** Track 1's `mine` flag replaces `createdBy` in the live payload; use the `src/lib/permissions.ts` helpers, not the raw field.

Items:
- [ ] **Take back a winning goal (B-M2, QA-1).** `POST /api/live/:id/undo-goal` also works on a match that:
  - is `finished`;
  - was finished by live scoring (non-empty goal log);
  - finished less than `REOPEN_MS` ago;
  - has nothing changed since the finish.

  What it does:
  - removes the last goal, sets the status back to `live` and opens a new segment;
  - records a change row, so ratings and the history move;
  - for a tournament match, refuses with the follow-up message if any later match exists in that tournament.

  Otherwise it returns the reopen refusal. The live page's finished state shows "Vrátit gól" (secondary) while the window is open.

  Tests:
  - reopen works within 10 minutes and the ratings update;
  - after 10 minutes → 409;
  - after an edit → 409.
- [ ] **Resume from Domů (B-M1).** The paused list's resume `onSuccess` writes the returned match with `setQueryData(["live", match.id], match)` before navigating.
- [ ] **Tournament match on the live screen (QA-2).** When the live match belongs to a tournament:
  - the payload carries `{ tournament: { id, name } | null }`;
  - the title area shows the tournament name, linked to it;
  - the finished state offers "Zpět na turnaj" (primary) and "Zpět na přehled", with no "Odveta".
- [ ] **Who may control a live match (S-L2).**
  - Goal, remove-goal, undo-goal, swap-roles, pause and resume require a player in the match, its creator, or an admin. It's the same rule as cancel; share one helper.
  - The client shows signed-in outsiders the read-only view.
  - Tests: an outsider gets 403 on goal and on swap; a player succeeds.
- [ ] **Live clock (QA-4).** Elapsed time of 1 hour or more shows as `h:mm:ss`. Pure helper with a unit test: 3725 s gives "1:02:05" and 125 s gives "2:05".
- [ ] **Rate limiting (S-L1).**
  - Add Workers Rate Limiting bindings in `wrangler.jsonc`:
    - `AUTH_LIMITER`: `simple: { limit: 30, period: 60 }`, for `/api/auth/*` and `/api/invites/*`;
    - `WRITE_LIMITER`: `{ limit: 120, period: 60 }`, for non-GET `/api/*`.
  - A Hono middleware keys on `cf-connecting-ip` (fallback "unknown") and returns 429 with the copy above. It no-ops when a binding is absent; the tests may configure one.
  - better-auth: `advanced.ipAddress.ipAddressHeaders: ["cf-connecting-ip"]`, and set its own `rateLimit.enabled: false` explicitly.
  - The daily cron also deletes expired `verification` rows.
  - Tests: the middleware returns 429 once a fake limiter says no; the purge deletes only expired verification rows.
- [ ] **Unused auth endpoints (S-L5).**
  - Set better-auth `disabledPaths` for every endpoint the client and the invite plugin don't call. Derive the used set from `src/` and `worker/auth/`; keep get-session, sign-out, the passkey ones, revoke-other-sessions and the invite plugin.
  - Test: `/api/auth/update-user` and `/api/auth/sign-up/email` return 404.
- [ ] **Passkeys require user verification (H2)**, at both registration and authentication.
- [ ] **"Odhlásit ostatní zařízení" (H3).** A button on the account page calls better-auth's revoke-other-sessions and shows a toast "Ostatní zařízení jsou odhlášená."
- [ ] **Security headers (H1).**
  - Hono `secureHeaders()` on `/api/*`.
  - Move the inline theme script from `index.html` to `public/theme.js`, loaded synchronously in `<head>` so the theme still applies before first paint.
  - `public/_headers` for `/*`:
    - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'`
    - `X-Content-Type-Options: nosniff`
    - `Referrer-Policy: same-origin`
    - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
    - `X-Frame-Options: DENY`
  - Verify with `bun run build` and then `bunx wrangler dev` on the build: the SPA loads with no CSP violations in the console. Fix the policy, not the app, if a legitimate source is blocked, and report what you changed.
- [ ] **Setup token (H4).**
  - `SETUP_TOKEN` becomes optional in `worker/env.ts`.
  - With an admin present, previewing or using the setup token answers exactly like an unknown token (404, same body).
  - Test that the 409 oracle is gone.
- [ ] **Invites (S-L4, H6).**
  - Recovery invites expire after 24 h.
  - A member may have at most 5 open join invites.
  - `GET /api/invites` lists open invites (unused, unexpired): the admin sees all, with creator, kind, target and expiry; a member sees their own.
  - `DELETE /api/invites/:id` revokes one (sets `expires_at` = now); allowed for its creator or the admin.
  - The invite preview moves from `GET /api/invites/:token` to `POST /api/invites/preview` with `{ token }`; update the invite page.
  - UI:
    - an "Otevřené pozvánky" card in Správa (admin), with a "Zrušit" button per invite;
    - the same card for a member's own invites on the account page;
    - follow existing card patterns.
  - Tests:
    - recovery expiry is 24 h;
    - the 6th open invite → 409;
    - a member can't revoke another member's invite;
    - the list scope per role;
    - preview by POST works and `GET /api/invites/:token` is gone.
- [ ] **Bounds (H8) for auth and invite inputs**: token, playerId, `newPlayerName` before cleaning `.max(200)`.
- [ ] **Break-glass doc (H7).** Add `docs/break-glass.md`: how the owner regains admin with `bunx wrangler d1 execute fotbalek --remote` (insert an `invite` row with `kind = 'recovery'`, `user_id` and `created_by` = the admin id, `id` = base64url SHA-256 of a fresh random base64url token, `expires_at` in the future, then open `/pozvanka/<token>`). Placeholders only, no secrets.
- [ ] Commit per item group. Run all checks.

## Task 3 (Track 3): Names, labels, small UX

**Files (owned):**
- `worker/domain/name-key.ts`, `worker/services/check-player-name.ts`, `worker/domain/entrant-label.ts`, `worker/history/describe-match.ts`, `src/lib/first-names.ts`
- `src/features/players/profile-page.tsx`, `elo-chart.tsx`, `recent-matches.tsx`, `edit-player-form.tsx`
- the Zápasy page filter (`src/features/matches/*` list page and filter only; not the forms Track 1 owns)
- `src/features/tournaments/tournament-page.tsx` and the bracket/schedule components
- new `src/components/sign-in-prompt.tsx` and the signed-out branches of pages that show "…se přihlas." (one-line swaps; Track 1 and 2 own the rest of those files)
- tests in `worker/domain/*.test.ts`, `worker/routes/players.test.ts`, `worker/history/*.test.ts`, client unit tests

Items:
- [ ] **Look-alike names (S-L3).**
  - `cleanName` removes `\p{Cc}` and every `\p{Cf}` except U+200D (ZWJ). A ZWJ is kept only between two `\p{Extended_Pictographic}` characters (a U+FE0F may sit in between).
  - `checkPlayerName` also refuses a name whose look-alike key equals any other visible player's: the key is NFKC, all `\p{Cf}` removed, `toLocaleLowerCase("cs")`. Compare in JS against all visible players, excluding the player being renamed. The stored `name_key` and its unique index stay as they are; no migration.
  - Tests:
    - "Eva​", "‮avE", "Eva\u0000" and fullwidth "Ｅｖａ" are refused when "Eva" exists;
    - "Transhonza 🫃👨‍🍼" stays byte-for-byte the same;
    - "Tereza" and "Terezá" are both allowed (diacritics still matter).
- [ ] **Same first names (B-L7).**
  - Shared helper `shortNames(fullNames: string[]): string[]`: each name becomes its first word. Where that first word repeats in the list, it becomes the first word plus the first letter of the second word and a dot, or the full name if there is no second word.
  - Use it for tournament labels (1 na 1 entrants show the full name), history summaries and the client "Vyhráli …" line. The client imports it from `worker/domain` like `initials` does.
  - Tests: ["Honza Novák", "Honza Martinek", "Eva"] gives ["Honza N.", "Honza M.", "Eva"].
- [ ] **History pair order (QA-3).** History summaries list a two-player side with Obrana first when roles are known, matching the live screen.
- [ ] **Grammar (B-L6).** "poslední zápas" / "poslední N zápasy" / "posledních N zápasů" on the profile and in the ELO chart label. Test via the plural helper.
- [ ] **Rename + merge (B-L8).** Run the step that can be refused first, so a refusal leaves nothing half-done. After any success, invalidate all queries. Show "Jméno uloženo, sloučení se nepovedlo: …" if a partial result is still possible.
- [ ] **Zápasy filter.** The chips (Vše / 1 na 1 / 2 na 2 / 2 na 1 / Turnaj) sit on one row that scrolls sideways, with no wrap and no visible scrollbar, at 360 px.
- [ ] **Tournament page.**
  - "Zbývá hrát" comes before "Odehrané".
  - A bye in the bracket renders as one compact line ("1 Tereza · volný los") instead of a two-row card.
  - Check at 360 px.
- [ ] **Sign-in prompt.** `SignInPrompt({ text }: { text: string })`: the text plus a "Přihlásit" button going where the header's Přihlásit goes. Replace every signed-out "…se přihlas." paragraph with it.
- [ ] **Profile recent matches.** Names wrap to two lines instead of truncating.
- [ ] Commit per item group. Run all checks.

## Task 4 (controller): merge, verify, ship

- [ ] Merge the tracks into `main` with `--no-ff`, resolve conflicts, and remove the worktrees and branches (so biome and vitest don't scan them).
- [ ] Run typecheck, lint and test on `main`.
- [ ] Dispatch one whole-branch reviewer on the merged diff.
- [ ] Browser QA at 360 and 1280, light and dark. Cover:
  - live: reopen the winning goal, tournament finish, outsider read-only;
  - the typeable score;
  - the date limits;
  - invites;
  - "Odhlásit ostatní zařízení";
  - CSP on a production-like build.
- [ ] Deploy with `bun run deploy`, then `bunx wrangler secret delete SETUP_TOKEN`, then a production smoke test.
- [ ] Only after the deploy: commit this plan and push `main`.
