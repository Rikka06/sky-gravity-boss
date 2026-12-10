# Project Handoff: Sky Gravity Boss

## Overview
- Repository: `Rikka06/sky-gravity-boss`
- Live GitHub Pages: `https://rikka06.github.io/sky-gravity-boss/`
- Stack: Vanilla HTML5 Canvas (`1280x720` 16:9 logical viewport) + Web Audio API synthesized SFX + CSS Liquid Glass touch controls.
- Strict UI Rule: **No emojis anywhere** (HTML, Canvas, CSS, or README). Use inline SVG icons or Canvas vector graphics only.

## Assets Inventory
- `assets/boss_sheet.webp` (147 KB): Packed horizontal 13-frame transparent sprite sheet (`320x320` per frame, total `4160x320`), used directly in `index.html`.
- `assets/boss_sheet.png`: Lossless PNG copy of the 13-frame sprite sheet.
- `assets/boss_avatar.webp` (7 KB): `256x256` portrait used in the HUD boss HP bar and Phase 2 Cut-in banner.
- `assets/frames/00_idle_1.png` to `12_stun_2.png`: All 13 individual `512x512` transparent RGBA frames for further editing or re-packing.

## Sprite Frame Index Map
| Index | File | Action | Playback |
| :--- | :--- | :--- | :--- |
| 0-2 | `00_idle_1.png` .. `02_idle_3.png` | Idle / Shrug (`idle`) | Ping-pong `[0, 1, 0, 2]` @ 5 FPS |
| 3-4 | `03_charge_1.png` .. `04_charge_2.png` | Charge / Glasses Glint (`charge`) | Loop `[3, 4]` @ 8 FPS + horizontal shake |
| 5-7 | `05_air_drop_1.png` .. `07_air_drop_3.png` | Air Drop Flailing (`air_drop`) | Loop `[5, 6, 5, 7]` @ 12 FPS |
| 8-9 | `08_smash_1.png` .. `09_smash_2.png` | Ground Smash (`smash`) | One-shot `[8, 9]` @ 10 FPS |
| 10 | `10_roll_ball.png` | Rolling Ball (`roll`) | Single frame + 60 FPS Canvas rotation & afterimages |
| 11-12 | `11_stun_1.png` .. `12_stun_2.png` | Stunned / Dizzy (`stun`) | Loop `[11, 12]` @ 5 FPS |

## Current Features (v1)
- Procedural code-drawn protagonist with running cycle, squash & stretch, double jump, invulnerable dash + afterimages.
- 5 BOSS skills across 2 phases (`SKY_SLAM` + dual shockwaves, `ROLL_BALL` + Phase 2 wall bounce, `GLASSES_LASER` sweep, `SPREAD_BARRAGE` falling clones, Phase 2 Cut-in + 3x rapid slam frenzy).
- Graze mechanic and stun-dropped golden counter orbs to reduce BOSS HP.
- Responsive 16:9 stage with full-viewport overlays (`position: fixed`), handheld-style bottom touch deck on portrait mobile, corner overlay controls on landscape mobile, and a fullscreen/landscape lock button.
