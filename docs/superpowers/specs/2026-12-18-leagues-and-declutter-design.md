# Ligy podle typu zápasu + čistší obrazovky — design

UI copy is Czech, this document is English. Builds on
`2026-12-04-fotbalek-design.md`, `2026-12-07-2v1-mode-design.md` and
`2026-12-12-positions-design.md`.

Drafts the user reviewed and approved:
https://claude.ai/artifact/VyZctHo9NYXRGNCkRRcDLv (Domů, Profil, Nový zápas,
Zapsat výsledek, Živý zápas, each also shown with its menu open).

Two independent parts. They touch different files and can be built in
parallel.

## Part 1 — Ligy (one ranking per match type)

### Intent

Today there is one Žebříček and one ELO that mixes 1 na 1 and 2 na 2, and
2 na 1 counts nowhere. Playing alone and playing in a pair are different
skills, so the group wants a separate league per match type: **1 na 1,
2 na 2, 2 na 1**, each with its own ranking and its own ELO.

### Goals

- Three leagues: 1 na 1, 2 na 2, 2 na 1. Each league's ELO is computed only
  from finished matches of that mode, starting at 1000, with the existing
  formula (K = 32, margin factor, team average). Nothing else about the
  formula changes.
- **2 na 1 gets plain ELO too** (user's decision): the solo player's rating
  against the pair's average, exactly like `computeRatings` does today. The
  user knows this tilts against the solo player and chose it anyway.
- **The combined ranking (1 na 1 + 2 na 2 together) is dropped** (user's
  decision). There is no "Vše" tab; every rating shown belongs to one league.
- A league switch (segmented control, order **1 na 1 · 2 na 2 · 2 na 1**, the
  same order and look as the mode toggle) on:
  - Domů, in the Žebříček card (top 5 rows, as today);
  - `/zebricek` (Celý žebříček);
  - `/elo` (ELO v čase);
  - the player profile.
- Under the switch on Domů and `/zebricek`, one muted line:
  "Jen ze zápasů 2 na 2 · 41 zápasů" (count of finished matches in that
  league). The header keeps "podle ELO · N hráčů", where N is the number of
  players in that league's table.
- A league's table lists only visible players who have played at least one
  match in it (today's rule, applied per league).
- The profile becomes per league: rank badge ("1. místo · 2 na 2"), ELO,
  Zápasy, Výhry, the summary line, streak, form, Vývoj ELO chart, best
  teammate, toughest opponent, length stats. The Pozice block shows only in
  2 na 2. Recent matches stay across all leagues, each with its mode label.
  The line "Zápasy 2 na 1 (mimo žebříček): …" is removed (2 na 1 is a league
  now).
- A player with no match in the selected league sees an empty state on the
  profile ("Zatím žádný zápas 2 na 1.") instead of 1000 / 0 %.

### Non-goals / anti-goals

- No seasons, divisions or resets. "Liga" means "ranking per match type".
- No handicap or adjusted ELO for 2 na 1.
- Tournaments, the Zápasy list (it already filters by mode), history/undo and
  the positions feature do not change behaviour.
- Anti-goal: a number on screen whose league is unclear. Every rating or rank
  sits under a league switch or names its league.

### Approaches considered

How ratings are computed:

1. **Filter finished matches by mode and run the existing in-memory
   computation once per league (chosen).** Ratings are already derived from
   the full match history on every read (cached by the newest `change` rowid),
   so edits, deletes and undo keep working for free. Three passes over a few
   hundred matches is trivial.
2. Store per-mode ratings in D1 and update them on each write. Rejected: every
   edit, delete and undo would have to replay history anyway; it adds a
   migration and a second source of truth.

How the client asks for a league:

1. **A `mode` query parameter (`1v1` | `2v2` | `2v1`, default `2v2`) on the
   league-scoped read endpoints (chosen).** `GET /api/home`, `/api/leaderboard`,
   `/api/elo-history`, `/api/players/:id` (profile). Each tab is its own
   TanStack Query key, so switching back is instant.
2. Every response carries all three leagues. Rejected: the profile payload
   would triple and most of it would never be looked at.

### Decisions (my calls, flagged for the user)

- **Default league 2 na 2.** The switch remembers the last pick in
  `localStorage`, shared by all four screens, so tapping a row on Domů opens
  the profile in the same league.
- **ELO podle pozice stays 2 na 2 only**, as built (it needs all four players
  positioned). Its page says so ("ze zápasů 2 na 2"); the link on the ELO page
  stays.
- **No URL parameter for the league.** One remembered pick is enough for this
  group; links stay as they are.
- 2 na 2 numbers will move once 1 na 1 matches stop feeding them. Expected;
  nothing to migrate.
- **Tournament matches count in their mode's league**, as they count in the
  ranking today. Filtering is by `mode` only.
- **2 na 1 membership:** every player of a 2 na 1 match, solo or in the pair,
  is in the 2 na 1 league and gets the ELO change. `computeRatings` already
  averages each side, so one player against two works as is; add a test for it
  (none exists today).
- **The whole profile stats block is per league**: everything `playerStats`
  returns (played, won, lost, goals, win rate, form, streak, ELO history, best
  teammate, toughest opponent, durations) is computed from that league's
  matches only. In 1 na 1 there is no teammate, so "best teammate" is null and
  hidden, which the UI already handles. `handicap` is removed from the
  profile response.
- **"N hráčů" on Domů becomes the selected league's player count** (rows in
  that league's table). Nothing else reads `playerCount`.
- **"· 41 zápasů"** counts every finished match of that mode, whoever played
  it.

### Left to the builder

- How `loadRanking` caches the three leagues (one cache entry holding all
  three is fine).
- Query param validation style (follow the existing routes).
- Whether `isRanked` / `handicapRecord` are deleted or reshaped.
- Exact empty-state copy beyond the line above.

## Part 2 — Čistší obrazovky (only players and goals on screen)

### Intent

The match screens grew a button or line for every feature, and more are
coming. The user wants only what's needed to **choose players and write down
goals** on screen; everything else goes under a menu, one tap away.

### Pattern

- **⋯ button** (outline icon button, `aria-label="Další akce"`, right side of
  the page title row) opens a `DropdownMenu` with the screen's **actions**.
- **"Další možnosti"** row (a full-width bordered row with a chevron) folds
  the screen's **extra form fields**. Closed, its second line summarises what
  is filled in, e.g. "Dnes 13:20 · 14 min · 1 prohození" or "Teď · bez délky".
- Stays visible everywhere: page title, match type toggle, player slots with
  their Obrana / Útok labels, goal controls, the result line, the main button.
- Removed outright: "Hraje se do 10 gólů. Výsledek se započítá do žebříčku."
  (and its 2 na 1 variant), "Hraje se do 10" on the live screen, and the live
  lead lines ("Vedou Modří o 2", "Do konce: …").
- The per-team "Prohodit pozice" button leaves `TeamSlots` and `ScorePanel`;
  it lives in the ⋯ menu.

### Screens

**Nový zápas**
- Visible: title + ⋯, mode toggle, Modří and Oranžoví slots, "Začít zápas".
- ⋯: "Rozlosovat týmy náhodně" (2 na 2), "Prohodit týmy" (2 na 1),
  "Prohodit pozice: Modří" / "…: Oranžoví" (each side that has a pair),
  separator, "Zapsat jen konečný výsledek" (link to `/zapas/vysledek`).
  Items keep today's enabled rules (shuffle needs 2 players, a swap needs at
  least one player on that side).

**Zapsat výsledek**
- Visible: title + ⋯, mode toggle, each team as one block whose header row is
  the team name **plus its goal stepper (− 10 +)**, then its slots; the result
  line; "Další možnosti"; "Zapsat výsledek". The separate score section goes.
- ⋯: "Prohodit pozice: …" per pair, "Prohodit týmy" (2 na 1).
- Další možnosti: Kdy se hrálo, Délka (min), Prohození pozic (the existing
  editor).

**Upravit zápas** (not drawn; same as Zapsat výsledek)
- Visible: title, the "Odehráno … · upraveno" line, mode toggle, both team
  blocks as in Zapsat výsledek (slots always shown, so the pencil toggle and
  its duplicate "Modří" label go away), result line, Další možnosti,
  "Uložit změny".
- ⋯: "Prohodit pozice: …", "Prohodit týmy", separator, "Smazat zápas…"
  (destructive, opens the existing confirm dialog).
- Další možnosti: Kdy se hrálo, Délka, Turnaj (or the 2 na 1 note), Prohození
  pozic.

**Živý zápas**
- Visible: title "Zápas · 2 na 2", the clock (with "Přerušeno" when paused)
  and ⋯ in one row; both score panels with names, score, pips and − / +1 gól;
  between them "Vrátit gól" while playing, "Pokračovat" while paused, the win
  box with Odveta / Zpět na přehled when finished.
- ⋯ (signed-in only, hidden when finished): "Prohodit pozice: …" per pair,
  "Přerušit zápas" (while playing), separator, "Zrušit zápas…" (only when
  `mayCancelLive`, opens the existing dialog).

### Decisions (my calls, flagged for the user)

- **A hidden error opens the fold.** If anything inside Další možnosti fails
  the form's own checks (date, swaps), the fold opens and the error shows
  there, so a disabled main button always has a visible reason. A server
  refusal after submit stays a toast, as today.
- Signed-out viewers on the live screen get no ⋯ (they can't act).
- The fold starts closed on every visit, Upravit included, even when the
  match already has swaps, a tournament or a duration; the summary line shows
  what is set.

### Left to the builder

- Component split (a shared `PageTitle` with an actions slot, a shared
  `MoreOptions` fold, how the stepper moves into the team header).
- Whether `ScoreStepper` and `TeamSlots` gain props or get wrapped.
- Dark mode and 360 px widths must keep working; no horizontal overflow.

## Testing

- Domain: per-league ratings (a 1 na 1 match does not move a 2 na 2 rating;
  2 na 1 is rated), league tables list only that league's players.
- Routes: `mode` param on the four endpoints, default 2v2, a bad value refused.
- UI: the existing component tests keep passing; a Playwright pass over every
  screen above at 360 px and 1280 px, light and dark.
