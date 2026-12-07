# 2 na 1 — design

UI copy is Czech. This document is English. Builds on
`2026-12-04-fotbalek-design.md`.

## Intent

One colleague is much better than the rest. To keep games close, they
sometimes play alone against two. The app should record these games like any
other, without letting a handicap game move the ranking.

## Goals

- A third match mode, **2 na 1**: one side has two players, the other one.
  Either colour can be the pair (the colours are the two ends of the real
  table).
- Everything a match can do, a 2 na 1 match can do: live counter to 10,
  pause / resume / cancel, final-score entry, rematch ("Hrát odvetu"), edit,
  delete, undo, history.
- A 2 na 1 match **does not count** toward: ELO, the leaderboard (wins,
  losses, last 5), or any profile stat (games, win %, goals, ELO chart, best
  teammate, toughest opponent, streak, match-length stats).
- It **is shown**: in Zápasy (with a "2 na 1" filter chip), on the live card on
  Domů, on the live page, in the profile's recent matches, and on the profile
  as its own record.

## Non-goals

- 2 na 1 tournaments. Tournaments stay 1 na 1 or 2 na 2.
- A handicap rating for 2 na 1 (rejected below; can be revisited later).
- Random team draw for 2 na 1.

## Anti-goals

- A 2 na 1 match changing anyone's rating or leaderboard record.
- A 2 na 1 match ending up in a tournament.

## Approaches

How it is stored and set up:

1. **New mode `"2v1"`, pair on either side (chosen).** One extra control on
   the setup screen; swapping sides, rematch and editing keep working
   unchanged, and the colours match the real table.
2. Same, but the pair is always blue and the solo player always orange.
   Rejected: "Prohodit týmy" would have to be refused for 2 na 1, and the
   colours would be wrong whenever the solo player stands at the blue end.
3. No mode; infer 2 na 1 from player counts. Rejected: the mode is stored on
   every match and used by tournaments and the match filter, so it would be a
   large rewrite for nothing.

How it affects the ranking:

- **A. Not counted (chosen).** Simple, and nothing can distort the
  leaderboard.
- B. Counted with a fixed handicap for the pair (e.g. +200 on its average
  rating, solo player takes the whole change, each of the pair half).
  Rejected: the handicap is a guess, and a few games a month cannot tune it.
- Summing the pair's ratings. Rejected: the solo player loses almost nothing
  on a loss and nearly the full K on a win, so their rating ratchets up.

## Decided

- **Storage**: `match.mode` gains `"2v1"`. No migration: the column is plain
  `text NOT NULL` with no `CHECK`; only the Drizzle enum and Zod schemas
  change.
- **Server lineup rule**: in 2v1 one side has exactly two players and the
  other exactly one, in either order. The existing checks (no player twice on
  a side, no player on both sides, players exist and are not hidden) apply
  unchanged. Refusal copy in the style of the existing ones, e.g. "V zápase
  2 na 1 hraje za jeden tým jeden hráč a za druhý dva."
- **Ranking and stats**: `loadFinishedMatches` keeps returning every finished
  match. The 2v1 matches are filtered out *before* `computeRatings`,
  `leaderboard` and `playerStats`, not inside the loader, because the
  profile's recent matches and its 2 na 1 record read the same list.
- **Profile** *(my call)*: a "2 na 1" line with the player's wins and losses
  in 2 na 1 games, shown only when they have played one. Recent matches
  include 2 na 1 games, marked "2 na 1" next to the date (the other modes
  stay unmarked, as today).
- **Setup screens** (Nový zápas, Zapsat výsledek, Upravit zápas): the mode
  toggle gets "2 na 1" as a third option. The tournament create form keeps
  only 1 na 1 and 2 na 2. In 2 na 1 the pair starts on Modří; *(my call)* a
  "Prohodit týmy" button (the label Upravit zápas already uses) on Nový zápas
  and Zapsat výsledek, shown in 2 na 1, swaps the two sides' slots so the
  pair can be orange. Switching modes keeps the chosen players where they
  still fit, as today. On Nový zápas the line under the toggle reads "Hraje
  se do 10 gólů. Zápas 2 na 1 se do žebříčku nepočítá." in 2 na 1.
- **Random draw** ("Rozlosovat týmy náhodně") stays 2 na 2 only.
- **Tournaments**: a 2v1 match can never be placed in a tournament. The
  server refuses it explicitly (not only because no entrant happens to
  match), covered by a test. *(my call)* "Přiřadit k turnaji" is hidden in the
  match menu for 2 na 1. In Upravit zápas, while the mode is 2 na 1 the
  tournament field is replaced by the note "Zápas 2 na 1 nemůže být
  v turnaji." and the form sends no tournament, so turning a tournament match
  into 2 na 1 visibly takes it out of the tournament.
- **Labels**: "2 na 1" wherever a mode is named: live card, live page, match
  meta line, match list filter chip.
- **Rematch** keeps the mode and the sides.

## Left to the builder

- Exact refusal copy and the placement of the swap button.
- How per-side slot sizes replace today's single `sizeOf(mode)`.
