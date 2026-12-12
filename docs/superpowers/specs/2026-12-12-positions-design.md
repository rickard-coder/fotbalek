# Pozice (Obrana / Útok) — design

UI copy is Czech, this document is English. Builds on
`2026-12-04-fotbalek-design.md` and `2026-12-07-2v1-mode-design.md`.

## Intent

In 2 na 2 the two teammates split the rods: one plays **Obrana** (goalkeeper
and defence rods), the other **Útok** (midfield and forwards), and they often
swap during a game. The group wants that data: who played where in each match,
how everyone does in each position, and an ELO per position to look at when
curious. The overall ELO and leaderboard stay exactly as they are.

## Goals

- Pick Obrana / Útok for each pair when setting up a 2 na 2 or 2 na 1 match
  (Nový zápas, Zapsat výsledek, Upravit zápas). In 2 na 1 only the pair has
  positions; the solo player covers every rod. 1 na 1 has none.
- Record that a pair swapped during the match, any number of times:
  - live, with "Prohodit pozice" on the live screen;
  - afterwards, in Zapsat výsledek and Upravit zápas, by adding a swap and the
    score it happened at ("Prohodili při stavu 5:3").
- Show who played where: live screen, live card, Zápasy list.
- Profile: per-position record (games, wins, win %, goals for:against) from
  ranked (2 na 2) matches.
- New screen "ELO podle pozice" (`/elo/pozice`, linked from the ELO page): a
  separate Obrana rating and Útok rating per player.

## Non-goals / anti-goals

- The overall ELO, leaderboard and every existing stat must not change.
- 2 na 1 stays out of every stat, as today (positions are only recorded and
  shown for it).
- No positions on tournament entrants; a tournament match starts with entrant
  player A in Obrana, and players fix it with the live swap.
- Old matches are not guessed: they have no positions and count nowhere in the
  position stats.

## Approaches considered

How a swap is stored:

1. **Swap points at a score, one list per match (chosen).** `match.role_swaps`
   holds `{ side, scoreBlue, scoreOrange }` in order. It is the one shape both
   the live screen and a match logged afterwards can produce, and the edit form
   can show and change it.
2. A per-goal log of who defended. Rejected: a match logged afterwards has no
   goal order, so it could not record a swap at all.
3. Swap events indexed by goal number. Rejected: same problem for logged
   matches, and every goal undo would shift the indexes.

Where the role lives:

- **`match_player.role` = the starting position (chosen).** Same meaning for
  live, logged and edited matches. The current position during a live match is
  the start flipped once per swap of that side.
- The current/final role in `match_player`. Rejected: then a logged match's
  form slots (start) and stored role (end) would mean different things.

Position ELO:

- **Reuse `computeRatings` on keys `playerId:role` (chosen).** Same formula,
  margin factor and K as the overall ELO; a match counts toward the position
  each player held for more of its goals.
- A fractional split of one match between both positions. Rejected: harder to
  read, little gain.

## Decided

**Lineup convention.** Every API taking `blue` / `orange` arrays (start live,
record, edit, rematch) reads a two-player side in 2v2 / 2v1 as
`[Obrana, Útok]` — the **starting** positions. The server stores `role` from
that order (`position` 0 = Obrana, as it already orders seats).

**Storage (migration 0005).**
- `match_player.role` text, nullable, enum `defense | attack`: the starting
  position. Set only on a two-player side of a 2v2 / 2v1 match. Null for 1v1,
  the 2v1 solo player and every match before this change.
- `match.role_swaps` JSON, not null, default `[]`:
  `{ side: "blue" | "orange"; scoreBlue: number; scoreOrange: number }[]`, in
  the order they happened. Each entry: that side's two players swapped
  positions when the score was `scoreBlue:scoreOrange`.

**Valid swaps** (checked on record, edit and kept true by live actions):
- the side has positions;
- each point is within the final score (each component ≤ the side's goals);
- the points never go backwards: each point is ≥ the previous one in both
  components. Two swaps at the same score are allowed (they cancel out).

Refusal copy: "Tenhle tým nemá pozice." / "Prohození pozic musí být při stavu,
který v zápase nastal." / "Prohození pozic musí jít po sobě podle skóre."

**Live swap.** `POST /api/live/:id/swap-roles` with `{ side }`, allowed while
the match is live or paused, for anyone who may score goals; 409 when that side
has no positions. At 0:0 it corrects the starting positions instead (flips the
two seats' roles and swaps their `position` values, so seat order stays
Obrana-first). Otherwise it appends `{ side, current score }` to
`role_swaps`. Either way one atomic statement or batch, bumping the match
version. No history entry, like goals.

**Live read model.** Each seat carries `role` = its **current** position (start
flipped by that side's swap count), seats ordered by current role (Obrana
first), so "Odveta" starts the rematch in the positions they ended with.

**Goal undo / removal.** "Vrátit gól" and removing a team's goal clamp every
swap point to the new score (`min` per component) in the same UPDATE. This
keeps the points ordered and puts a swap that followed the removed goal right
after the goals that remain.

**Record result / edit** take an optional `roleSwaps` list. The forms show the
starting positions in the slots and, per pair, the swaps with their score.
Edit sends the full list; when it is omitted the stored list is kept, but it
must still be valid for the edited lineup and score or the edit is refused.

**Finished read models** (Zápasy, profile recent matches, edit form) return
each seat's starting `role` and the match's `roleSwaps`.

**History / undo.** Snapshots carry the new columns; restoring a snapshot
written before this change yields `role = null` and `role_swaps = []`.

**A player's position in one match** (`matchRoleOf`): the swap points cut the
match into stretches; each stretch has its goals (both sides) and who held
which position. The player's position is the one held for more goals; a tie
goes to the starting position. Goals for:against per position count each
stretch's goals under the position held in it.

**Profile.** A "Pozice" block with an Obrana and an Útok line: zápasy, výhry,
% výher, góly dané:obdržené. Ranked (2 na 2) matches only; hidden when the
player has no match with positions.

**ELO podle pozice.** Ranked 2v2 matches where all four players have a
position; ids become `playerId:defense` / `playerId:attack` and go through
`computeRatings`. The screen shows two lists, Obrana and Útok, each sorted by
rating with games played; visible players with at least one game there.

## Left to the builder

- Exact visual treatment of positions and swaps in compact lists.
- The swap editor's layout in the forms (steppers vs inputs).
