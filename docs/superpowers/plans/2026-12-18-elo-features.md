# ELO Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the four features the owner approved as drawn: ELO change per match, win chance before a match, Odveta of the last match from Domů, and a monthly table on Žebříček.

**Architecture:** Every number derives from the in-memory ranking (`loadRanking()` in `worker/services/list-leaderboard.ts`, cached by the newest `change` rowid). Each league's `computeRatings` already yields `deltas: Map<matchId, Map<playerId, rawDelta>>`; new read-model fields are computed from that cache and never stored. Three tracks run in parallel worktrees with disjoint files.

**Tech Stack:** Cloudflare Workers + D1 + Drizzle, Hono + zod (`validated()`), React + TanStack Router/Query, shadcn/ui + Tailwind v4 (light and dark), vitest, biome. Use **bun**, never node.

**Spec:** The approved drafts are the visual spec. Canvas: https://claude.ai/artifact/4Cfg1xHWyrZExqorzPUFUJ. Local source, readable as plain HTML: `/private/tmp/claude-501/s/172792014139/scratchpad/fotbalek-nove/project/*.dc.html`. Each artboard's markup gives layout, sizes and copy, and its `class Component extends DCLogic` block gives the data and rules. The owner accepted every open design question as drawn; those answers and the remaining rules are restated under Global Constraints.

## Global Constraints

- **Match the drafts.** Copy, order, spacing and sizes follow the artboards named per task. The drafts are light-only: give every colour a dark-mode counterpart from the app's palette.
  - Gain: green, e.g. `text-green-700 dark:text-green-400`.
  - Loss: red, e.g. `text-red-700 dark:text-red-400`.
  - Keep both subtle: small text, no fill.
- **Rounding, the same everywhere.**
  - A shown change is `Math.round(rawDelta)`, with a sign: "+16", or "−16" using U+2212. A 0 shows as "±0".
  - On the live finished screen, "after" is `Math.round(rating after the match)`, which equals the leaderboard figure when nothing was played since. "before" is `after − shownChange`.
- **One change per side.** Teammates always get the same delta, so the Zápasy list shows one change per side. A match not in any league's deltas (not finished, deleted) has `ratingChange: null`, and the UI shows nothing.
- **Win chance:**
  - `expected = 1 / (1 + 10 ** ((orangeAvg − blueAvg) / 400))`, using each side's average rating in the match's mode league. A player with no game in that league counts as `START_RATING`.
  - Show `pBlue = Math.round(100 * expected)` and `pOrange = 100 − pBlue`.
  - Export `winChance({ blue, orange }: { blue: number[]; orange: number[] }): number`, returning `expected` for blue, from `worker/domain/elo.ts`. The client imports it by relative path, as `src/lib/initials.ts` does.
- **Months.**
  - The month starts at 00:00 local time on the 1st, on the viewer's device. The client sends it as `since` (ms).
  - Nominative month names for the switch: Leden, Únor, Březen, Duben, Květen, Červen, Červenec, Srpen, Září, Říjen, Listopad, Prosinec.
  - Genitive for "od 1. …": ledna, února, března, dubna, května, června, července, srpna, září, října, listopadu, prosince.
- **TDD.** Server read models get route tests in `worker/routes/*.test.ts`. Pure helpers get unit tests; client tests use relative imports.
- **Checks.** `bun run typecheck`, `bun run lint` and `bun run test` pass before you report. Do not push, deploy or touch the remote database. Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A match edited or undone after it was shown:** its change must follow the new numbers, not keep stale ones. That comes for free from the cache key; test that editing a score changes `ratingChange`.
2. **A new player in Nový zápas, with no league games:** the chance uses 1000 and never shows NaN. Test `winChance` with empty-league players.
3. **The month view on the 1st at 00:05, before any match:** the empty state shows "V prosinci se zatím nehrálo." and the "Ukázat celkové pořadí" button. Test the endpoint with a `since` after the last match.
4. **Odveta of a 2 na 1 or 2 na 2:** the starting positions are the original match's starting positions (Obrana first in each side's id list). With "prohodit strany", the sides swap and each side keeps its own positions.
5. **A signed-out visitor on Domů:** no "Poslední zápas" card, because starting a match needs an account.

---

## Task 1 (Track A): ELO change per match, and the "Poslední zápas" card on Domů

**Drafts:**
- `Zapasy.dc.html`: list rows.
- `Zivy.dc.html` / `ZivyKonec.dc.html`: the finished state, with per-player rows "name · before → after · ±change".
- `ProfilZapasy.dc.html`: the profile's Poslední zápasy.
- `Main.dc.html`: the Domů card.
- `ZivyOdveta.dc.html`, `ZivyOdvetaProhozeno.dc.html`: where the two Odveta buttons lead.

**Files (owned):**
- new `worker/services/rating-changes.ts`;
- `worker/services/list-matches.ts`, `get-player-profile.ts`, `list-live-matches.ts` (finished payload only), `get-home.ts`;
- `src/features/matches/match-row.tsx` and its row helpers;
- `src/features/players/recent-matches.tsx`;
- the finished-state block in `src/features/live/live-page.tsx` (do not touch its header);
- `src/features/home/*`;
- tests: `worker/routes/read-models.test.ts`, `matches.test.ts`, `live.test.ts`, new unit tests.

**Interfaces produced:**
- `matchRatingChange({ ranking, match }): { blue: number; orange: number } | null` returns rounded per-side changes.
- `playerRatingChanges({ ranking, match }): { playerId: string; before: number; after: number; change: number }[] | null`.
- Payload fields:
  - `/api/matches` rows: `ratingChange: { blue, orange } | null`;
  - each `recent` item of the profile payload: `ratingChange: number | null`, the profile player's own change;
  - the live payload when `status === "finished"`: `ratingChanges: […] | null`, otherwise `null`;
  - `/api/home`: `lastMatch: { id, mode, playedAt, scoreBlue, scoreOrange, blue: Seat[], orange: Seat[], ratingChange } | null`. This is the most recent finished, non-deleted match that is not a tournament match. Seats are in starting-position order, Obrana first.

Items:
- [ ] **Server helpers and payload fields above.** Tests:
  - a 10:0 1 na 1 between two new players gives a blue change > 0 and orange = −blue;
  - editing the score changes `ratingChange`;
  - a live match's `ratingChanges` is null while it is live and filled once it is finished, with `after` equal to the leaderboard rating;
  - `lastMatch` skips tournament and deleted matches and is null with no finished match.
- [ ] **Zápasy row.** A small "+16" / "−16" just left of each side's score, as drawn.
- [ ] **Live finished state.** Per-player rows as drawn ("Transhonza 🫃👨‍🍼 1236 → 1252 +16"), under the "Vyhráli …" line, with the existing buttons kept: Odveta / Zpět na turnaj / Zpět na přehled / Vrátit gól.
- [ ] **Profile Poslední zápasy.** The player's change in each row, as drawn.
- [ ] **Domů "Poslední zápas" card.**
  - Shown only to a signed-in viewer, and only when no live or paused match is running.
  - It sits under the "Nový zápas" / "Zapsat výsledek" buttons.
  - It shows "před 12 min · 1 na 1" (reuse the app's relative-time formatter if one exists), then the two sides' lines with ±ELO and the score, reusing the Zápasy row.
  - Two outlined buttons: "Odveta" (same sides) and "Odveta, prohodit strany" (blue and orange swapped). Both start a live match through the existing `useStartLive`, with ids in starting-position order.
  - Test the helper that builds the two lineups, as a pure function with a unit test.

## Task 2 (Track B): Win chance

**Drafts:** `NovyZapas.dc.html` (the bar above "Začít zápas") and `Zivy.dc.html` (a small "Šance 64 % · 36 %" in the live header).

**Files (owned):**
- `worker/domain/elo.ts` (add `winChance`, and change nothing else);
- `worker/domain/elo.test.ts`;
- new `src/features/match-setup/win-chance-bar.tsx`;
- `src/features/match-setup/new-match-page.tsx`;
- the header area only of `src/features/live/live-page.tsx`, plus any new `src/features/live/live-chance.tsx`.

**Interfaces consumed:** `/api/leaderboard?mode=` rows give `{ playerId, rating }`. Use that existing query (key `["leaderboard", mode]` or whatever the leaderboard page uses; share the hook) to look up ratings.

Items:
- [ ] **`winChance`** with unit tests:
  - equal teams give 0.5;
  - a 1236-vs-1136 1 na 1 gives ≈ 0.64;
  - a 2 na 1 averages the pair;
  - unknown players count as 1000.
- [ ] **Nový zápas.**
  - Once every slot is filled, show the two-colour bar with "Modří 64 %" and "36 % Oranžoví", captioned "podle ELO · 1 na 1" (the chosen mode's label), above "Začít zápas", as drawn.
  - Hidden while any slot is empty.
  - It updates when players or mode change.
- [ ] **Live header.** While the match is live or paused, show the small "Šance 64 % · 36 %" as drawn, computed from the current league ratings, which the match isn't part of yet. Hidden once finished. It doesn't change with the score.

## Task 3 (Track C): Monthly table

**Drafts:** `Zebricek.dc.html` (Celkem), `ZebricekProsinec.dc.html` (the month), `ZebricekPrazdny.dc.html` (early month, empty).

**Files (owned):**
- new `worker/services/list-month-leaderboard.ts`;
- `worker/routes/read-models.ts`, adding one route;
- `src/features/leaderboard/*`;
- a new `src/lib/months.ts` with a unit test;
- tests: `worker/routes/read-models.test.ts` (a new describe block only).

**Interfaces produced:** `GET /api/leaderboard/month?mode=1v1&since=<ms>` returns `{ rows: { rank, playerId, name, initials, gain, won, lost, rating }[], matchCount, idle: string[] }`.
- `gain` is the rounded sum of the player's raw deltas over league matches with `playedAt >= since`.
- `won` and `lost` count the same matches.
- `rating` is the current rounded league rating.
- Rows are sorted by gain descending, then won descending, then name in Czech order.
- `idle` lists the names of league-ranked players with no match since `since`, in rank order.
- `matchCount` counts the league's matches since `since`.
- `since` is an integer between `Date.UTC(2020,0,1)` and now + 1 day; anything else returns 400.

Items:
- [ ] **Endpoint**, with tests:
  - the gains sum the deltas;
  - the sort and tie-breaks;
  - `idle`;
  - an empty month returns `rows: []` and `matchCount: 0`;
  - a bad `since` returns 400.
- [ ] **`months.ts`**: `monthStart(now: Date): number`, `monthName(date): string` (nominative, capitalised) and `monthGenitive(date): string`. Unit tests cover January and December.
- [ ] **Žebříček.**
  - A compact "Celkem | Prosinec" switch in the card header next to the title, as drawn. Default Celkem; not persisted.
  - Celkem is unchanged.
  - The month view uses:
    - the caption "Zisk ELO od 1. prosince · 34 zápasů 1 na 1", with "zápas/zápasy/zápasů" through the app's `plural` helper;
    - rows with rank, avatar, name, "9 V · 4 P", the gain in green or red, and the current rating muted ("1046 ELO" as drawn);
    - no form chips;
    - the muted line "Bez zápasu v prosinci: …" when `idle` isn't empty.
  - Empty state: "V prosinci se zatím nehrálo." with the outlined button "Ukázat celkové pořadí", which switches to Celkem. In that state the caption reads "Zisk ELO od 1. prosince · 1 na 1".
  - The league switch keeps working in both views.

## Task 4 (controller): merge, verify, ship

- [ ] Merge the tracks with `--no-ff`. Remove the worktrees and branches.
- [ ] Run typecheck, lint and test.
- [ ] Get a whole-branch review.
- [ ] Browser QA at 360 and 1280, light and dark, against the drafts.
- [ ] `bun run deploy`, then a production smoke test. Push main.
