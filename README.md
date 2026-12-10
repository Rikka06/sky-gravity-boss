# Sky Gravity Boss

A 1930s Cuphead-inspired 16:9 HTML5 Canvas boss-rush battle built with vanilla JavaScript, Web Audio API big-band swing synthesis, hand-painted stage art, and responsive mobile-first touch controls.

## Features (v3 Cuphead Boss & Hero Rebuild)

- **1930s Vintage Presentation**: Hand-painted Inkwell carnival stage backdrops (`bg_stage_p1.webp` crossfading into `bg_stage_rage.webp` across phases), foreground velvet proscenium curtain (`stage_curtain.webp`), behind-BOSS Phase 1/2/3 auras (golden rim spotlight, rising steam/sparks, tilted purple-gold gravity orbit rings), stage floor/wall decals, comic starburst callouts, subtle film grain/vignette, a dedicated `~98px` authentic 1930s Fleischer Cuphead hero (`js/cuphead-hero.js`), and pixel-faithful 13-frame real-photo BOSS sprite animation (`boss_sheet.webp`) with pixel-exact scale & foot normalization (`BOSS_FRAME_METRICS`).
- **Authentic Cuphead Animations**: 12 animated hero states including the pre-fight double pants-hike intro salute, jazz idle knee-bounce, rubber-hose run cycle, compact duck, 8-way finger-gun aim with 3-shape starburst muzzle flash, tucked spinning somersault jump, Pink Parry slap burst, billowing Smoke Bomb cloud dash, EX arched-back blast recoil, 90-degree tilted-mug Super Art I liquid energy torrent, hurt shock expression, and floating angel-ghost death sequence.
- **7-Skill 3-Phase Boss Combat**: Dynamic difficulty (`Simple` / `Regular`), 3 escalating phases (`100% -> 66% -> 33% -> 0%`), and 7 telegraphed Cuphead-style skills:
  - `METEOR_SLAM`: Floor bullseye slam with wood-fissure cracks, dual shockwaves (1 Pink Parryable), and flanking crimson floor geysers in Phase 2/3.
  - `PINBALL_RICOCHET`: Runway-telegraphed fiery roll with wall-dent crashes, arcing debris sparks (1 Pink), and giant aerial parabolic ricochets in Phase 2/3.
  - `PRISM_GLASSES_BEAM`: Twin-lens glint telegraph into `low_jump` beams terminating in glowing floor scorch fountains, Phase 2 `high_duck` beam + floor-skimming spark orbs, and Phase 3 cross-sweep + prism shards.
  - `GRAVITY_METEOR_SHOWER`: Overhead barrage cycling 3 patterns (Diagonal Rain, Pendulum Wave Curtain, Pincer V-Drop) with safe gaps and Pink parry chains.
  - `GRAVITY_WELL_RING`: Swirling gravity vortex pull detonating into expanding radial star rings (every 3rd orb Pink Parryable, staggered double-ring in Phase 2/3).
  - `BELLY_BOUNCE_BLITZ`: Parabolic hop-arc telegraph into chained Goopy-style hops (`2/3/4` bounces) popping out bouncy Pink parry stars on every landing.
  - `GRAVITY_PRESSURE_COMBO` (Phase 3 Climax): Sweeping triple floor geysers + twin radial fan volleys + feint slam into a generous stun reward window.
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
- `js/config.js`: Shared constants, palette, 13-frame animation map, pixel-measured `BOSS_FRAME_METRICS` normalization table, difficulty configs, skill/phase quotes, and asset paths (`window.SGB`).
- `js/audio.js`: Zero-dependency Web Audio API 1930s swing BGM scheduler and 26 synthesized cartoon SFX (including `vortexCharge`, `ringBurst`, `geyser`, `boingHop`, `laserScorch`, `pinballCrash`, `feintWhoosh`).
- `js/boss.js`: 7-skill 3-phase Boss AI, attack telegraphs, pink parryables, geysers, gravity vortex, floor/wall decals, and hazard physics.
- `js/cuphead-hero.js`: Dedicated authentic 1930s Fleischer Cuphead character renderer (`window.SGB.CupheadHero`) covering all 12 hero poses, exact fingertip/mug-rim weapon origins, tapered Peashooter darts, EX Mega Blast, tilted-mug Super Art I beam, hit cross-sparks, and angel-ghost death animation.
- `js/renderer.js`: 60 FPS Canvas 2D renderer for hand-painted stage layers, proscenium curtain, spring-normalized pixel-faithful BOSS sprite, behind-BOSS phase auras, decals/vortex/geysers/telegraphs, delegated Cuphead hero/weapons, comic starburst VFX, and banners.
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
