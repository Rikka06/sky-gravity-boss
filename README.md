# Sky Gravity Boss

A 16:9 side-scrolling HTML5 Canvas boss dodge game built for mobile touch controls and desktop keyboards.

## Controls

- **Mobile Touch**: Bottom-left Left/Right buttons to move; bottom-right Dash (invulnerability frames) and Double Jump buttons.
- **Keyboard**: `A` / `D` or Arrow Keys to move, `Space` / `W` / `Up` to jump (double jump supported), `Shift` / `J` / `K` to dash, `P` to pause.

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

Upload `assets/boss_sheet.webp` and `assets/boss_avatar.webp` into the `assets/` directory, then enable **Settings -> Pages -> Deploy from a branch (`main` / root)**.
