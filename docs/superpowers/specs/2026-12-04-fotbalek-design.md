# Fotbálek — design

A small web app for the office foosball table: record matches and scores, keep
a leaderboard, run tournaments. Visual spec (direction **A**, light + dark):
https://claude.ai/artifact/8yM7oMembmj2NeBEfZsdVT

UI copy is Czech. This document is English.

## Intent

The office bought a foosball table. People want to record who played whom and
the score, see a scoreboard and ranking, and run a tournament now and then.
Anyone with the link can look; only invited colleagues can write.

What success looks like: after a game, someone records it on their phone at the
table in a few seconds, and the leaderboard is right. A mistake can always be
fixed or undone.

## Goals

- **Matches**: 1 na 1 and 2 na 2. A game is played to 10: the winner has exactly
  10, the loser 0–9. No draws, no overtime.
- **Two ways to record**: a live counter (+1 / −1 per side, undo last goal,
  pause and resume later; the match is recorded automatically when a side
  reaches 10, then "Odveta" starts a rematch), or entering a final score.
- **Match length**: the live counter shows a running clock; each match keeps
  its playing time, shown in the match list and on the match, and used for
  stats (average length on the profile, shortest and longest match).
- **Players**: any name can be added on the fly while picking players (typed
  name that does not exist → "Přidat nového hráče „…“"). Random team draw for
  2 na 2.
- **Leaderboard**: ranked by ELO; shows wins/losses and the last 5 results.
- **Player profile**: games, win %, goals for:against, ELO over the last 12
  games, best teammate, toughest opponent, recent games.
- **Tournaments**: formats *každý s každým* (round robin), *pavouk*
  (single-elimination bracket), *skupina + pavouk* (round robin, top 4 into a
  bracket). Standings table, schedule, bracket, "Hrát" on a scheduled pairing
  starts that match. Share link. A tournament is 1 na 1 or 2 na 2; in 2 na 2
  the entrants are fixed pairs, picked or drawn at random when it is created.
- **Everything is editable after the fact**:
  - match: score, players, mode, sides (swap), date/time, tournament, delete;
  - player: rename, merge two players (duplicates), delete;
  - tournament: name, entrants (also mid-tournament), format, manual bracket
    fix, delete.
- **History of changes**: every write is logged with who did it; each entry can
  be undone ("Vrátit"); deleted things can be restored for 30 days.
- **Light and dark mode**: follows the device setting first, then a toggle in
  the header, remembered per device.
- Mobile first (recording happens at the table); the tournament page also works
  well on desktop.

## Non-goals (v1)

- Own domain (runs on `workers.dev` for now — see Constraints).
- TV/wall-display mode, seasons/monthly resets, notifications, native app.
- Instant real-time push. Open pages refresh by polling.
- Roles beyond a single admin (správce).

## Anti-goals

- A stranger with the link can change or delete anything.
- A score edit or delete that cannot be traced or undone.
- Login friction for people who only want to look.
- Deleting a player breaking other people's results.

## Constraints

- **Hosting**: Cloudflare Workers + D1, free tier.
- **Domain**: `<name>.<account>.workers.dev`. Passkeys are bound to that exact
  hostname; moving to an own domain later means everyone registers a new
  passkey. Accepted.
- **No passwords**: passkeys only.
- **The game-to-10 rule is enforced on the server**, not only in the UI.

## Approaches considered

1. **Cloudflare Workers + D1 (chosen).** Page, API and database in one deploy;
   free, never sleeps; Hono and Drizzle are familiar. Trade-off: other viewers
   see score changes after a few seconds, not instantly.
2. Supabase (Postgres) + Vercel. Real-time out of the box and a table UI for
   manual fixes, but the free project pauses after a week without traffic,
   unauthenticated writes need careful row-level rules, and logic such as ELO
   recalculation and undo would be split between database and browser.
3. Own server (e.g. Coolify): Bun + SQLite in one container. Full control, but
   someone has to look after the server, and company infrastructure would need
   permission.

## Decided

### Stack

- React + Vite + **shadcn/ui** (Tailwind), look A: zinc neutrals, Geist /
  Geist Mono, radius ~10 px, team colours blue `#2563eb` and orange `#c2410c`
  (lighter steps in dark mode).
- API: **Hono** on Workers. Database: **D1 + Drizzle**.
- Auth: **better-auth** with its **passkey** plugin.
- Separate repository at `~/dev/fotbalek`, unrelated to fgg. Public on GitHub
  as `rickard-coder/fotbalek`, with `nerdking` and `MrSucik` as
  collaborators with write access. Because it is public, no secret ever
  goes into the repository.

### Access

- **Reading** (leaderboard, matches, tournaments, profiles, history): anyone
  with the link, no login.
- **Writing** (record, edit, delete, undo, create tournaments, invite): signed
  in with a passkey.
- **Accounts only by invite.** Any signed-in user creates an invite link; the
  invitee opens it, creates a passkey (Face ID / fingerprint) and either picks
  a player who has no account yet or creates a new player. Players that already
  have an account are never offered. Invites are single-use and expire.
- An account is linked to one player. Players without an account (guests) can
  still be added to matches by name.
- **One admin (správce)**: the first account. For matches, players and
  tournaments the admin is like everyone else. Only the admin can:
  - send a **recovery invite** for a specific existing account (lost phone).
    It adds a new passkey to that account and is logged in the history;
  - **remove someone's access** (e.g. they left): their passkeys and sessions
    stop working, and their player and results stay.
- **Lost passkey**: passkeys usually sync (iCloud / Google); otherwise the
  admin sends a recovery invite.
- **First user**: there is no one to invite them. A one-time setup invite comes
  from a secret configured on the Worker (see Left to the builder). That user
  becomes the admin.

### Screens (all drawn on the canvas)

- **Domů**: new-match and record-result buttons, the in-progress match card,
  leaderboard tabs (Žebříček / Zápasy / Turnaje), theme toggle.
- **Nový zápas**: mode, team slots with player search + add-new, random draw,
  "Začít zápas" (live) or "Zapsat jen konečný výsledek".
- **Živý zápas**: big score per side, +1 / −1, "Vrátit gól", ends at 10, save /
  rematch.
- **Zápasy**: list by day, filter chips, per-match menu (upravit, přiřadit k
  turnaji, hrát odvetu, smazat), "upraveno" badge, undo toast after delete.
- **Upravit zápas**: score steppers with the to-10 check, swap sides, change
  players, date/time, tournament, delete with a confirmation dialog.
- **Profil hráče**, **Hráči** (rename / merge / delete sheet), **Turnaj**
  (detail + create form), **Historie změn**, and sign-in / invite screens
  (not drawn).
- Viewers who are not signed in see the same screens without write controls.

### Behaviour rules

- **Live match is shared.** A live match is stored on the server, so everyone
  sees it on Domů and can follow it. Score changes go to the server as they
  happen. Open pages poll every few seconds.
- **Live match is temporary state, not history.** *(my call)* Individual goals
  are not written to the history of changes. When a side reaches 10, the
  server records the finished match automatically, and that is one logged
  change ("Zapsán zápas"), undoable like any other. The canvas still shows an
  "Uložit zápas" button at the end: that step goes away.
- **Pause and resume.** "Přerušit" on a live match keeps its score and moves
  it to *Přerušené zápasy* on Domů, where any signed-in user can continue it
  ("Pokračovat") later, the next day included, from the same score. A paused
  match counts for nothing (ELO, profiles, standings) until it reaches 10.
  *(my call)* A live match with no score change for a while pauses itself
  rather than disappearing, so nothing is lost. There is one table, so one
  match runs at a time: starting another pauses the running one. Any
  unfinished match can be cancelled ("Zrušit zápas"); that is a logged change
  and can be undone.
- **Match length** *(my calls)*: only playing time counts. The clock stops
  while a match is paused, and time before an automatic pause (no score
  change) is not counted. A match entered as a final score has no length
  unless one is typed in (optional, in minutes). Length is editable like
  everything else, and matches without one are left out of the length
  stats.
- **ELO**: everyone starts at the same rating. In 2 na 2, a team's rating is the
  average of its two players and both players get the team's change. Ratings
  are derived by replaying all non-deleted matches in played-at order, so
  editing or deleting an old match automatically corrects everything after it.
- **Tournament standings**: win = 3 points; ties broken by goal difference.
  Standings and the bracket are derived from the tournament's matches, the
  same way ELO is, plus the few stored choices below.
- **Changing a tournament that has started** (once a match has been played):
  - Group stage: entrants can be added or removed. A new entrant gets their
    pairings; a removed entrant's unplayed pairings disappear and their played
    matches stay.
  - Format can be changed only before the first match.
  - Bracket pairings are filled from the group standings automatically, and
    can be swapped by hand until the first bracket match is played.
  - In the bracket, a player who drops out loses by **walkover (skreč)**: the
    opponent advances. A walkover is not a match: it does not count toward
    ELO, profiles or the to-10 rule.
  - Match results stay editable throughout, and the standings and bracket
    follow.
- **Deleting**: matches, players and tournaments are soft-deleted (restorable
  for 30 days, then purged by a scheduled job). A player who has played is
  only hidden, never removed, so other results stay intact.
- **Merging players**: all matches of one player move to the other; the change
  is logged and can be undone ("Rozdělit").
- **History of changes**: every write records who, when, what, and the before
  and after state. "Vrátit" restores the before state as a new logged change.
  Undo of an entry whose record was changed again later is refused with a
  message rather than overwriting newer work.

## Left to the builder

- Exact data model, API shape, and the polling interval.
- After how long without a score change a live match pauses itself.
- ELO start rating and K factor.
- Invite lifetime, the setup-invite mechanism, session length.
- How "Hrát odvetu" and "Přiřadit k turnaji" work beyond their obvious meaning.
- Empty states, loading states, error copy.
