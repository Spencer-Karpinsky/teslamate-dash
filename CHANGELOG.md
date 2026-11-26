# Changelog

## 0.1.3 — 2026-11-26

- Fix: Now could say "Charging" while driving when TeslaMate had left an old charging session open. It now goes by the freshest data: a session counts as live only with a charger reading in the last 10 minutes, and when both look live, the newest activity wins.
- Fix: while driving, location and "last heard" lagged behind. Streaming positions often carry no range, so position and speed now come from the newest reading, and battery and range from the newest reading that has them.
- Fix: a live charge showed "–%" as its start. TeslaMate fills that in only when a session ends, so it now comes from the first charger reading.
- Now shows current speed while driving.

## 0.1.2 — 2026-11-26

- Battery health shows one decimal, such as 99.4%.
- On wide screens, pages sit in a centred column beside the sidebar instead of against it.

## 0.1.1 — 2026-11-26

- Fix: maps showed 403 tiles on real domains. Tile requests now send the site's origin as the Referer, which OpenStreetMap's tile policy requires.

## 0.1.0 — 2026-11-26

First release.

- Now, Drives, Charging, Recap, Battery health and Status screens
- Read-only Postgres role; schema check at startup; `/healthz`
- Follows TeslaMate's units and range type; `UNITS` override
- Optional `AUTH_PASSWORD` login
- Apple-style light and dark design, phone-first
- Multi-arch Docker image (amd64, arm64)
