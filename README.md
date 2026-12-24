# Dragontopia – Elemental Island Tracker

Unofficial beta for ARK: Survival Ascended Official PvE. Shield timing is estimated; verify accessibility in-game. The observed three-day model is calibrated to EU-PVE-Dragontopia6583. Other servers are not assumed to share the phase.

## Publishing
GitHub Pages serves `docs/` using the Pages workflow. Set Settings → Pages → Source to GitHub Actions. Run both workflows manually if necessary.

## Automatic synchronization
The official Wildcard feed does not expose game HH:MM or shield status, and does not offer browser cross-origin access. A GitHub Actions job reads the public roster on a five-minute schedule and publishes a minimal snapshot to a dedicated generated `server-data` branch, using GitHub's short-lived workflow token. No external API credentials are used. Its rolling snapshot includes up to 12 hours of genuine sampled day/timestamp pairs so the browser can recover rollover anchors on reopening. GitHub scheduling may be delayed or suspended after inactivity; stale data is flagged. Manual synchronization is always available. The source branch and private preview are unaffected by snapshot updates.

Run `node test.cjs` to test the original forecast engine.
