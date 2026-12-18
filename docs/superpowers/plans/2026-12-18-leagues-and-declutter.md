# Ligy + čistší obrazovky Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One ranking + ELO per match type (1 na 1, 2 na 2, 2 na 1), and match screens that show only players and goals, with everything else under a ⋯ menu or a "Další možnosti" fold.

**Architecture:** Ratings stay derived in memory from finished matches; `loadRanking` now builds three leagues by filtering on `mode`, and the league-scoped read endpoints take `?mode=` (default `2v2`). The client remembers the picked league in `localStorage`. Part 2 is UI only: shared `PageTitle`, `ActionsMenu`, `MoreOptions` components, applied to Nový zápas, Zapsat výsledek, Upravit zápas and Živý zápas.

**Tech Stack:** Cloudflare Workers + D1 + Drizzle, Hono + zod (`validated`), React + TanStack Router/Query, shadcn/ui (Radix), Tailwind, vitest (`@cloudflare/vitest-plugin`), biome. Use `bun`, never `node`.

**Spec:** `docs/superpowers/specs/2026-12-18-leagues-and-declutter-design.md` (read it first). Approved drafts: https://claude.ai/artifact/VyZctHo9NYXRGNCkRRcDLv

## Global Constraints

- UI copy is Czech, exactly as written in the spec and below. Code, comments, commits in English.
- League order everywhere: **1 na 1 · 2 na 2 · 2 na 1** (`MATCH_MODES`). Default league `2v2`.
- ELO formula unchanged (START 1000, K 32, margin factor, team average). 2 na 1 uses it as is.
- No DB migration. No new dependencies.
- Checks before every commit: `bun run typecheck`, `bun run lint`, `bun run test` all green.
- Work only in your own worktree/branch; commit after each task with a conventional message ending in `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 360 px wide screens must not overflow horizontally; dark mode must keep working.
- Part 1 owns: `worker/**`, `src/lib/api-types.ts`, `src/lib/league.ts`, `src/features/match-setup/mode-toggle.tsx`, `src/features/{home,leaderboard,elo,players}/**`. Part 2 owns: `src/components/{page-title,actions-menu,more-options}.tsx`, `src/features/match-setup/{new-match-page,team-slots}.tsx`, `src/features/matches/**`, `src/features/live/**`, `src/lib/lead-line*`. Do not edit the other part's files.

## Review Focus

1. A player with no match in the picked league opens their profile → empty state "Zatím žádný zápas 2 na 1." with no ELO/percent tiles, recent matches still listed (Task 1 route test + Task 3).
2. `?mode=3v3` on any league endpoint → 400 `{ message: "Neplatný požadavek." }`; no param → 2v2 (Task 1 route test).
3. Garbage in `localStorage` (`"xyz"`, missing) → league `2v2` (Task 2 unit test).
4. An invalid field hidden in "Další možnosti" (date cleared, swap out of order) → the fold is open and shows the error, so the disabled submit has a visible reason (Task 5 unit test of `mustOpenOptions` + Playwright).
5. "Zrušit zápas…" / "Smazat zápas…" picked from the ⋯ menu → confirm dialog opens, and after closing it the page still takes clicks (Radix dropdown→dialog pointer-events) (Tasks 5–6 manual Playwright check).

---

## Part 1 — Ligy

### Task 1: Per-league ranking in the worker

**Files:**
- Modify: `worker/services/list-leaderboard.ts`, `worker/services/get-home.ts`, `worker/services/list-elo-history.ts`, `worker/services/get-player-profile.ts`, `worker/services/list-position-elo.ts`, `worker/routes/read-models.ts`, `worker/domain/player-stats.ts` (+ its test)
- Test: `worker/routes/read-models.test.ts`, `worker/domain/elo.test.ts`

**Interfaces:**
- Produces:
  - `leagueInput = z.object({ mode: z.enum(match.mode.enumValues).default("2v2") })` exported from `list-leaderboard.ts`.
  - `loadRanking({ db })` → `{ players, visible, matches, leagues: Record<MatchMode, League> }` where `League = { matches: PositionedMatch[]; ratings; deltas; rows: Row[] }` (rows = today's `rankPlayers` output for that league).
  - `GET /api/leaderboard?mode=` → `{ rows: Row[]; matchCount: number }`.
  - `GET /api/home?mode=` → `{ leaderboard: Row[] /* top 5 */; playerCount: number /* rows.length */; matchCount: number }`.
  - `GET /api/elo-history?mode=` → same shape as today, from that league.
  - `GET /api/players/:id/profile?mode=` → today's fields computed from the league's matches, plus `mode` and `leagueSize: number` (rows.length); `handicap` removed; `recent` still from all matches.
  - `GET /api/elo-positions` unchanged in shape; computed from `leagues["2v2"].matches`.
- `isRanked` and `handicapRecord` are deleted (with their tests).

- [ ] **Step 1: Write failing tests.** In `elo.test.ts`: `it("rates one player against a pair by the pair's average")` — 2v1 match solo `a` (1000) beats `b`,`c` 10:0 → `a` gains exactly what `b` and `c` each lose, and the gain equals `K * ln(11) * (1 - 1/(1+10^0))`. In `read-models.test.ts` rewrite the `2 na 1` describe and add `describe("leagues")`:
  - `/api/leaderboard` (no param) equals `/api/leaderboard?mode=2v2` and its rows contain only 2v2 players (Tereza's 1v1-only game does not move her 2v2 rating: her 2v2 rating equals `computeRatings` over the 2v2 matches alone).
  - `?mode=1v1` rows = Tereza, Ondra only; `matchCount` 1.
  - recording a 2v1 match puts solo and both pair players in `?mode=2v1` rows and leaves `?mode=2v2` rows unchanged.
  - `?mode=3v3` on `/api/leaderboard`, `/api/home`, `/api/elo-history`, `/api/players/:id/profile` → 400 `{ message: "Neplatný požadavek." }`.
  - profile `?mode=1v1` for a 2v2-only player → `{ rank: null, played: 0, rating: 1000, leagueSize: 2 }` and `recent` non-empty.
  - home `playerCount` equals the league's row count (update the existing `playerCount: 7` expectations).
- [ ] **Step 2:** `bun run test worker/routes/read-models.test.ts worker/domain/elo.test.ts` → the new tests FAIL.
- [ ] **Step 3: Implement.** Build the three leagues in `readRanking` (one cache entry, same `change`-rowid versioning). Thread `mode` from `c.req.valid("query")` through each route with `validated({ target: "query", schema: leagueInput })`. `getPlayerProfile({ db, id, mode })` uses `leagues[mode]` for `playerStats`, `rank`, `rating`, `leagueSize`, `positions` (`positionStats` already returns null outside 2v2).
- [ ] **Step 4:** full `bun run test`, `bun run typecheck` (the client will break on `rows` — fix `src/lib/api-types.ts`: `LeaderboardRow = LeaderboardData["rows"][number]` with `LeaderboardData = InferResponseType<typeof api.api.leaderboard.$get, 200>`; leave other client errors to Task 2/3 only if they're in files Part 1 owns, else fix minimally), `bun run lint`.
- [ ] **Step 5:** commit `feat: rank each match type as its own league`.

### Task 2: League switch on Domů and Žebříček

**Files:**
- Create: `src/lib/league.ts`, `src/lib/league.test.ts`
- Modify: `src/features/match-setup/mode-toggle.tsx`, `src/features/home/home-page.tsx`, `src/features/leaderboard/leaderboard-page.tsx`

**Interfaces:**
- Produces: `parseLeague(stored: string | null): Mode` (unknown → `"2v2"`), `useLeague(): [Mode, (mode: Mode) => void]` (storage key `"league"`, same tab updates every mounted user, e.g. via `useSyncExternalStore` + a custom event), `leagueCaption({ mode, matchCount }): string` → `"Jen ze zápasů 2 na 2 · 41 zápasů"`, count word via `plural` (one `zápas`, few `zápasy`, many `zápasů`).
- `ModeToggle` gains optional `label?: string` → `role="group" aria-label={label}` on its wrapper.

- [ ] **Step 1: Failing tests** in `league.test.ts`: `parseLeague("1v1") === "1v1"`, `parseLeague("xyz") === "2v2"`, `parseLeague(null) === "2v2"`; `leagueCaption({ mode: "2v2", matchCount: 41 }) === "Jen ze zápasů 2 na 2 · 41 zápasů"`, `matchCount: 1` → `"… · 1 zápas"`, `3` → `"… · 3 zápasy"`.
- [ ] **Step 2:** run, FAIL. **Step 3:** implement.
- [ ] **Step 4: Wire the UI.** Domů Žebříček card: header unchanged ("podle ELO · N hráčů" from the league's `playerCount`), then `ModeToggle label="Liga" modes={MATCH_MODES}` and the muted caption (`text-xs text-muted-foreground`), inside the card's padded header, as in the drafts. Query key `["home", mode]`. Empty league: "Zatím nikdo neodehrál zápas 2 na 1." `/zebricek`: same toggle + caption under the title, key `["leaderboard", mode]`, reads `data.rows`.
- [ ] **Step 5:** checks green; commit `feat: switch the leaderboard between leagues`.

### Task 3: League switch on ELO v čase and the profile

**Files:**
- Modify: `src/features/elo/elo-history-page.tsx`, `src/features/elo/position-elo-page.tsx`, `src/features/players/profile-page.tsx`

**Interfaces:**
- Consumes: `useLeague`, `ModeToggle label`, profile fields `mode`, `leagueSize`, no `handicap`.

- [ ] **Step 1: ELO v čase:** toggle under the title row (above the player select), key `["elo-history", mode]`, empty text "Zatím žádný zápas {modeLabel}.".
- [ ] **Step 2: ELO podle pozice:** a muted line under the title "Ze zápasů 2 na 2." (no toggle).
- [ ] **Step 3: Profile:** key `["profile", id, mode]`. Under the name block: `ModeToggle label="Liga"`. Rank badge `"{rank}. místo · {modeLabel}"`. Tiles become **ELO · Zápasy · Výhry** (ELO = `rating`). Below them one muted line `"{rank}. místo z {leagueSize} · {won} V · {lost} P · góly {goalsFor}:{goalsAgainst}"` (omit the rank part when `rank` is null). When `played === 0`: replace tiles, line, chart, relations, positions and length stats with one muted line "Zatím žádný zápas {modeLabel}." — recent matches still render. Remove the handicap paragraph and the handicap branch of the chart's empty text. Recent matches show the mode label for every match, not only 2 na 1 (`recent-matches.tsx` line ~49).
- [ ] **Step 4:** checks green; commit `feat: show ELO v čase and the profile per league`.

---

## Part 2 — Čistší obrazovky

### Task 4: Shared pieces and Nový zápas

**Files:**
- Create: `src/components/page-title.tsx`, `src/components/actions-menu.tsx`, `src/components/more-options.tsx`
- Modify: `src/features/match-setup/team-slots.tsx`, `src/features/match-setup/new-match-page.tsx`

**Interfaces:**
- Produces:
  - `PageTitle({ title: string; children?: ReactNode })` — row: `<h1 className="text-lg font-semibold">` left, children right (`flex items-center gap-3`).
  - `ActionsMenu({ children: ReactNode })` — shadcn `DropdownMenu`, trigger = outline icon button `h-10 w-11`, lucide `Ellipsis`, `aria-label="Další akce"`; content `align="end"`, items are the caller's `DropdownMenuItem`s (icon `size-4 text-muted-foreground` + label; destructive via `variant="destructive"`).
  - `MoreOptions({ summary: string; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode })` — bordered rounded-xl box; a full-width `<button aria-expanded aria-controls>` row (min-h 56: "Další možnosti" font-medium + summary `text-xs text-muted-foreground truncate`, `ChevronDown` rotating 180° when open); children in a padded section under a top border when open.
  - `TeamSlots` gains `aside?: ReactNode` (rendered right of the team name) and loses its "Prohodit pozice" button.

- [ ] **Step 1:** create the three components and change `TeamSlots` as above.
- [ ] **Step 2: Nový zápas:** `PageTitle title="Nový zápas"` with `ActionsMenu`; remove the "Hraje se do 10 gólů…" span, the shuffle and swap-teams buttons and the ghost "Zapsat jen konečný výsledek" button. Menu items: "Rozlosovat týmy náhodně" (`Shuffle`, 2v2 only, disabled when fewer than 2 players chosen); "Prohodit týmy" (`ArrowLeftRight`, 2v1 only); "Prohodit pozice: Modří" / "Prohodit pozice: Oranžoví" (`ArrowDownUp`, only for a side where `hasPositions(slots)`, disabled when that side is empty, calls `swapPositions`); `DropdownMenuSeparator`; "Zapsat jen konečný výsledek" (`PenLine`, `asChild` `Link to="/zapas/vysledek"`).
- [ ] **Step 3:** checks green (existing `team-slots`/`slots` tests pass); commit `feat: tuck Nový zápas extras under a ⋯ menu`.

### Task 5: Zapsat výsledek and Upravit zápas

**Files:**
- Create: `src/features/matches/options-summary.ts`, `src/features/matches/options-summary.test.ts`
- Modify: `src/features/matches/record-result-page.tsx`, `src/features/matches/edit-match-form.tsx`, `src/features/matches/score-stepper.tsx` (if needed)

**Interfaces:**
- Produces:
  - `optionsSummary({ playedAt: number; now: number; minutes: number | null; swaps: number | null; tournament: string | null }): string` — parts joined by `" · "`: `"{dayLabel} {H:MM}"` (Prague clock like `format-match-meta.ts`; `"Neplatné datum"` when `playedAt` is NaN), `"{n} min"` or `"bez délky"`, then (only when `swaps !== null`) `"{n} prohození"` or `"bez prohození"`, then (only when `tournament`) the tournament name.
  - `mustOpenOptions({ validDate: boolean; swapsOk: boolean }): boolean` → `!validDate || !swapsOk`.

- [ ] **Step 1: Failing tests:** `optionsSummary` → `"Dnes 13:20 · 14 min · 1 prohození"` (playedAt = today 13:20 Prague, now later today), `"Dnes 13:20 · bez délky · bez prohození"`, swaps `null` → `"Dnes 13:20 · bez délky"`, tournament `"Vánoční turnaj"` → appended, NaN → starts with `"Neplatné datum"`; `mustOpenOptions` truth table.
- [ ] **Step 2:** run, FAIL. **Step 3:** implement.
- [ ] **Step 4: Zapsat výsledek:** `PageTitle` + `ActionsMenu` ("Prohodit pozice: …" per paired side; "Prohodit týmy" in 2v1, which also mirrors scores and swaps as today). Each team = `TeamSlots` with `aside={<GoalButtons …/>}` (number colored `text-team-blue` / `text-team-orange`); delete the separate `ScoreStepper` rows. Result line stays. `MoreOptions` (open state local, starts closed; rendered open when `open || mustOpenOptions(...)`) holds the date/duration grid and `RoleSwapsEditor`. Summary from `optionsSummary` (`swaps: pairSides(...).length ? roleSwaps.length : null`).
- [ ] **Step 5: Upravit zápas:** same layout. Keep the "Odehráno …" line. Drop the pencil `teamRow` (slots always shown, `canAddPlayer={false}`). Menu: "Prohodit pozice: …", "Prohodit týmy", separator, "Smazat zápas…" (destructive, opens the existing `DeleteMatchDialog` via state). `MoreOptions` holds date, duration, Turnaj select (or the 2v1 note) and `RoleSwapsEditor`; summary includes the chosen tournament name. Remove the bottom "Smazat zápas" button.
- [ ] **Step 6:** checks green; commit `feat: fold extra fields of logged and edited matches into Další možnosti`.

### Task 6: Živý zápas

**Files:**
- Modify: `src/features/live/live-page.tsx`, `src/features/live/score-panel.tsx`, `src/features/live/cancel-match-dialog.tsx`
- Delete: `src/lib/lead-line.ts`, `src/lib/lead-line.test.ts`

**Interfaces:**
- `CancelMatchDialog` gains optional `open?: boolean; onOpenChange?: (open: boolean) => void`; when `open` is given it renders no trigger (the home paused list keeps using the trigger form).
- `ScorePanel` loses `showSwap`, `canSwap`, `onSwap` and its swap button.

- [ ] **Step 1:** `PageTitle title="Zápas · {modeLabel}"` with, on the right, the clock (`font-mono text-[15px] font-semibold`, "Přerušeno · 12:47" muted while paused) and — signed in and not finished — `ActionsMenu`: "Prohodit pozice: Modří" / "…: Oranžoví" (only sides with roles, disabled while busy), "Přerušit zápas" (`Pause`, while playing), and when `mayCancelLive`: separator + "Zrušit zápas…" (destructive, opens `CancelMatchDialog` controlled).
- [ ] **Step 2:** remove "Hraje se do 10", the lead/remaining box (keep "Vrátit gól" as a plain full-width outline button between the panels while playing), the bottom Přerušit/Zrušit grid. Paused: "Pokračovat" stays between the panels. Finished box unchanged.
- [ ] **Step 3:** delete `lead-line.ts` + test; checks green; commit `feat: keep only goals on the live screen, the rest under ⋯`.

---

### Task 7 (orchestrator): merge, verify, ship

- [ ] Merge both branches into `main`; `bun run typecheck && bun run lint && bun run test`.
- [ ] Local Playwright pass (memory: recovery invite + virtual authenticator): every screen in both parts at 360 and 1280 px, light + dark; Review Focus items 1–5; no horizontal overflow; console clean.
- [ ] Push `main`, `bun run deploy`, read-only smoke test of `/api/leaderboard?mode=1v1|2v2|2v1` on production.
