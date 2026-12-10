# Sky Gravity Boss

A 1930s Cuphead-inspired 16:9 HTML5 Canvas boss-rush battle built with vanilla JavaScript, Web Audio API big-band swing synthesis, hand-painted stage art, and responsive mobile-first touch controls.

## Features (v2 Cuphead Rebuild)

- **1930s Vintage Presentation**: Hand-painted Inkwell carnival stage backdrops (`bg_stage_p1.webp` crossfading into `bg_stage_rage.webp` across phases), foreground velvet proscenium curtain (`stage_curtain.webp`), subtle film grain/vignette, a dedicated `~98px` authentic 1930s Fleischer Cuphead hero (`js/cuphead-hero.js`), and pixel-faithful 13-frame real-photo BOSS sprite animation (`boss_sheet.webp`).
- **Authentic Cuphead Animations**: 12 animated hero states including the pre-fight double pants-hike intro salute, jazz idle knee-bounce, rubber-hose run cycle, compact duck, 8-way finger-gun aim with 3-shape starburst muzzle flash, tucked spinning somersault jump, Pink Parry slap burst, billowing Smoke Bomb cloud dash, EX arched-back blast recoil, 90-degree tilted-mug Super Art I liquid energy torrent, hurt shock expression, and floating angel-ghost death sequence.
- **3-Phase Boss Combat**: Dynamic difficulty (`Simple` / `Regular`), 3 escalating phases (`100% -> 66% -> 33% -> 0%`), and 4 telegraphed skills (`SKY_SLAM` with dual shockwaves, `ROLL_BALL` with wall bounces, `GLASSES_LASER` low-jump and high-duck sweeps, and `SPREAD_BARRAGE` falling waves with safe gaps).
- **Cuphead Combat Mechanics**:
  - **Peashooter & 8-Way Aim**: Continuous cyan dart fire with Auto-Fire enabled by default and upward/diagonal aiming.
  - **Pink Parry Slap**: Press Jump again in mid-air near any glowing pink hazard or floating pink parry star to bounce upward, refresh mid-air dash/parry chains, trigger hitstop, and earn `+100` EX meter (1 full playing card).
  - **Smoke Bomb Dash**: Invulnerable directional dash usable on the ground or once per airtime, complete with visual cooldown ring.
  - **5-Card EX Meter & Super Art I**: Spend 1 card (`100` meter) for a multi-hit EX Mega Blast, or fill all 5 cards (`500` meter) to unleash the invincible Super Art I beam.
  - **Golden Counter Orbs & Graze**: Collect stun-dropped orbs for bonus EX meter and burst boss damage; close dodges award Graze meter.
- **Authentic Cuphead Overlays & Audio**: Intro announcer banner, Phase II/III cinema cut-ins, Death Card with phase/skill taunts and horizontal Boss Progress Track (`hero_icon.webp`), `KNOCKOUT!` fanfare into Victory Scorecard (`S` to `C` grade; Simple capped at `B+`), local best-record persistence, and procedural 1930s walking-bass swing BGM + synthesized cartoon SFX.

## Controls

### Mobile Touch (Portrait Handheld Deck & Landscape Floating Controls)
- **Left Continuous Slide D-Pad**: Slide smoothly across Left, Right, Duck (`Down`), and Aim Up (`Up`) without dropping touch.
- **Jump / Parry**: Tap on ground to jump (release early for short-hop); tap again mid-air near pink targets to Parry Slap.
- **Smoke Dash**: Invulnerable smoke-bomb dash with radial cooldown indicator.
- **EX / Super**: Fires EX Mega Blast (`>= 1` card) or Super Art I (`5` cards).
- **Auto-Fire Toggle**: Toggles automatic Peashooter fire on/off.
- **Top HUD Buttons**: Fullscreen / landscape lock, Mute toggle, and Pause menu.

### Desktop Keyboard
- **Move / Aim / Duck**: `A` / `D` or `Left` / `Right` to run, `W` / `Up` to aim upward or diagonally, `S` / `Down` to duck under high laser sweeps.
- **Jump / Mid-Air Parry**: `Space` or `C`.
- **Smoke Bomb Dash**: `Shift`, `K`, or `L`.
- **EX / Super Art**: `X`, `U`, or `Enter` (`Enter` also starts from title).
- **Manual Shoot / Auto-Fire**: Hold `J` or `Z` to shoot manually; press `F` or `Tab` to toggle Auto-Fire.
- **Pause / Mute**: `P` or `Esc` to pause/resume; `M` to mute/unmute audio.

## Project Structure

- `index.html`: 16:9 stage markup, Cuphead HUD, mobile touch deck, and full-viewport overlays.
- `css/cuphead.css`: 1930s parchment/ink styling, portrait handheld deck, and landscape floating controls.
- `js/config.js`: Shared constants, palette, 13-frame animation map, difficulty configs, quotes, and asset paths (`window.SGB`).
- `js/audio.js`: Zero-dependency Web Audio API 1930s swing BGM scheduler and cartoon SFX synthesizer.
- `js/boss.js`: 3-phase Boss AI, attack telegraphs, pink parryables, and hazard physics.
- `js/cuphead-hero.js`: Dedicated authentic 1930s Fleischer Cuphead character renderer (`window.SGB.CupheadHero`) covering all 12 hero poses, exact fingertip/mug-rim weapon origins, tapered Peashooter darts, EX Mega Blast, tilted-mug Super Art I beam, hit cross-sparks, and angel-ghost death animation.
- `js/renderer.js`: 60 FPS Canvas 2D renderer for hand-painted stage layers, proscenium curtain, pixel-faithful BOSS sprite, delegated Cuphead hero/weapons, VFX, and banners.
- `js/game.js`: Core gameplay loop, physics, Parry/EX/Super combat, multi-touch pointer routing, grading, and overlay controller.

## Assets

- `assets/boss_sheet.webp` (`320x320` x 13 frames) & `assets/boss_sheet.png`: Original 13-frame transparent BOSS sprite sheet (pixel-faithful, unchanged).
- `assets/boss_avatar.webp` (`256x256`): Original BOSS portrait used in HUD, Start Contract, Cut-in, Death Card, and favicon.
- `assets/frames/00_idle_1.png` .. `12_stun_2.png`: Individual `512x512` transparent source frames.
- `assets/bg_stage_p1.webp` (`1280x720`): Hand-painted Phase 1 twilight Inkwell carnival stage.
- `assets/bg_stage_rage.webp` (`1280x720`): Hand-painted Phase 2/3 crimson storm stage (horizon-aligned for smooth crossfade).
- `assets/stage_curtain.webp` (`1280x720` RGBA): Hand-painted foreground velvet theater proscenium frame.
- `assets/hero_icon.webp` (`256x256` RGBA): Hand-painted Cuphead hero emblem used on the Death Progress Track and Victory Scorecard.

## Boss Animation Frames (13 Frames Total)

All 13 transparent frames are packed into `assets/boss_sheet.webp` (`320x320` per frame):

| Action | Frames | Notes |
| :--- | :--- | :--- |
| Idle / Shrug (`idle`) | 3 | Ping-pong breathing loop (`0 -> 1 -> 0 -> 2`) |
| Charge / Glint (`charge`) | 2 | Early crouch glint to full lens flare |
| Air Drop (`air_drop`) | 3 | Mid-air flailing loop (`5 -> 6 -> 5 -> 7`) |
| Ground Smash (`smash`) | 2 | Initial touchdown to full squash impact |
| Rolling Ball (`roll`) | 1 | 60 FPS Canvas rotation with afterimages |
| Stunned (`stun`) | 2 | Swaying dazed loop with rotating stars |

## Deployment

This is a 100% static site with zero build step. Ensure `index.html`, `css/`, `js/`, and `assets/` are present at repository root, then enable **Settings -> Pages -> Deploy from a branch (`main` / root)**.
