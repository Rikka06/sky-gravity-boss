# Project Handoff: INKBLOX / Sky Arcade Hub

## Overview
- Live Cloudflare Pages: `https://sky-arcade-hub.pages.dev/`
- GitHub Repository: `https://github.com/Rikka06/sky-gravity-boss` (`main` branch)
- Strict Rules:
  - Zero emojis anywhere in HTML, CSS, JS, Markdown, or docs (inline SVG / Canvas / WebP only).
  - Never alter `games/sky-gravity-boss/assets/boss_sheet.*`, `boss_avatar.webp`, or `frames/*` (13-frame BOSS appearance preserved pixel-faithful).
  - Real KV counters only (`GET/POST /api/stats` & `/api/leaderboard`, zero fabricated player/rating numbers).
  - Zero electronic synthesis in `games/sky-gravity-boss/assets/audio/*.mp3`.

## Architecture
- **Lobby Shell**: `index.html` + `css/hub.css` + `js/hub-data.js` + `js/hub-sdk.js` + `js/hub.js` + `assets/covers/*.webp` (`800x450` 16:9 real in-game WebP covers for all 5 games)
  - Opens each game at its standalone path `games/<id>/index.html` in a dedicated page navigation.
  - Manages 7 Ranks (`bronze`..`legend`), 17 Achievements, Avatar customization, and real `HUB_KV` stats/leaderboards.
- **Isolated Games**:
  - `games/sky-gravity-boss/` (`index.html`, `css/cuphead.css`, `js/{config,audio,boss,cuphead-hero,renderer,game}.js`, `assets/`)
  - `games/obby-tower/index.html`
  - `games/neon-dodge/index.html`
  - `games/parry-rush/index.html`
- **External Standalone Game**: 恐怖小黄：古宅守则 (`granny-escape`) lives in its own Cloudflare Pages project at `https://granny-escape.pages.dev/` (source: `C:\Users\XIANZ\Downloads\Granny-Standalone-Site\`, repackage + redeploy with `update_from_build.py`). It is not stored in this repo.
  - `js/hub-data.js` sets its `path` to the absolute URL; `js/hub.js` (`isExternalGame`, `gameHref`, `gameRouteText`) links to it directly and appends `?from=inkblox&nick=<nickname>`.
  - `js/hub-sdk.js` honors `window.HUB_API_BASE` so the game origin posts plays/scores to this hub's KV APIs (CORS `*`).
  - Runs finished on the game origin come back via `?sync=<base64url JSON>`; `HUB_SDK.importExternalResults` dedupes by run id (`profile.importedResultIds`) and updates only the local profile.
- **Backend API**: `functions/api/stats.js`, `functions/api/leaderboard.js`, `wrangler.toml` (`HUB_KV` id `822aa326f6554878946521f6b9db7af8`).

## BOSS Sprite Frame Index Map (`games/sky-gravity-boss/assets/boss_sheet.webp`)
| Index | Source Frame (`assets/frames/`) | Action | Playback |
| :--- | :--- | :--- | :--- |
| 0-2 | `00_idle_1.png` .. `02_idle_3.png` | Idle (`idle`) | Ping-pong `[0, 1, 0, 2]` @ 5 FPS |
| 3-4 | `03_charge_1.png` .. `04_charge_2.png` | Charge (`charge`) | Loop `[3, 4]` @ 8 FPS |
| 5-7 | `05_air_drop_1.png` .. `07_air_drop_3.png` | Air Drop (`air_drop`) | Loop `[5, 6, 5, 7]` @ 12 FPS |
| 8-9 | `08_smash_1.png` .. `09_smash_2.png` | Smash (`smash`) | One-shot `[8, 9]` @ 10 FPS |
| 10 | `10_roll_ball.png` | Roll (`roll`) | Single frame + 60 FPS Canvas rotation |
| 11-12 | `11_stun_1.png` .. `12_stun_2.png` | Stun (`stun`) | Loop `[11, 12]` @ 5 FPS |
