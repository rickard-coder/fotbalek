# Pozice (Obrana / Útok) — design

UI copy is Czech, this document is English. Builds on
`2026-12-04-fotbalek-design.md` and `2026-12-07-2v1-mode-design.md`.

## Intent

In 2 na 2 the two teammates split the rods: one plays **Obrana** (goalkeeper
and defence rods), the other **Útok** (midfield and forwards), and they often
swap mid-game. The group wants that data: who played where in each match, how
everyone does in each position, and an ELO per position to look at when
curious. The overall ELO and leaderboard stay exactly as they are.

## Goals

- Pick Obrana / Útok for each pair when setting up a 2 na 2 or 2 na 1 match
  (Nový zápas, Zapsat výsledek, Upravit zápas). In 2 na 1 only the pair has
  positions; the solo player covers every rod. 1 na 1 has none.
- Swap a pair's positions on the live screen at any time ("Prohodit pozice");
  every goal records who was defending on each side when it fell.
- Show who played where: live screen, live card, Zápasy list.
- Profile: per-position record (games, wins, win %, goals for:against) from
  2 na 2 matches.
- New screen "ELO podle pozice" (`/elo/pozice`, linked from the ELO page): a
  separate Obrana rating and Útok rating per player.

## Non-goals / anti-goals

- The overall ELO, leaderboard and every existing stat must not change.
- 2 na 1 stays out of every stat, as today (positions are only recorded and
  shown for it).
- No positions for tournament entrants; a tournament match just starts with
  entrant player A in Obrana, and players fix it with the live swap.
- Old matches are not guessed: they have no positions and count nowhere in the
  position stats.

## Approaches considered

Storage of positions:

1. **Role column per seat + per-goal defender log (chosen).** `match_player`
   gets a nullable `role`; `match` gets `goal_defenders`, one entry per goal.
   Null role marks old matches and solo players cleanly; per-goal data is
   written by the same atomic SQL that appends to `goal_log`.
2. Reuse `match_player.position` (0 = Obrana) with a match-level "positions
   known" flag. Rejected: readers would have to derive the role from mode,
   side size, flag and slot; a per-seat role is explicit.
3. Swap events (`{side, afterGoal}`) instead of per-goal entries. Rejected:
   every goal undo/removal would have to shift event indexes.

Position ELO:

- **Reuse `computeRatings` on keys `playerId:role` (chosen).** Same formula,
  margin factor and K as the overall ELO; a match counts toward the position
  each player held for most of its goals.
- A fractional split of one match between two positions. Rejected: harder to
  read, little gain for a few swaps a match.

## Decided

**Lineup convention.** Every API taking `blue` / `orange` arrays (start live,
record, edit, rematch) reads a two-player side in 2v2 / 2v1 as
`[Obrana, Útok]`. The server stores `role` from that order. Read models return
each seat with `role: "defense" | "attack" | null`, and pair seats always come
back in role order (defence first), so rematch and edit forms keep positions
by just reusing the arrays.

**Storage (migration 0005).**
- `match_player.role` text, nullable, enum `defense | attack`. Set only on a
  two-player side of a 2v2 / 2v1 match. Null for 1v1, the 2v1 solo player and
  every match before this change.
- `match.goal_defenders` JSON, not null, default `[]`:
  `{ blue: string | null; orange: string | null }[]`, the player defending on
  each side when the matching `goal_log` entry was scored (null for a side
  without roles). It is valid only while its length equals `goal_log`'s;
  otherwise it is treated as not recorded.

**Live swap.** `POST /api/live/:id/swap-roles` with `{ side }`. Allowed while
the match is live or paused, for anyone who may score goals. One atomic batch:
flip the side's roles and swap their `position` values (keeps role order =
position order, so every existing `orderBy(position)` stays right), bump the
match version. Refused with 409 when that side has no positions. No history
entry, like goals.

**Goals.** Scoring appends the current defenders to `goal_defenders` in the same
UPDATE as `goal_log`; "Vrátit gól" and removing a team's goal remove the same
index from both.

**Record result** stores `goal_defenders = []`: the chosen roles apply to the
whole match.

**Edit.** The form shows seats in role order. If the saved lineup (players,
sides and their roles) differs from before, `goal_defenders` is cleared and the
edited roles apply to the whole match; otherwise it is kept.

**Merge players.** The id is rewritten inside `goal_defenders` for the moved
matches too; undoing the merge reverses it (both go through
`moveMatchPlayers`).

**History / undo.** Snapshots carry the new columns; restoring a snapshot
written before this change yields `role = null` and `goal_defenders = []`.

**A player's position in one match** (`matchRoleOf`): with per-goal data, the
role held for more goals, a tie going to the role at the first goal; without
it, the stored role. Goals for:against per position count each goal under the
role held when it fell (whole score under the stored role when there is no
per-goal data).

**Profile.** A "Pozice" block with an Obrana and an Útok line: zápasy, výhry,
% výher, góly dané:obdržené. Ranked (2 na 2) matches only; hidden when the
player has no match with positions.

**ELO podle pozice.** Ranked 2v2 matches where all four players have a
position; ids become `playerId:defense` / `playerId:attack` and go through
`computeRatings`. The screen shows two lists, Obrana and Útok, each sorted by
rating with games played; visible players with at least one game there.

## Left to the builder

- Exact visual treatment of position labels in compact lists.
- Refusal copy beyond the one named above.
