# INKBLOX / Sky Arcade Hub

Light-themed Roblox-inspired HTML5 game lobby hosting 5 standalone isolated experiences under `games/`, plus shared Rank (7 tiers), Achievement (17 badges), Avatar customization, and Cloudflare Pages KV Leaderboard & Stats APIs.

## Isolated Experiences (`games/`)

- `games/sky-gravity-boss/`: **Sky Gravity Boss** (`1930s` Cuphead-style 16:9 BOSS rush with 3 phases, 7 skills, real-recorded acoustic big-band swing BGM & foley SFX, 13-frame transparent BOSS sprite sheet, floating-origin virtual thumbstick, and 5-card EX/Super meter).
- `games/obby-tower/`: **Inkwell Obby Tower** (`Obby` vertical platformer climbing checkpoints and dodging lava blocks).
- `games/neon-dodge/`: **Neon Barrage Survival** (arcade laser/bullet-hell survival with phase dash and energy cores).
- `games/parry-rush/`: **Pink Parry Rush** (timing-based parry combo challenge).
- `games/granny-escape/`: **Granny Escape** (Unity 2021.3 WebGL 3D first-person stealth horror escape with custom rigged character model, desktop mouse/keyboard + mobile virtual touch controls, `HUB_SDK` bridge, and automatic `<= 20 MiB` chunked-Blob loader for Cloudflare Pages `25 MiB` per-file compliance).

Each game runs on its own standalone URL (`games/<id>/index.html`) with an independent Canvas loop, zero iframe embedding, and back-links to the lobby (`../../index.html`).

## Workspace Structure

- `index.html`, `css/hub.css`, `js/hub-data.js`, `js/hub-sdk.js`, `js/hub.js`: Light-themed lobby shell, detail modal, Avatar Studio, Rank & Achievement progression, and global leaderboard UI.
- `functions/api/leaderboard.js`, `functions/api/stats.js`, `wrangler.toml`: Cloudflare Pages Functions bound to KV namespace `HUB_KV` for real play/like counters and per-game score leaderboards.
- `games/sky-gravity-boss/assets/`: Original pixel-faithful BOSS sprites (`boss_sheet.webp`, `boss_sheet.png`, `boss_avatar.webp`, `frames/00_idle_1.png`..`12_stun_2.png`), painted stage layers, `hero_icon.webp`, and `audio/*.mp3` PD/CC0 recordings.
- `docs/HANDOFF.md`: Concise technical architecture and sprite frame mapping.
