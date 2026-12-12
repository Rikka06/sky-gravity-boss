# INKBLOX / Sky Arcade Hub

Light-themed Roblox-inspired HTML5 game lobby hosting 4 standalone isolated experiences under `games/` plus 1 external standalone site (Granny Escape), plus shared Rank (7 tiers), Achievement (17 badges), Avatar customization, and Cloudflare Pages KV Leaderboard & Stats APIs.

## Isolated Experiences (`games/`)

- `games/sky-gravity-boss/`: **Sky Gravity Boss** (`1930s` Cuphead-style 16:9 BOSS rush with 3 phases, 7 skills, real-recorded acoustic big-band swing BGM & foley SFX, 13-frame transparent BOSS sprite sheet, floating-origin virtual thumbstick, and 5-card EX/Super meter).
- `games/obby-tower/`: **Inkwell Obby Tower** (`Obby` vertical platformer climbing checkpoints and dodging lava blocks).
- `games/neon-dodge/`: **Neon Barrage Survival** (arcade laser/bullet-hell survival with phase dash and energy cores).
- `games/parry-rush/`: **Pink Parry Rush** (timing-based parry combo challenge).

## External Standalone Site

- **恐怖小黄：古宅守则** (`granny-escape`): `https://granny-escape.pages.dev/`, its own Cloudflare Pages project (`granny-escape`), source in `C:\Users\XIANZ\Downloads\Granny-Standalone-Site\` (not in this repo). Unity 2021.3 WebGL first-person stealth horror escape with a full-bleed canvas, `<= 20 MiB` chunked-Blob loader, and desktop + mobile touch controls.
  - The lobby card links straight to the external URL (adding `?from=inkblox&nick=<nickname>` so leaderboard names match).
  - The game site loads `js/hub-data.js` + `js/hub-sdk.js` from this hub with `window.HUB_API_BASE = 'https://sky-arcade-hub.pages.dev'`, so plays and scores post to this hub's `/api/stats` and `/api/leaderboard` (CORS `*`).
  - Because `localStorage` is per-origin, finished runs return to the lobby via `?sync=<base64url JSON>` on the game's back button; `HUB_SDK.importExternalResults` applies each run id once to the lobby profile (XP, badges, best score) without re-posting stats.

Each game runs on its own standalone URL (`games/<id>/index.html`) with an independent Canvas loop, zero iframe embedding, and back-links to the lobby (`../../index.html`).

## Workspace Structure

- `index.html`, `css/hub.css`, `js/hub-data.js`, `js/hub-sdk.js`, `js/hub.js`, `assets/covers/*.webp`: Light-themed lobby shell with real 16:9 gameplay WebP covers (`800x450`), detail modal, Avatar Studio, Rank & Achievement progression, and global leaderboard UI.
- `functions/api/leaderboard.js`, `functions/api/stats.js`, `wrangler.toml`: Cloudflare Pages Functions bound to KV namespace `HUB_KV` for real play/like counters and per-game score leaderboards.
- `games/sky-gravity-boss/assets/`: Original pixel-faithful BOSS sprites (`boss_sheet.webp`, `boss_sheet.png`, `boss_avatar.webp`, `frames/00_idle_1.png`..`12_stun_2.png`), painted stage layers, `hero_icon.webp`, and `audio/*.mp3` PD/CC0 recordings.
- `docs/HANDOFF.md`: Concise technical architecture and sprite frame mapping.
