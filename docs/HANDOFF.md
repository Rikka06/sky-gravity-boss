# Project Handoff: Sky Gravity Boss

## Overview
- Repository: `Rikka06/sky-gravity-boss`
- Live GitHub Pages: `https://rikka06.github.io/sky-gravity-boss/`
- Stack: Vanilla static HTML5 Canvas (`1280x720` strict 16:9 logical viewport, `GROUND_Y = 616`) + modular JS (`window.SGB`) + zero-dependency Web Audio API 1930s swing/SFX engine + responsive Cuphead-style CSS (`css/cuphead.css`).
- Strict UI Rules:
  - **No emojis anywhere** (HTML, Canvas, CSS, JS, README, or docs). Use inline SVG icons, Canvas vector graphics, or WebP assets only.
  - **Original BOSS Appearance Preserved**: Never modify `assets/boss_sheet.*`, `assets/boss_avatar.webp`, or `assets/frames/*`, and render BOSS sprites/avatars 100% pixel-faithful with zero CSS color/sepia filters or outlines over the BOSS body (only brief transient white damage hit-flash on impact).

## Modular Architecture
Scripts load in deterministic order at the bottom of `index.html` and share the `window.SGB` namespace:
1. `index.html`: 16:9 `#stage` container, `#gameCanvas`, top Cuphead HUD (`#hpBadge`, 5-card `#cardsMeter`, BOSS HP bar with phase ticks, utility buttons, `#skillToast`), responsive `.touch-deck` (`#dpadZone` + `#actionZone`), and 4 full-viewport overlays (`#startOverlay`, `#pauseOverlay`, `#deathOverlay`, `#victoryOverlay`).
2. `css/cuphead.css`: 1930s parchment/ink theme (`#f6ead4`, `#140d0a`, `#dc2626`, `#f5b82e`, `#38bdf8`, `#ff5ea8`), portrait (`390x844`) handheld touch deck cleanly below `.stage`, landscape (`844x390`) unobtrusive corner touch controls, and zero-clipping overlays in both orientations.
3. `js/config.js`: Exports `SGB.CONST` (viewport, `GROUND_Y`, phase thresholds, 5-card meter constants, palette, and all asset URLs), `SGB.BOSS_ANIMS`, `SGB.DIFFICULTY` (`simple` / `regular`), `SGB.QUOTES`, and `SGB.STORAGE_KEY` (`sgb_cuphead_best_v1`).
4. `js/audio.js`: Exports `SGB.Audio` with lifecycle management (`init`, `setMuted`, `isMuted`, `startBgm`, `setBgmPhase`, `stopBgm`, `pauseBgm`, `resumeBgm`, plus `visibilitychange` suspend/resume), a 16-bar procedural 1930s walking-bass big-band swing BGM scheduler (`124 / 138 / 152 BPM` across Phases 1/2/3 at `~0.072` gain), and 19 synthesized cartoon SFX (`peashoot`, `hitBoss`, `parry`, `jump`, `smokeDash`, `exShot`, `superBeam`, `glint`, `slam`, `bounce`, `laser`, `playerHit`, `readyWallop`, `phaseShift`, `knockout`, `gradeStamp`, `orb`, `graze`, `click`).
5. `js/boss.js`: Exports `SGB.BossSystem` (`createBoss`, `updateBoss`, `onPhaseChange`, `getBossHurtbox`, `isBossBodyDangerous`) implementing 3 phases, 4 upgraded boss skills with telegraphs, pink parryable hazards/stars, and hazard lifecycle management.
6. `js/cuphead-hero.js`: Exports `SGB.CupheadHero` (`getMuzzlePos`, `getSuperOrigin`, `drawPlayer`, `drawBullets`, `drawSuperBeam`, `drawDeathGhost`, `drawHitSpark`) implementing the dedicated `~98px` 1930s Fleischer Cuphead hero (porcelain mug head + hollow handle + sloshing milk rim + bent candy-striped straw, overlapping pie-cut oval eyes, red nose, rubber-hose limbs, red shorts, 4-finger white gloves, chunky brown shoes) across 12 poses: Intro 2x pants-hike salute, jazz idle bounce, rubber-hose run, compact crouch, 8-way aim + 3-shape starburst muzzle flash, tucked spinning somersault jump, Pink Parry slap burst, Smoke Bomb cloud dash + exit lunge, EX Mega Blast recoil, 90-degree tilted-mug Super Art I energy torrent, hurt shock, and translucent angel-ghost death float.
7. `js/renderer.js`: Exports `SGB.Renderer` (`init`, `render`, `isReady`) drawing the hand-painted stage layers with procedural fallback, pixel-faithful 13-frame BOSS sprite with offscreen alpha-safe hit-flash, delegated Cuphead hero/bullets/Super beam/death angel-ghost/4-petal hit cross-sparks (with safe fallback), Parry Pink hazards, foreground proscenium curtain, banners, and subtle film finish.
8. `js/game.js`: Exports `SGB.Game` and `SGB.getState()` driving the `START -> INTRO -> PLAYING -> PAUSED / DYING -> LOSE / KNOCKOUT -> WIN` state machine, 60 FPS loop with hitstop, exact `CupheadHero` muzzle/super origins and animation telemetry, Cuphead movement/aim/parry/dash/EX/Super mechanics, continuous multi-touch pointer routing, Cuphead grading (`S` to `C`), and `localStorage` best-record tracking.
   - Script load order in `index.html`: `js/config.js -> js/audio.js -> js/boss.js -> js/cuphead-hero.js -> js/renderer.js -> js/game.js`.

## Assets Inventory
- `assets/boss_sheet.webp` (147 KB): Original packed horizontal 13-frame transparent sprite sheet (`320x320` per frame, total `4160x320`), unchanged.
- `assets/boss_sheet.png` (1.1 MB): Original lossless PNG copy of the 13-frame sprite sheet, unchanged.
- `assets/boss_avatar.webp` (7 KB): Original `256x256` portrait used in HUD, Start Contract, Cut-in, Death Card, and page favicon, unchanged.
- `assets/frames/00_idle_1.png` to `12_stun_2.png`: All 13 original `512x512` transparent RGBA frames, unchanged.
- `assets/bg_stage_p1.webp` (102 KB): Hand-painted `1280x720` Phase 1 twilight Inkwell carnival backdrop (wooden floor horizon aligned at `y = 571px` for `GROUND_Y = 616`).
- `assets/bg_stage_rage.webp` (128 KB): Hand-painted `1280x720` Phase 2/3 crimson storm backdrop (border-cropped full-bleed, floor horizon aligned at `y = 570px` for seamless crossfade).
- `assets/stage_curtain.webp` (91 KB): Hand-painted `1280x720` RGBA foreground velvet theater proscenium frame (transparent center, top valance tassels to `y = 105px`, bottom rail at `y = 689px`).
- `assets/hero_icon.webp` (14 KB): Hand-painted `256x256` RGBA Cuphead hero icon used on the Death Progress Track (`#progressPlayer`) and Victory Scorecard medallion.

## Sprite Frame Index Map
| Index | File | Action | Playback |
| :--- | :--- | :--- | :--- |
| 0-2 | `00_idle_1.png` .. `02_idle_3.png` | Idle / Shrug (`idle`) | Ping-pong `[0, 1, 0, 2]` @ 5 FPS |
| 3-4 | `03_charge_1.png` .. `04_charge_2.png` | Charge / Glasses Glint (`charge`) | Loop `[3, 4]` @ 8 FPS + horizontal shake |
| 5-7 | `05_air_drop_1.png` .. `07_air_drop_3.png` | Air Drop Flailing (`air_drop`) | Loop `[5, 6, 5, 7]` @ 12 FPS |
| 8-9 | `08_smash_1.png` .. `09_smash_2.png` | Ground Smash (`smash`) | One-shot `[8, 9]` @ 10 FPS |
| 10 | `10_roll_ball.png` | Rolling Ball (`roll`) | Single frame + 60 FPS Canvas rotation & afterimages |
| 11-12 | `11_stun_1.png` .. `12_stun_2.png` | Stunned / Dizzy (`stun`) | Loop `[11, 12]` @ 5 FPS |

## Features & Mechanics Summary (v2)
- **Difficulty Modes**: `Simple` (`220` Boss HP, `0.85x` speed, `4` Player HP, `75s` target, grade cap `B+`) and `Regular` (`300` Boss HP, `1.0x` speed, `3` Player HP, `65s` target, max grade `S`).
- **3 Phases & 4 Boss Skills**:
  - `SKY_SLAM` (1x P1 / 2x P2 / 3x frenzy P3): Floor target telegraph, impact shockwaves with guaranteed Pink Parryable shockwave, stun golden orb + floating pink parry star.
  - `ROLL_BALL` (0 / 1 / 2 wall bounces): Floor lane arrows, mid-roll bouncing harmless pink parry stars, wall-impact bounce + stun rewards.
  - `GLASSES_LASER`: Fixed arena coverage with `low_jump` downward sweep and `high_duck` crouch-safe horizontal sweep (plus Phase 3 two-beat combo) and mid-arena pink parry spark.
  - `SPREAD_BARRAGE`: Hover height `y = 395` (face clear below `#skillToast`), 2/3/4 waves across 6 columns with guaranteed safe gap, 1-2 pink parryable star projectiles per wave, and top warning badges (`y >= 110px`, clear below curtain valance).
- **Cuphead Hero Kit (`~98px` tall)**: `430 px/s` run with heel dust puffs, ground Duck lowering hurtbox (`y - 22, r = 13`) cleanly beneath `high_duck` lasers, variable-height tucked somersault jump (`90ms` coyote, `110ms` buffer), mid-air Pink Parry Slap (`+100` EX card, `85ms` hitstop, upward bounce, resets air-dash/parry chains), `0.18s` invulnerable Smoke Bomb Dash (`0.62s` cooldown with radial HUD indicator), 8-way Peashooter darts emerging from exact fingertip muzzle with Auto-Fire toggle, 1-card EX Mega Blast, 5-card invincible Super Art I liquid energy torrent pouring from Cuphead's sideways-tilted mug rim, and `0.85s` floating angel-ghost death transition (`DYING -> LOSE`).
- **Overlays & Persistence**: Intro Announcer (`好戏开场！` -> `准备... 开打！`), Phase II/III Cut-ins, clean Pause/Resume (clears `#skillToast` and held inputs, auto-pauses on `visibilitychange`/`blur`), Cuphead Death Card with taunts and eased Boss Progress Track, `KNOCKOUT!` celebration into Victory Scorecard with ink-stamped Grade, and `localStorage` best record (`sgb_cuphead_best_v1`).
