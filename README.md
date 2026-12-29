# Dragontopia – Elemental Island Tracker

Unofficial beta for ARK: Survival Ascended Official PvE. Shield timing is estimated; verify accessibility in-game. The observed three-day model is calibrated to EU-PVE-Dragontopia6583. Other servers are not assumed to share the phase.

## Publishing
GitHub Pages serves `docs/` using the Pages workflow. Set Settings → Pages → Source to GitHub Actions. Run both workflows manually if necessary.

## Automatic synchronization
The official Wildcard feed does not expose game HH:MM or shield status, and does not offer browser cross-origin access. A free Cloudflare Worker samples every two minutes and stores the last 12 hours of day/timestamp observations, so the browser can estimate midnight rollover without being open. The read-only endpoint is `https://dragontopia-server-sync.kjgal.workers.dev/servers.json`. A GitHub Actions backup job reads the public roster on a five-minute schedule and publishes a minimal snapshot to a dedicated generated `server-data` branch, using GitHub's short-lived workflow token. No external API credentials are used to read public server data. The private deployment token is stored as an encrypted repository secret, never in the tracker. The deployment workflow only runs when Worker files change or manually triggered. Its rolling snapshot includes up to 12 hours of genuine sampled day/timestamp pairs so the browser can recover rollover anchors on reopening. GitHub scheduling may be delayed or suspended after inactivity; stale data is flagged. Manual synchronization is always available. The source branch and private preview are unaffected by snapshot updates. The tracker tries Cloudflare first, then GitHub and the bundled snapshot if a feed is missing or stale.

Run `node test.cjs` to test the original forecast engine.

## Calibration update
17 prior direct shield observations, the Day 228 open-state confirmation, and two player countdown reports are retained in the engine. Day 178 12:30 open supports the previous closing bracket (16:23–16:50). Day 177 13:00 + 104m10s is an ambiguous timer, not a shield transition or wall-clock anchor. At 109–112 min/day a 27h23–27h50 game interval takes roughly 124–130 real minutes; forcing the report to equal closure implies about 90 min/day and would conflict with the prior clock evidence. Rollover learning uses bracket uncertainty and requires repeated compatible intervals to move beyond the initial rate range. A single conflicting interval increases forecast uncertainty. The app still estimates shield state, not a live shield feed.

The Day 228 15:41 photo (approximately 6:48 PM PST on December 28) provides a newer clock anchor. Player chat separately reported 114:51 until shield return at approximately 6:47 PM PST. The predicted Day 229 closure using 110.5 min/day agrees within a few minutes. Neither report is a witnessed shield transition, and the established recurrence and rate are unchanged. Old snapshots cannot replace this more recent anchor.
