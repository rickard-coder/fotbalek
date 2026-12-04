# Follow-ups after v1 (2026-12-04)

Every item from the final review (R1–R6, minors 1–17), the follow-ups review (F2–F5) and the browser checks was fixed and deployed on 2026-12-04. Nothing is open.

## Known behaviour to keep in mind
- The ranking cache is keyed by the latest history entry. After a manual SQL edit or a D1 Time Travel restore, redeploy so stale rankings are dropped.
- Cross-site protection: form-encoded and text/plain writes from other origins are refused; JSON writes rely on the browser's CORS preflight, which the API never grants. `APP_URL` must be exactly the public origin.
- Automatic writes (a match stuck at 10 finished by a read or the cron) are logged as `Fotbálek (automaticky)`; the stored user id is the match creator because the column needs a real user.
- The dashed qualification line in the standings is drawn per cell, so its dashes restart at column edges.
