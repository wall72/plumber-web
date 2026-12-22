# Plumber — project notes

Series game (Summing / FruitsNINE / SameGame / Lights Out / Rush Hour /
Sokoban / Bejeweled / Vexed / MineHunt / Memory): keep the bright series
look, `logic.js` + tests, vanilla JS UI, localStorage keys prefixed
`plumber-`, Apps Script leaderboard, PWA, GitHub Pages via Actions.

Rules that must not drift:

- Pipe Dream style: Normal = 7 cols x 9 rows, 18s countdown, water every
  1300ms; Hard = 8x10, 12s countdown, water every 900ms. One move =
  placing the queue head piece. Queue shows five pieces (straights 30%,
  elbows 60%, cross 10%; no tee, so flow exit is always deterministic).
- Scoring: +10 per pipe filled, +50 for a second perpendicular pass
  through a cross, -5 per overwrite of a placed-but-unfilled pipe (score
  floors at 0), +2 per whole countdown second left on early start.
  Records rank by score descending, then pipes descending, per mode.
  Rules are stated in README and How to Play; keep in sync.
- Leak ends the game: empty cell, wrong opening, board edge, source
  re-entry, or an already-filled pipe (cross second pass excepted).
  Placement is allowed during countdown and flow; filled pipes and the
  source ignore taps. State applies immediately; timers only step flow.
- Bot fairness simulation (greedy route planner, one placement per 0.75s)
  over 1,000 games per mode: Normal score p25 145 / median 235 / p75 275,
  Hard p25 65 / median 120 / p75 180. Do not weaken the test bands without
  re-running the simulation. A cross always exits straight — the bot's
  fit check must use exitDir, not opening superset.
- Saved game (`plumber-save`, version 1) restores countdown, flowing
  (with head), and over states; validated by `isValidSavedGame` (pipes
  must equal filled count). E2E seeds that exact format, reloads, leaks,
  and saves a record.
- Board width uses `100dvh - 345px` so header + queue + actions fit a
  phone viewport; verify with a phone screenshot when touching layout.
  Pipe strokes are slate `#546e7a` with pale channel and blue `#1e88e5`
  water core; check rendered contrast when touching pipe styles (the
  MineHunt white-on-white lesson).
- Ship a real PNG `apple-touch-icon.png` (180x180) in the repo root,
  linked with the per-game query `?v=plumber1` for both apple-touch-icon
  and rel=icon. Include the PNG in the workflow cp list and the service
  worker shell.
- Bump `CACHE` in `sw.js` in the same commit whenever a shell file
  changes, and update the e2e cache-version expectation with it.
- `config.js` ships with an empty `leaderboardApiUrl`; the real Apps
  Script URL goes in the `LEADERBOARD_API_URL` repository variable,
  never in git.
