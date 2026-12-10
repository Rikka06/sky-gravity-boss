# Sky Gravity Boss

A 1930s Cuphead-inspired 16:9 HTML5 Canvas boss-rush battle built with vanilla JavaScript, 100% real-recorded Public Domain/CC0 acoustic big-band swing BGM & foley SFX, hand-painted stage art, and mobile-first virtual thumbstick touch controls.

## Features (v5 Preloader Gate, Mobile 60FPS & Force-Rotate)

- **Full 22/22 Asset Preloader Gate**: Locks Start until all 6 hand-painted/BOSS images (`Renderer.preloadAll` with GPU `img.decode()`) and all 16 real-recorded MP3s (`Audio.preloadAll` RAM prefetch with 1x auto-retry & 8s timeout) finish loading — displaying live progress (`#preloadBox`) and retry fallback on network error so the live BOSS and painted stage appear cleanly on frame 1 (never a blank/black placeholder).
- **Mobile 60FPS Optimization**: Zero `shadowBlur`, zero `backdrop-filter`, zero animated `box-shadow`, pre-baked stage+scrim+vignette offscreen caches, 4-edge proscenium curtain strips (`-61%` fill overdraw), `{ alpha: false, desynchronized: true }` canvas context, adaptive `960x540` (`0.75x`) portrait backing store (`1280x720` landscape/desktop), diff-throttled GPU `scaleX`/`scaleY` HUD bars, and zero hot-loop gradient allocations (`~0.39–0.43 ms/frame` average Phase 3 render time).
- **Dedicated 90deg Force-Rotate Landscape Mode**: Dedicated Force-Rotate buttons (`#btnStartRotate` on Start screen + `#btnRotate` in HUD) rotate the entire viewport 90 degrees clockwise on portrait/rotation-locked phones (including iOS Safari), applying full landscape UI, exact inverse rotated virtual thumbstick mapping (`dx = rawDy, dy = -rawDx`), and automatic pass-through (zero double-rotation) when physically rotated to landscape.

- **1930s Vintage Presentation**: Hand-painted Inkwell carnival stage backdrops (`bg_stage_p1.webp` crossfading into `bg_stage_rage.webp` across phases), foreground velvet proscenium curtain (`stage_curtain.webp`), behind-BOSS Phase 1/2/3 auras (golden rim spotlight, rising steam/sparks, tilted purple-gold gravity orbit rings), stage floor/wall decals, comic starburst callouts, subtle film grain/vignette, a dedicated `~98px` authentic 1930s Fleischer Cuphead hero (`js/cuphead-hero.js`), and pixel-faithful 13-frame real-photo BOSS sprite animation (`boss_sheet.webp`) with pixel-exact scale & foot normalization (`BOSS_FRAME_METRICS`).
- **100% Real-Recorded Acoustic & Foley Audio (Zero Electronic Synthesis)**: Live 18-piece studio big-band swing BGM (*"Blues for Mundy"*, United States Air Force Band *Airmen of Note*, Public Domain) with smooth Phase 1/2/3 tempo/energy nuance (`1.00x / 1.04x / 1.08x`), plus 15 genuine PD/CC0 real-world acoustic instrument & foley SFX recordings in `assets/audio/` (boxing bell, live brass fanfare stabs, lighthouse diaphone horn, live cartoon trombone smear, taiko bass drum, crash cymbal, snare, bow-string twang, steam engine blast, typewriter keys/ding, chimes) decoded via Web Audio API with zero oscillators or programmatic synth waveforms.
- **Mobile-First Ergonomics (`390x844` Portrait & `844x390` Landscape)**:
  - **Portrait**: Full-width vintage HUD cleanly ABOVE the strict 16:9 stage (100% unobstructed stage view) + spacious lower handheld touch deck with a floating-origin Virtual Thumbstick and ergonomic 3-button right-thumb arc.
  - **Landscape**: Sleek top HUD with `#btnAuto` Smart Aim toggle and translucent bottom-corner thumbstick & 3-button arc leaving `96.7%` of the stage open.
  - **Smart Platformer Sectors & 8-Way Smart Aim**: Thumbstick prevents accidental ducking during horizontal runs; Smart Aim (`智能`, default ON) automatically tracks the BOSS along the closest authentic Cuphead 8-way direction while respecting manual Up/Up-Diagonal and Duck overrides; Jump/Parry lights up with a live pink `.parry-cue` (`招架!`) whenever a parryable target is within range.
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
- **Authentic Cuphead Overlays**: Intro announcer banner, Phase II/III cinema cut-ins, Death Card with phase/skill taunts and horizontal Boss Progress Track (`hero_icon.webp`), `KNOCKOUT!` fanfare into Victory Scorecard (`S` to `C` grade; Simple capped at `B+`), and local best-record persistence.

## Controls

### Mobile Touch (Portrait Handheld Deck & Landscape Floating Controls)
- **Left Virtual Thumbstick (`#joystickZone`)**: Single-pointer capture with subtle floating origin and smart platformer angle sectors — run left/right smoothly without accidental ducking, push firmly straight down (`>42%` radius, `+-42 deg` cone) to Duck, or push up / up-diagonal to aim upward.
- **Right 3-Button Thumb Arc (`#actionZone`)**:
  - **Jump / Parry (`#btnJump`)**: Largest primary button; tap on ground to jump (release early for short-hop), or tap mid-air near pink targets to Parry Slap (pulses pink `招架!` via `.parry-cue` within `215px`, forgiving `0.24s` window + optional micro-haptics).
  - **Smoke Dash (`#btnDash`)**: Invulnerable smoke-bomb dash with radial cooldown wipe (`--cd-pct`).
  - **EX / Super (`#btnEx`)**: Low-profile when empty; glows cyan at `>= 1` card (EX Mega Blast) and pulsing gold at `5` cards (Super Art I).
- **Top HUD Buttons (`.hud-actions`)**: Smart/Directional Aim toggle (`智能` / `方向`), Force-Rotate (`#btnRotate`, also available on Start screen via `#btnStartRotate`), Fullscreen / landscape lock, Mute toggle, and Pause menu.

### Desktop Keyboard
- **Move / Aim / Duck**: `A` / `D` or `Left` / `Right` to run, `W` / `Up` to aim upward or diagonally, `S` / `Down` to duck under high laser sweeps.
- **Jump / Mid-Air Parry**: `Space` or `C`.
- **Smoke Bomb Dash**: `Shift`, `K`, or `L`.
- **EX / Super Art**: `X`, `U`, or `Enter` (`Enter` also starts from title).
- **Manual Shoot / Smart Aim Toggle**: Hold `J` or `Z` to shoot manually; press `F` or `Tab` to toggle Smart 8-Way Aim (`智能` / `方向`).
- **Pause / Mute**: `P` or `Esc` to pause/resume; `M` to mute/unmute audio.

## Project Structure

- `index.html`: 16:9 stage markup, portrait-external / landscape-overlay Cuphead HUD, mobile virtual thumbstick & 3-button arc, and full-viewport overlays.
- `css/cuphead.css`: 1930s parchment/ink styling, unobstructed portrait handheld deck, and translucent landscape corner controls.
- `js/config.js`: Shared constants, palette, 13-frame animation map, pixel-measured `BOSS_FRAME_METRICS` normalization table, difficulty configs, skill/phase quotes, and asset paths (`window.SGB`).
- `js/audio.js`: 100% real-recorded acoustic & foley Web Audio sample engine (`fetch -> decodeAudioData -> AudioBufferSourceNode`, zero electronic synthesis) playing looping live big-band swing BGM and 26 SFX cues from 16 PD/CC0 MP3 files in `assets/audio/`.
- `js/boss.js`: 7-skill 3-phase Boss AI, attack telegraphs, pink parryables, geysers, gravity vortex, floor/wall decals, and hazard physics.
- `js/cuphead-hero.js`: Dedicated authentic 1930s Fleischer Cuphead character renderer (`window.SGB.CupheadHero`) covering all 12 hero poses, exact fingertip/mug-rim weapon origins, tapered Peashooter darts, EX Mega Blast, tilted-mug Super Art I beam, hit cross-sparks, and angel-ghost death animation.
- `js/renderer.js`: 60 FPS Canvas 2D renderer for hand-painted stage layers, proscenium curtain, spring-normalized pixel-faithful BOSS sprite, behind-BOSS phase auras, decals/vortex/geysers/telegraphs, delegated Cuphead hero/weapons, comic starburst VFX, and banners.
- `js/game.js`: Core gameplay loop, physics, floating-origin virtual thumbstick, Smart 8-Way Aim, live `.parry-cue` & haptics, Parry/EX/Super combat, grading, and overlay controller.

## Assets

### Visual Assets (`assets/`)
- `assets/boss_sheet.webp` (`320x320` x 13 frames) & `assets/boss_sheet.png`: Original 13-frame transparent BOSS sprite sheet (pixel-faithful, unchanged).
- `assets/boss_avatar.webp` (`256x256`): Original BOSS portrait used in HUD, Start Contract, Cut-in, Death Card, and favicon.
- `assets/frames/00_idle_1.png` .. `12_stun_2.png`: Individual `512x512` transparent source frames.
- `assets/bg_stage_p1.webp` (`1280x720`): Hand-painted Phase 1 twilight Inkwell carnival stage.
- `assets/bg_stage_rage.webp` (`1280x720`): Hand-painted Phase 2/3 crimson storm stage (horizon-aligned for smooth crossfade).
- `assets/stage_curtain.webp` (`1280x720` RGBA): Hand-painted foreground velvet theater proscenium frame.
- `assets/hero_icon.webp` (`256x256` RGBA): Hand-painted Cuphead hero emblem used on the Death Progress Track and Victory Scorecard.

### Real-Recorded Acoustic & Foley Audio Assets (`assets/audio/`, 16 MP3s, 785 KB total, 100% Public Domain / CC0 via Wikimedia Commons)
- `bgm_jazz.mp3` (689 KB, 44s seamless loop): *"Blues for Mundy"*, USAF Band *Airmen of Note* live big-band swing (Public Domain).
- `sfx_pop.mp3` (CC0 wooden tap), `sfx_thwack.mp3` (CC0 live snare), `sfx_parry.mp3` (CC0 acoustic chime), `sfx_jump.mp3` (PD bow-string twang), `sfx_boing.mp3` (PD USAF *"Lassus Trombone"* live trombone smear), `sfx_whoosh.mp3` (CC0 recorded air puff), `sfx_steam.mp3` (PD steam engine hiss), `sfx_slam.mp3` (CC0 acoustic taiko drum), `sfx_thud.mp3` (PD dull thud), `sfx_crash.mp3` (PD live crash cymbal), `sfx_brass_hit.mp3` (PD USAF *"Adjutant's Call"* live brass stab), `sfx_brass_roar.mp3` (CC0 East Brother Island lighthouse foghorn), `sfx_bell.mp3` (CC0 metallic ring bell), `sfx_chime.mp3` (CC0 mechanical typewriter ding), `sfx_click.mp3` (PD vintage typewriter keystroke).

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
