(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  var FALLBACK_CONST = {
    CANVAS_W: 1280,
    CANVAS_H: 720,
    GROUND_Y: 616,
    PALETTE: {
      ink: '#140d0a',
      cream: '#f6ead4',
      gold: '#f5b82e',
      cyan: '#38bdf8',
      crimson: '#dc2626',
      parryPink: '#ff5ea8',
      parryCore: '#ffd6ea',
      amber: '#f59e0b',
      smoke: '#f1f5f9'
    }
  };

  // Authentic 1930s Fleischer Cuphead palette harmonized with assets/hero_icon.webp
  var ART = {
    ink: '#140d0a',
    porcelain: '#f8f2e4',
    porcelainBright: '#fffdf8',
    porcelainShade: '#e3d3b6',
    porcelainDeep: '#cbb694',
    cavity: '#d8c8ae',
    milk: '#fffcf3',
    milkEdge: '#efe3cb',
    strawWhite: '#fff8ee',
    strawRed: '#dc2626',
    strawRedDark: '#b91c1c',
    noseRed: '#ef233c',
    noseBright: '#ff758f',
    blush: 'rgba(238, 134, 110, 0.38)',
    shortsRed: '#dc2626',
    shortsBright: '#ef4444',
    shortsShade: '#991b1b',
    hoseBlack: '#16110e',
    hoseSheen: '#3d322c',
    gloveWhite: '#fffdf7',
    gloveShade: '#e7dcc8',
    shoeBrown: '#9c5120',
    shoeDark: '#733812',
    shoeLight: '#c77438',
    soleTan: '#d8ba93',
    mouthDark: '#6b1218',
    tongueRed: '#ef4444',
    cyanBright: '#67e8f9',
    cyanMain: '#38bdf8',
    cyanDeep: '#0284c7',
    cyanInk: '#0c2738',
    goldBright: '#fef08a',
    goldMain: '#f5b82e',
    parryPink: '#ff5ea8',
    parryCore: '#ffd6ea',
    smokeWhite: '#fbfdff',
    smokeBlue: '#bae6fd',
    smokeIce: '#e0f2fe',
    ghostBody: 'rgba(224, 242, 254, 0.88)',
    ghostShade: 'rgba(147, 197, 253, 0.60)',
    ghostWing: 'rgba(244, 250, 255, 0.94)',
    ghostInk: '#1e3a5f'
  };

  // Pre-allocated constants & scratch buffers to avoid per-frame GC churn on mobile
  var EMPTY_OPTS = {};
  var DASH_PARRY_RING = [16, 12];
  var DASH_PARRY_BURST = [12, 10];
  var DASH_EMPTY = [];
  var EYE_SPECS_NORM = [
    { cx: 0.6, cy: -1.4, rx: 6.8, ry: 10.6 },
    { cx: 10.6, cy: -1.5, rx: 6.9, ry: 10.9 }
  ];
  var EYE_SPECS_HURT = [
    { cx: 0.6, cy: -1.4, rx: 6.8, ry: 11.4 },
    { cx: 10.6, cy: -1.5, rx: 6.9, ry: 11.6 }
  ];
  var MILK_DROP_SPECS = [
    { dx: -10, baseY: -21, mul: 9, r: 2.8 },
    { dx: 4, baseY: -24, mul: 12, r: 3.4 },
    { dx: 14, baseY: -20, mul: 7, r: 2.5 }
  ];
  var SMOKE_DASH_PUFFS = [
    { ox: -22, oy: 8, r: 16, col: ART.smokeBlue },
    { ox: -18, oy: -12, r: 17, col: ART.smokeIce },
    { ox: 18, oy: -11, r: 16, col: ART.smokeWhite },
    { ox: 20, oy: 10, r: 15, col: ART.smokeBlue },
    { ox: -2, oy: -18, r: 18, col: ART.smokeWhite },
    { ox: -4, oy: 15, r: 17, col: ART.smokeIce },
    { ox: 2, oy: 0, r: 23, col: ART.smokeWhite }
  ];
  var _aimBuf = { ax: 1, ay: 0, angle: 0, facing: 1 };

  function getConst() {
    return SGB.CONST || FALLBACK_CONST;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function resolveTime(state, tOpt) {
    if (typeof tOpt === 'number' && !isNaN(tOpt)) return tOpt;
    var nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
    if (!state) return nowSec;
    if (state.gameState === 'START' || state.gameState === 'INTRO') {
      return nowSec;
    }
    if (typeof state.elapsed === 'number' && state.elapsed > 0) return state.elapsed;
    if (typeof state.time === 'number' && state.time > 0) return state.time;
    return nowSec;
  }

  function getAimVector(p) {
    var facing = (p && p.facing < 0) ? -1 : 1;
    if (p && p.ducking) {
      _aimBuf.ax = facing;
      _aimBuf.ay = 0;
      _aimBuf.angle = facing > 0 ? 0 : Math.PI;
      _aimBuf.facing = facing;
      return _aimBuf;
    }
    var ax = (p && typeof p.aimX === 'number') ? p.aimX : facing;
    var ay = (p && typeof p.aimY === 'number') ? p.aimY : 0;
    var len = Math.sqrt(ax * ax + ay * ay);
    if (len < 0.01) {
      ax = facing;
      ay = 0;
    } else {
      ax /= len;
      ay /= len;
    }
    _aimBuf.ax = ax;
    _aimBuf.ay = ay;
    _aimBuf.angle = Math.atan2(ay, ax);
    _aimBuf.facing = facing;
    return _aimBuf;
  }

  // =========================================================================
  // EXACT GEOMETRY EXPORTS: getMuzzlePos(player) & getSuperOrigin(player)
  // =========================================================================
  function getMuzzlePos(player) {
    var C = getConst();
    if (!player) {
      return { x: 280, y: C.GROUND_Y - 44 };
    }
    var aim = getAimVector(player);
    var facing = aim.facing;
    var ax = aim.ax;
    var ay = aim.ay;

    // 1. Ducking forward low muzzle
    if (player.ducking) {
      return {
        x: player.x + facing * 42,
        y: player.y - 21
      };
    }

    // 2. Super Art I open mug-rim origin
    if (player.superTimer > 0) {
      return getSuperOrigin(player);
    }

    // 3. EX Mega-Pea arched-back dual-glove thrust
    if (player.exPoseTimer > 0) {
      return {
        x: player.x + ax * 44,
        y: player.y - 46 + ay * 40
      };
    }

    // 4. Mid-air somersault aiming outward
    if (player.onGround === false) {
      return {
        x: player.x + ax * 41,
        y: player.y - 44 + ay * 39
      };
    }

    // 5. Standing / Running 8-way aiming
    if (ay < -0.85) {
      // Straight UP aim: finger-gun raised cleanly beside tilted mug rim
      return {
        x: player.x + facing * 18,
        y: player.y - 92
      };
    }
    if (ay < -0.35) {
      // Diagonal UP aim
      return {
        x: player.x + facing * 8 + ax * 37,
        y: player.y - 49 + ay * 37
      };
    }
    if (ay > 0.35) {
      // Diagonal/Straight DOWN aim
      return {
        x: player.x + facing * 7 + ax * 34,
        y: player.y - 43 + ay * 34
      };
    }
    // Horizontal forward aim
    return {
      x: player.x + facing * 44,
      y: player.y - 44
    };
  }

  function getSuperOrigin(player) {
    var C = getConst();
    if (!player) {
      return { x: 274, y: C.GROUND_Y - 58 };
    }
    var dir = (player.facing < 0) ? -1 : 1;
    return {
      x: player.x + dir * 34,
      y: player.y - 58
    };
  }

  // =========================================================================
  // REUSABLE 1930s CARTOON PRIMITIVES
  // =========================================================================
  function drawFourPointSparkle(ctx, x, y, outerR, rot, fill, strokeColor, lineWidth) {
    var innerR = outerR * 0.28;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var r = (i % 2 === 0) ? outerR : innerR;
      var a = (i * Math.PI) / 4;
      var px = Math.cos(a) * r;
      var py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth || 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStarPolygon(ctx, x, y, points, outerR, innerR, rot) {
    ctx.beginPath();
    var total = points * 2;
    for (var i = 0; i < total; i++) {
      var r = (i % 2 === 0) ? outerR : innerR;
      var a = (rot || 0) + (i * Math.PI) / points;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // Curved rubber-hose noodle limb with subtle charcoal highlight for 3D cartoon volume
  function drawRubberHoseLimb(ctx, x0, y0, cx, cy, x1, y1, thickness, isBack) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = thickness;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();

    if (!isBack) {
      ctx.strokeStyle = ART.hoseSheen;
      ctx.lineWidth = Math.max(1.4, thickness * 0.24);
      ctx.beginPath();
      ctx.moveTo(x0 + 0.8, y0 - 0.6);
      ctx.quadraticCurveTo(cx + 0.8, cy - 0.6, x1 + 0.6, y1 - 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // ANATOMICAL CUPHEAD PARTS: SHOES, SHORTS, TORSO, GLOVES, MUG HEAD
  // =========================================================================

  // Chunky warm-brown leather cartoon shoe + white cuffed sock
  // Anchor (x, y) is the ankle/heel base; sole rests cleanly at local y = +5.0 when rot = 0
  function drawCartoonShoe(ctx, x, y, facing, rot, isBack) {
    ctx.save();
    ctx.translate(x, y);
    if (facing < 0) ctx.scale(-1, 1);
    if (rot) ctx.rotate(rot);

    // 1) Cute white cuffed ankle sock
    ctx.fillStyle = isBack ? ART.porcelainShade : ART.porcelainBright;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-5.0, -7.2);
    ctx.quadraticCurveTo(0, -8.3, 5.0, -7.2);
    ctx.lineTo(5.6, -2.5);
    ctx.quadraticCurveTo(0, -1.2, -5.6, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2) Chunky warm-brown leather cartoon shoe with bulbous rounded toe
    ctx.fillStyle = isBack ? ART.shoeDark : ART.shoeBrown;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-7.2, -3.5);
    ctx.quadraticCurveTo(-8.8, 1.5, -6.5, 4.7);
    ctx.lineTo(10.8, 4.7);
    ctx.bezierCurveTo(17.2, 4.7, 17.8, -2.2, 12.4, -4.5);
    ctx.quadraticCurveTo(7.4, -6.3, 3.8, -3.4);
    ctx.quadraticCurveTo(-1.8, -2.2, -7.2, -3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3) Lighter tan rubber sole lip along the bottom
    ctx.fillStyle = isBack ? '#b8966e' : ART.soleTan;
    ctx.beginPath();
    ctx.moveTo(-6.4, 2.5);
    ctx.lineTo(11.8, 2.5);
    ctx.quadraticCurveTo(14.2, 2.5, 13.7, 4.4);
    ctx.lineTo(-6.0, 4.4);
    ctx.closePath();
    ctx.fill();

    // Crisp bottom sole ink line
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6.8, 4.7);
    ctx.lineTo(12.4, 4.7);
    ctx.stroke();

    // 4) Warm glossy leather highlight on bulbous toe cap
    if (!isBack) {
      ctx.fillStyle = ART.shoeLight;
      ctx.beginPath();
      ctx.ellipse(8.4, -1.6, 4.3, 1.9, 0.22, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 250, 240, 0.58)';
      ctx.beginPath();
      ctx.ellipse(9.8, -2.3, 2.1, 0.9, 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Module-level reusable silhouette path tracers (zero per-frame closures)
  function traceShortsPath(ctx, swTop, swBot, syTop, syBot) {
    ctx.beginPath();
    ctx.moveTo(-swTop, syTop);
    ctx.quadraticCurveTo(0, syTop + 2.4, swTop, syTop);
    ctx.quadraticCurveTo(swBot + 1.0, (syTop + syBot) * 0.52, swBot - 0.6, syBot);
    ctx.quadraticCurveTo(7.5, syBot + 2.0, 1.5, syBot - 1.2);
    ctx.quadraticCurveTo(0, syBot - 3.0, -1.5, syBot - 1.2);
    ctx.quadraticCurveTo(-7.5, syBot + 2.0, -swBot + 0.6, syBot);
    ctx.quadraticCurveTo(-swBot - 1.0, (syTop + syBot) * 0.52, -swTop, syTop);
    ctx.closePath();
  }

  function traceFingerGunPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(-4.2, -4.2);
    // Cocked-up thumb hammer
    ctx.bezierCurveTo(-3.2, -10.8, 0.8, -12.8, 2.8, -11.5);
    ctx.bezierCurveTo(4.6, -10.4, 4.0, -6.4, 3.2, -4.4);
    // Extended straight pointing index finger barrel reaching x = +17
    ctx.lineTo(14.0, -4.4);
    ctx.bezierCurveTo(17.8, -4.4, 18.0, 0.6, 14.0, 0.8);
    ctx.lineTo(4.2, 1.2);
    ctx.quadraticCurveTo(1.0, 6.8, -4.2, 4.8);
    ctx.closePath();
  }

  function traceExMouth(ctx) {
    ctx.beginPath();
    ctx.moveTo(-2.0, 8.8);
    ctx.quadraticCurveTo(6.0, 7.8, 13.6, 8.8);
    ctx.quadraticCurveTo(13.0, 16.4, 5.8, 16.6);
    ctx.quadraticCurveTo(-1.4, 16.2, -2.0, 8.8);
    ctx.closePath();
  }

  function traceGrinMouth(ctx) {
    ctx.beginPath();
    ctx.moveTo(-2.4, 9.2);
    ctx.quadraticCurveTo(5.8, 11.8, 13.6, 8.6);
    ctx.quadraticCurveTo(11.6, 15.6, 5.4, 15.8);
    ctx.quadraticCurveTo(-0.8, 15.2, -2.4, 9.2);
    ctx.closePath();
  }

  // Sleek black rubber-hose torso + authentic bright crimson-red Cuphead shorts
  function drawTorsoAndShorts(ctx, hipX, hipY, facing, opts) {
    opts = opts || EMPTY_OPTS;
    var shortsLift = opts.shortsLift || 0;
    var crouch = !!opts.crouch;
    var archBack = opts.archBack || 0;

    ctx.save();
    ctx.translate(hipX, hipY);
    if (facing < 0) ctx.scale(-1, 1);

    // 1) Sleek black rubber-hose torso (tapered vintage cartoon chest)
    var torsoTop = crouch ? -14 : -22.5;
    var torsoW = crouch ? 11.2 : 10.2;
    ctx.fillStyle = ART.hoseBlack;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-torsoW + 1, -2);
    ctx.bezierCurveTo(-torsoW - 1.4 - archBack, torsoTop * 0.45, -8.2 - archBack * 0.5, torsoTop, 0, torsoTop - 1.5);
    ctx.bezierCurveTo(9.2, torsoTop, torsoW + 1.4, torsoTop * 0.45, torsoW - 1, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle warm charcoal chest sheen so black torso reads crisply on dark stage areas
    ctx.fillStyle = ART.hoseSheen;
    ctx.beginPath();
    ctx.ellipse(3.5, torsoTop * 0.52, 3.0, Math.abs(torsoTop) * 0.28, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // 2) Authentic bright crimson-red Cuphead cartoon shorts with crisp flared leg cuffs
    var syTop = (crouch ? -6.2 : -8.8) - shortsLift;
    var syBot = (crouch ? 6.2 : 6.0) - shortsLift * 0.85;
    var swTop = crouch ? 13.4 : 12.0;
    var swBot = crouch ? 16.2 : 15.0;

    // Subtle recessed inner cuff shadow tucked strictly behind hem
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.ellipse(-7.5, syBot - 0.8, 5.2, 2.0, 0.06, 0, Math.PI * 2);
    ctx.ellipse(7.5, syBot - 0.8, 5.2, 2.0, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // Main vibrant crimson shorts silhouette
    ctx.fillStyle = ART.shortsRed;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.0;
    ctx.lineJoin = 'round';
    traceShortsPath(ctx, swTop, swBot, syTop, syBot);
    ctx.fill();

    // Cel shading on shorts
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ART.shortsShade;
    ctx.beginPath();
    ctx.ellipse(-9.5, syBot - 2, 8.2, 11, 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ART.shortsBright;
    ctx.beginPath();
    ctx.ellipse(5.8, (syTop + syBot) * 0.5 - 1.2, 5.0, 5.6, -0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp outer ink outline of shorts (re-trace outer silhouette after clip!)
    traceShortsPath(ctx, swTop, swBot, syTop, syBot);
    ctx.stroke();

    // Subtle waistband curve line
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-swTop + 1.6, syTop + 2.4);
    ctx.quadraticCurveTo(0, syTop + 4.4, swTop - 1.6, syTop + 2.4);
    ctx.stroke();

    ctx.restore();
  }

  // Oversized puffy white 4-finger cartoon glove (back / balancing / grabbing / slapping / ghost)
  function drawCartoonGlove(ctx, x, y, rot, scale, mode, isGhost) {
    var sc = scale || 1;
    var inkCol = isGhost ? ART.ghostInk : ART.ink;
    var whiteCol = isGhost ? ART.ghostWing : ART.gloveWhite;
    var shadeCol = isGhost ? ART.ghostShade : ART.gloveShade;

    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(sc, sc);

    ctx.strokeStyle = inkCol;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Flared wrist cuff
    ctx.fillStyle = whiteCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-6.2, 0, 3.2, 5.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (mode === 'open_slap') {
      // Wide open slapping 4-finger cartoon hand for Pink Parry Slap
      ctx.fillStyle = whiteCol;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-4, -5);
      ctx.bezierCurveTo(-1, -12.5, 5.5, -13, 4.5, -6.5);
      ctx.bezierCurveTo(11, -11, 15, -6, 9, -2.5);
      ctx.bezierCurveTo(15.5, -3, 15.5, 3, 9.2, 2.4);
      ctx.bezierCurveTo(13.5, 5.5, 10.5, 10, 4.5, 6.2);
      ctx.quadraticCurveTo(-1, 7.5, -4, 4.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (mode === 'grab') {
      // Gripping cartoon glove for Intro shorts-hike salute
      ctx.fillStyle = whiteCol;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(1.5, 0, 7.6, 6.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(6.8, -2.5, 3.2, 2.1, 0.15, 0, Math.PI * 2);
      ctx.ellipse(7.2, 0.8, 3.4, 2.1, 0, 0, Math.PI * 2);
      ctx.ellipse(6.2, 3.9, 3.0, 2.0, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Classic puffy 4-finger cartoon fist/mitt
      ctx.fillStyle = whiteCol;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(1.2, 0.2, 7.8, 7.1, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = shadeCol;
      ctx.beginPath();
      ctx.ellipse(1.2, 5.8, 8.2, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Re-trace outer fist silhouette before stroking
      ctx.beginPath();
      ctx.ellipse(1.2, 0.2, 7.8, 7.1, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Cute thumb bump on top-front
      ctx.fillStyle = whiteCol;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.ellipse(4.6, -5.0, 3.6, 2.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Finger curl divider notches
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(6.2, -1.2);
      ctx.lineTo(8.5, -0.8);
      ctx.moveTo(5.8, 2.4);
      ctx.lineTo(8.2, 2.4);
      ctx.stroke();
    }

    // Iconic 3 short black ink stitch lines on back of cartoon glove
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2.2, -2.5);
    ctx.lineTo(1.8, -1.9);
    ctx.moveTo(-2.4, 0.2);
    ctx.lineTo(2.0, 0.2);
    ctx.moveTo(-2.0, 2.8);
    ctx.lineTo(1.6, 2.2);
    ctx.stroke();

    ctx.restore();
  }

  // Unmistakable Cuphead FINGER-GUN white 4-finger cartoon glove!
  // Pointing index fingertip reaches (+17, -1.8) in local space along aimAngle!
  function drawFingerGunGlove(ctx, x, y, aimAngle, recoilPx, isShooting, facingHint) {
    var cosA = Math.cos(aimAngle);
    var flipY;
    if (Math.abs(cosA) < 0.12) {
      // Straight UP/DOWN: keep thumb cleanly oriented toward back side based on facing
      flipY = (facingHint < 0) ? -1 : 1;
    } else {
      flipY = cosA < 0 ? -1 : 1;
    }
    var rec = recoilPx || 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(aimAngle);
    ctx.scale(1, flipY);
    ctx.translate(-rec, 0);

    ctx.strokeStyle = ART.ink;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1) Flared white wrist cuff
    ctx.fillStyle = ART.gloveWhite;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-8.5, -5.2);
    ctx.quadraticCurveTo(-5.5, -6.5, -3.2, -4.6);
    ctx.lineTo(-3.2, 4.8);
    ctx.quadraticCurveTo(-5.5, 6.6, -8.5, 5.2);
    ctx.quadraticCurveTo(-9.8, 0, -8.5, -5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2) Curled lower fingers tucked snugly under the palm
    ctx.fillStyle = ART.gloveShade;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(4.8, 5.5, 4.4, 2.7, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ART.gloveWhite;
    ctx.beginPath();
    ctx.ellipse(6.5, 2.8, 4.6, 2.8, 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3) Puffy main palm + extended pointing index finger + cocked-up thumb hammer
    ctx.fillStyle = ART.gloveWhite;
    ctx.lineWidth = 2.7;
    traceFingerGunPath(ctx);
    ctx.fill();

    // Soft bottom palm cel shading
    ctx.save();
    ctx.clip();
    ctx.fillStyle = ART.gloveShade;
    ctx.beginPath();
    ctx.ellipse(0, 5.2, 8.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Re-trace full finger-gun outline so thumb & index finger have crisp ink borders
    traceFingerGunPath(ctx);
    ctx.stroke();

    // 4) Iconic 3 black stitch lines on back of Cuphead's glove
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-1.8, -2.0);
    ctx.lineTo(2.4, -1.6);
    ctx.moveTo(-2.0, 0.6);
    ctx.lineTo(2.2, 0.6);
    ctx.moveTo(-1.6, 3.0);
    ctx.lineTo(1.8, 2.6);
    ctx.stroke();

    // Subtle energized cyan tip glint while shooting
    if (isShooting) {
      ctx.fillStyle = 'rgba(103, 232, 249, 0.58)';
      ctx.beginPath();
      ctx.arc(16.6, -1.8, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // =========================================================================
  // 3-SHAPE AUTHENTIC CARTOON STARBURST MUZZLE FLASH
  // =========================================================================
  function drawMuzzleFlash(ctx, x, y, aimAngle, flashTimer, muzzleIdx, t) {
    if (!(flashTimer > 0)) return;
    var variant = Math.abs(Math.floor(muzzleIdx || 0)) % 3;
    var life = clamp(flashTimer / 0.065, 0.35, 1.2);
    var sc = 0.75 + life * 0.42;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(aimAngle);
    ctx.scale(sc, sc);

    // Outer luminous cyan bloom
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.beginPath();
    ctx.arc(6, 0, 17.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineJoin = 'round';

    if (variant === 0) {
      // Variant 0: Crisp asymmetric 4-point cartoon diamond starburst
      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.lineTo(7, -5.6);
      ctx.lineTo(4, -17.5);
      ctx.lineTo(-1.5, -5);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-1.5, 5);
      ctx.lineTo(4, 17.5);
      ctx.lineTo(7, 5.6);
      ctx.closePath();
      ctx.fillStyle = ART.cyanMain;
      ctx.fill();
      ctx.strokeStyle = ART.cyanInk;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(15.5, 0);
      ctx.lineTo(5, -3);
      ctx.lineTo(3.5, -10.5);
      ctx.lineTo(0.5, -3);
      ctx.lineTo(-4.5, 0);
      ctx.lineTo(0.5, 3);
      ctx.lineTo(3.5, 10.5);
      ctx.lineTo(5, 3);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.fillStyle = ART.cyanBright;
      ctx.strokeStyle = ART.cyanInk;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(17, -10.5, 2.3, 0, Math.PI * 2);
      ctx.arc(16, 11, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (variant === 1) {
      // Variant 1: Punchy 6-point comic starburst
      drawStarPolygon(ctx, 5, 0, 6, 17.5, 6.4, 0.25 + (t || 0) * 6);
      ctx.fillStyle = ART.cyanBright;
      ctx.fill();
      ctx.strokeStyle = ART.cyanInk;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      drawStarPolygon(ctx, 5, 0, 6, 9.8, 3.8, -0.2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else {
      // Variant 2: Swept chevron-crescent 5-point cartoon flare
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(10, -4, 9, -15.5);
      ctx.quadraticCurveTo(3, -7, -6, -8.5);
      ctx.quadraticCurveTo(-1, 0, -6, 8.5);
      ctx.quadraticCurveTo(3, 7, 9, 15.5);
      ctx.quadraticCurveTo(10, 4, 22, 0);
      ctx.closePath();
      ctx.fillStyle = ART.cyanMain;
      ctx.fill();
      ctx.strokeStyle = ART.cyanInk;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawFourPointSparkle(ctx, 6, 0, 10.5, 0, '#ffffff', null, 0);
    }

    ctx.restore();
  }

  // =========================================================================
  // MUSEUM-GRADE AUTHENTIC PORCELAIN CUPHEAD MUG HEAD
  // Right-facing local space: mug center (0, 0), width ~41px, height ~38px
  // Handle on -X (back), huge overlapping oval pie-cut eyes + red nose on +X
  // =========================================================================
  function drawMugHead(ctx, x, y, facing, opts) {
    opts = opts || {};
    var tilt = opts.tilt || 0;
    var lookX = (typeof opts.lookX === 'number') ? opts.lookX : facing;
    var lookY = (typeof opts.lookY === 'number') ? opts.lookY : 0;
    var localLookX = lookX * facing;
    var strawBend = opts.strawBend || 0;
    var strawTuck = !!opts.strawTuck;
    var milkSlosh = opts.milkSlosh || 0;
    var milkSplash = opts.milkSplash || 0;
    var expression = opts.expression || 'idle'; // idle | shoot | intro | duck | ex | super | hurt | ghost
    var scaleX = opts.scaleX || 1;
    var scaleY = opts.scaleY || 1;
    var t = opts.t || 0;
    var isGhost = (expression === 'ghost');

    var inkCol = isGhost ? ART.ghostInk : ART.ink;
    var bodyCol = isGhost ? ART.ghostBody : ART.porcelain;
    var shadeCol = isGhost ? ART.ghostShade : ART.porcelainShade;
    var rimHiCol = isGhost ? '#ffffff' : ART.porcelainBright;

    ctx.save();
    ctx.translate(x, y);
    if (facing < 0) ctx.scale(-1, 1);
    if (tilt) ctx.rotate(tilt);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // -----------------------------------------------------------------------
    // 1) CURVED PORCELAIN MUG HANDLE (back side, true hollow cutout via evenodd)
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-18.5, -10.2);
    ctx.bezierCurveTo(-34.2, -12.0, -35.2, 12.6, -16.2, 12.0);
    ctx.lineTo(-15.0, 6.4);
    ctx.bezierCurveTo(-27.8, 7.4, -27.2, -6.0, -18.2, -4.6);
    ctx.closePath();

    ctx.fillStyle = isGhost ? ART.ghostBody : '#f2e6d1';
    ctx.fill('evenodd');

    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-18.8, -10.0);
    ctx.bezierCurveTo(-34.0, -11.6, -35.0, 12.4, -16.2, 11.8);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-18.6, -4.6);
    ctx.bezierCurveTo(-27.2, -6.0, -27.8, 7.2, -16.4, 6.4);
    ctx.stroke();

    if (!isGhost) {
      ctx.strokeStyle = ART.porcelainBright;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-22.5, -8.5);
      ctx.bezierCurveTo(-29.5, -7.4, -30.2, 2.4, -26.2, 7.2);
      ctx.stroke();
    }
    ctx.restore();

    // -----------------------------------------------------------------------
    // 2) MAIN CURVED PORCELAIN MUG BOWL
    // -----------------------------------------------------------------------
    ctx.beginPath();
    ctx.moveTo(-20.4, -14.2);
    ctx.bezierCurveTo(-21.6, 4.6, -14.5, 18.2, 0, 18.6);
    ctx.bezierCurveTo(15.0, 18.2, 21.6, 4.6, 20.4, -14.2);
    ctx.closePath();

    ctx.fillStyle = bodyCol;
    ctx.fill();

    // Warm cel-shading crescent on back-bottom + porcelain gleam on front
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shadeCol;
    ctx.beginPath();
    ctx.moveTo(-22, -14);
    ctx.bezierCurveTo(-19, 4.5, -8.5, 14.2, 14.5, 15.2);
    ctx.lineTo(23, 23);
    ctx.lineTo(-25, 23);
    ctx.closePath();
    ctx.fill();

    if (!isGhost) {
      ctx.fillStyle = ART.porcelainBright;
      ctx.beginPath();
      ctx.ellipse(13.2, -3.5, 5.8, 12.0, -0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp outer porcelain bowl outline
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(-20.4, -14.2);
    ctx.bezierCurveTo(-21.6, 4.6, -14.5, 18.2, 0, 18.6);
    ctx.bezierCurveTo(15.0, 18.2, 21.6, 4.6, 20.4, -14.2);
    ctx.stroke();

    // -----------------------------------------------------------------------
    // 3) ELLIPTICAL TOP RIM, INTERIOR CAVITY & SLOSHING CREAMY MILK
    // -----------------------------------------------------------------------
    ctx.fillStyle = rimHiCol;
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.ellipse(0, -14.2, 20.5, 5.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner hollow mug cavity + milk
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -14.2, 17.2, 3.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = isGhost ? 'rgba(186, 230, 253, 0.72)' : ART.cavity;
    ctx.fill();
    ctx.clip();

    if (expression === 'super') {
      // Glowing cyan-white energy milk surging out of the mug during Super Art I
      ctx.fillStyle = ART.cyanBright;
      ctx.beginPath();
      ctx.ellipse(0, -13.4, 17.0, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(2, -13.6, 12.2, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      var sl = clamp(milkSlosh, -3.5, 3.5);
      ctx.fillStyle = isGhost ? 'rgba(240, 249, 255, 0.92)' : ART.milk;
      ctx.beginPath();
      ctx.moveTo(-19, -13.6 + sl * 0.45);
      ctx.quadraticCurveTo(0, -15.8 - Math.abs(sl) * 0.28, 19, -13.6 - sl * 0.45);
      ctx.lineTo(19, -8);
      ctx.lineTo(-19, -8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isGhost ? '#bae6fd' : ART.milkEdge;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-16, -13.4 + sl * 0.35);
      ctx.quadraticCurveTo(0, -15.1, 16, -13.4 - sl * 0.35);
      ctx.stroke();
    }
    ctx.restore();

    // Inner back rim arc
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.ellipse(0, -14.2, 17.2, 3.8, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    // -----------------------------------------------------------------------
    // 4) BOLD BENT RED-AND-WHITE CANDY-STRIPED STRAW (inside mug!)
    // -----------------------------------------------------------------------
    drawBentStraw(ctx, -4.5, -13.8, strawBend, strawTuck, isGhost, inkCol);

    // Front porcelain rim lip drawn OVER straw base so straw visibly emerges from inside cup
    ctx.strokeStyle = rimHiCol;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.ellipse(0, -13.9, 18.6, 4.5, 0, 0.08, Math.PI - 0.08);
    ctx.stroke();

    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.ellipse(0, -14.2, 17.2, 3.8, 0, 0.06, Math.PI - 0.06);
    ctx.stroke();

    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.ellipse(0, -14.2, 20.5, 5.7, 0, 0.02, Math.PI - 0.02);
    ctx.stroke();

    // Playful creamy milk splash droplets popping above rim on hurt / EX / jump
    if (milkSplash > 0 && !isGhost) {
      ctx.fillStyle = ART.milk;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 1.8;
      var sp = milkSplash;
      for (var di = 0; di < MILK_DROP_SPECS.length; di++) {
        var md = MILK_DROP_SPECS[di];
        ctx.beginPath();
        ctx.arc(md.dx, md.baseY - sp * md.mul, md.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // -----------------------------------------------------------------------
    // 5) FACIAL FEATURES: HUGE OVERLAPPING OVAL EYES, PIE-CUT PUPILS, RED NOSE
    // -----------------------------------------------------------------------
    drawCupheadFace(ctx, localLookX, lookY, expression, isGhost, inkCol, t);

    ctx.restore();
  }

  function drawBentStraw(ctx, baseX, baseY, bendOffset, isTucked, isGhost, inkCol) {
    var stemAngle = (isTucked ? -0.66 : -0.32) + clamp(bendOffset, -0.32, 0.32);
    var stemLen = isTucked ? 11.5 : 16.2;
    var tipAngle = (isTucked ? -0.94 : -0.84) + clamp(bendOffset * 0.45, -0.25, 0.25);
    var tipLen = isTucked ? 10.0 : 12.8;
    var halfW = 4.0;

    var whiteCol = isGhost ? 'rgba(244, 250, 255, 0.94)' : ART.strawWhite;
    var redCol = isGhost ? 'rgba(125, 211, 252, 0.85)' : ART.strawRed;
    var redDark = isGhost ? 'rgba(56, 189, 248, 0.9)' : ART.strawRedDark;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(stemAngle);

    // Lower straw stem
    ctx.fillStyle = whiteCol;
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.rect(-halfW, -stemLen, halfW * 2, stemLen + 1.4);
    ctx.fill();

    // Bold candy-red diagonal stripes along lower stem
    ctx.save();
    ctx.clip();
    ctx.fillStyle = redCol;
    ctx.beginPath();
    ctx.moveTo(-halfW - 1, -2.2);
    ctx.lineTo(halfW + 1, -4.4);
    ctx.lineTo(halfW + 1, -8.8);
    ctx.lineTo(-halfW - 1, -6.6);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-halfW - 1, -11.4);
    ctx.lineTo(halfW + 1, -13.6);
    ctx.lineTo(halfW + 1, -17.4);
    ctx.lineTo(-halfW - 1, -15.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(-halfW, 0.6);
    ctx.lineTo(-halfW, -stemLen);
    ctx.moveTo(halfW, 0.6);
    ctx.lineTo(halfW, -stemLen);
    ctx.stroke();

    // Bend elbow joint
    ctx.translate(0, -stemLen);
    ctx.fillStyle = redCol;
    ctx.beginPath();
    ctx.arc(0, 0, halfW + 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Upper bent straw tip
    ctx.rotate(tipAngle);
    ctx.fillStyle = whiteCol;
    ctx.beginPath();
    ctx.rect(-halfW, -tipLen, halfW * 2, tipLen + 0.5);
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = redCol;
    ctx.beginPath();
    ctx.moveTo(-halfW - 1, -3.4);
    ctx.lineTo(halfW + 1, -5.4);
    ctx.lineTo(halfW + 1, -9.8);
    ctx.lineTo(-halfW - 1, -7.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(-halfW, 0);
    ctx.lineTo(-halfW, -tipLen);
    ctx.moveTo(halfW, 0);
    ctx.lineTo(halfW, -tipLen);
    ctx.stroke();

    // Elliptical open tip of straw
    ctx.fillStyle = redDark;
    ctx.beginPath();
    ctx.ellipse(0, -tipLen, halfW, 1.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.1;
    ctx.stroke();

    // Subtle accordion bend-crease lines right at the joint
    ctx.rotate(-tipAngle * 0.5);
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(-halfW + 0.9, -1.2);
    ctx.lineTo(halfW - 0.9, -1.2);
    ctx.moveTo(-halfW + 0.9, 1.2);
    ctx.lineTo(halfW - 0.9, 1.2);
    ctx.stroke();

    ctx.restore();
  }

  function drawCupheadFace(ctx, localLookX, lookY, expression, isGhost, inkCol, t) {
    // Soft warm peach cheek blush below outer eyes
    if (!isGhost) {
      ctx.fillStyle = ART.blush;
      ctx.beginPath();
      ctx.ellipse(-4.6, 5.8, 4.0, 2.3, 0.12, 0, Math.PI * 2);
      ctx.ellipse(15.6, 5.0, 3.4, 2.1, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // -----------------------------------------------------------------------
    // A) ICONIC HUGE OVERLAPPING VERTICAL OVAL EYES & BOLD PIE-CUT PUPILS
    // -----------------------------------------------------------------------
    if (expression === 'super') {
      // Squeezed fiercely shut "> <" straining 1930s cartoon eyes
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-3.4, -6.2);
      ctx.lineTo(3.8, -1.6);
      ctx.lineTo(-3.4, 2.8);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(15.6, -6.2);
      ctx.lineTo(9.0, -1.6);
      ctx.lineTo(15.6, 2.8);
      ctx.stroke();
    } else if (expression === 'ghost') {
      // Peaceful sleeping curved crescent eyes
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(1.2, -1.2, 4.8, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11.4, -1.2, 4.8, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else {
      var isHurt = (expression === 'hurt');
      var isBattle = (expression === 'shoot' || expression === 'ex' || expression === 'duck');
      var pupilXOff = clamp(localLookX * 2.1, -2.0, 2.6);
      var pupilYOff = clamp(lookY * 3.0, -3.4, 2.8);

      var eyes = isHurt ? EYE_SPECS_HURT : EYE_SPECS_NORM;

      for (var ei = 0; ei < 2; ei++) {
        var e = eyes[ei];
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Clip pupil & fierce eyelids cleanly inside each tall oval eye
        ctx.save();
        ctx.clip();

        // Bold tall-oval black PIE-CUT (Pac-Man) pupil so wedge reads clearly on mobile!
        var px = e.cx + pupilXOff + (ei === 0 ? 0.9 : -0.3);
        var py = e.cy + pupilYOff;
        var prx = isHurt ? 2.5 : 3.8;
        var pry = isHurt ? 3.5 : 5.7;

        if (isHurt) {
          px += Math.sin(t * 58 + ei * 2) * 0.7;
        }

        ctx.fillStyle = inkCol;
        ctx.beginPath();
        ctx.moveTo(px, py);
        var wStart = -0.52;
        var wEnd = 0.44;
        ctx.ellipse(px, py, prx, pry, 0, wEnd, wStart + Math.PI * 2);
        ctx.closePath();
        ctx.fill();

        // Determined battle eyelid dip during shooting / EX / ducking
        if (isBattle) {
          var lidY = e.cy - e.ry + (expression === 'ex' ? 4.8 : 3.3);
          var slant = (ei === 0) ? 2.4 : -2.2;
          ctx.fillStyle = ART.porcelain;
          ctx.beginPath();
          ctx.moveTo(e.cx - e.rx - 2, e.cy - e.ry - 3);
          ctx.lineTo(e.cx + e.rx + 2, e.cy - e.ry - 3);
          ctx.lineTo(e.cx + e.rx + 2, lidY + slant);
          ctx.lineTo(e.cx - e.rx - 2, lidY - slant);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = inkCol;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(e.cx - e.rx - 1, lidY - slant);
          ctx.lineTo(e.cx + e.rx + 1, lidY + slant);
          ctx.stroke();
        }
        ctx.restore();

        // Re-trace tall oval eye silhouette before stroking outer eye border
        ctx.beginPath();
        ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, 0, Math.PI * 2);
        ctx.strokeStyle = inkCol;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // Expressive curved eyebrows above the overlapping oval eyes
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      if (isHurt) {
        ctx.beginPath();
        ctx.moveTo(-4.4, -10.8);
        ctx.quadraticCurveTo(0.4, -14.2, 4.8, -12.4);
        ctx.moveTo(7.8, -12.6);
        ctx.quadraticCurveTo(11.6, -14.4, 15.8, -10.8);
        ctx.stroke();
      } else if (isBattle) {
        ctx.beginPath();
        ctx.moveTo(-4.8, -11.0);
        ctx.quadraticCurveTo(1.2, -11.8, 5.6, -8.5);
        ctx.moveTo(7.2, -8.5);
        ctx.quadraticCurveTo(11.6, -11.8, 16.6, -11.2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(-4.6, -10.2);
        ctx.quadraticCurveTo(0.8, -14.0, 5.0, -10.8);
        ctx.moveTo(7.6, -11.0);
        ctx.quadraticCurveTo(11.6, -14.1, 16.2, -10.2);
        ctx.stroke();
      }
    }

    // -----------------------------------------------------------------------
    // B) SIGNATURE BRIGHT RED ROUND/OVAL BUTTON NOSE
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.fillStyle = isGhost ? 'rgba(251, 113, 133, 0.72)' : ART.noseRed;
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(7.5, 4.7, 4.5, 3.3, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute crisp shine highlight dot on red nose
    ctx.fillStyle = '#fff5f7';
    ctx.beginPath();
    ctx.ellipse(6.4, 3.6, 1.5, 0.95, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // -----------------------------------------------------------------------
    // C) EXPRESSIVE CARTOON MOUTH
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.strokeStyle = inkCol;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (expression === 'hurt') {
      // Shocked "O" cartoon mouth
      ctx.fillStyle = ART.mouthDark;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.ellipse(5.8, 11.8, 3.9, 4.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = ART.tongueRed;
      ctx.beginPath();
      ctx.ellipse(5.8, 14.4, 2.6, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.ellipse(5.8, 11.8, 3.9, 4.6, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (expression === 'ex') {
      // Wide open heroic battle shout
      ctx.fillStyle = ART.mouthDark;
      ctx.lineWidth = 2.4;
      traceExMouth(ctx);
      ctx.fill();

      ctx.save();
      ctx.clip();
      ctx.fillStyle = ART.tongueRed;
      ctx.beginPath();
      ctx.ellipse(5.8, 15.8, 5.4, 2.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, 7.4, 18, 3.0);
      ctx.restore();

      traceExMouth(ctx);
      ctx.stroke();
    } else if (expression === 'super') {
      // Tightly clenched straining battle grit
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(-1.8, 10.0);
      ctx.quadraticCurveTo(6.0, 8.4, 13.4, 10.0);
      ctx.quadraticCurveTo(12.2, 14.8, 5.8, 15.0);
      ctx.quadraticCurveTo(-0.6, 14.8, -1.8, 10.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-0.5, 12.2);
      ctx.lineTo(12.2, 12.2);
      ctx.moveTo(5.8, 9.2);
      ctx.lineTo(5.8, 14.8);
      ctx.stroke();
    } else if (expression === 'ghost') {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(5.8, 10.2, 3.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else if (expression === 'shoot' || expression === 'duck') {
      // Confident sleek battle toothy grin (clean single center divider)
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-1.6, 9.4);
      ctx.quadraticCurveTo(6.2, 11.2, 13.4, 8.8);
      ctx.quadraticCurveTo(12.0, 14.5, 5.6, 14.8);
      ctx.quadraticCurveTo(-0.4, 14.4, -1.6, 9.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(3.4, 10.4);
      ctx.lineTo(3.2, 14.4);
      ctx.moveTo(8.4, 10.1);
      ctx.lineTo(8.2, 14.1);
      ctx.stroke();
    } else {
      // Iconic cheerful Cuphead grin (clean open happy smile with subtle tongue & dimples!)
      ctx.fillStyle = ART.mouthDark;
      ctx.lineWidth = 2.2;
      traceGrinMouth(ctx);
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Cute warm red tongue peeking on cheerful grin
      ctx.fillStyle = ART.tongueRed;
      ctx.beginPath();
      ctx.ellipse(5.8, 15.2, 4.8, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Clean white upper teeth band (readable at any scale!)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-3, 8.5);
      ctx.quadraticCurveTo(5.8, 11.4, 14.5, 8.2);
      ctx.lineTo(14.5, 11.6);
      ctx.quadraticCurveTo(5.8, 13.4, -3, 11.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      traceGrinMouth(ctx);
      ctx.stroke();

      // Cute cheek dimple tick marks at smile corners
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-3.2, 8.2);
      ctx.quadraticCurveTo(-2.2, 9.4, -3.0, 10.4);
      ctx.moveTo(14.4, 7.6);
      ctx.quadraticCurveTo(13.6, 8.7, 14.2, 9.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // POSE 1: INTRO PANTS-HIKE SALUTE (2x bouncy hike + snap to battle stance)
  // =========================================================================
  function drawIntroPantsHike(ctx, p, facing, introProg, t) {
    var pr = clamp(introProg, 0, 1);
    var hike = 0;
    var dip = 0;
    var snap = 0;

    if (pr < 0.34) {
      var u1 = pr / 0.34;
      if (u1 < 0.32) {
        dip = Math.sin((u1 / 0.32) * Math.PI) * 5.2;
      } else {
        hike = Math.sin(((u1 - 0.32) / 0.68) * Math.PI) * 7.5;
      }
    } else if (pr < 0.70) {
      var u2 = (pr - 0.34) / 0.36;
      if (u2 < 0.28) {
        dip = Math.sin((u2 / 0.28) * Math.PI) * 5.6;
      } else {
        hike = Math.sin(((u2 - 0.28) / 0.72) * Math.PI) * 9.0;
      }
    } else {
      snap = clamp((pr - 0.70) / 0.30, 0, 1);
    }

    var sx = 1 + dip * 0.018 - hike * 0.010;
    var sy = 1 - dip * 0.018 + hike * 0.012;
    var hipY = -32 + dip * 0.75 - hike * 0.45;
    var kneeBend = 5.0 + dip * 0.9 - hike * 0.35;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sx, sy);

    // 1) Planted bouncy rubber-hose legs & chunky brown shoes
    var backFootX = -facing * 9.5;
    var frontFootX = facing * 9.5;
    drawRubberHoseLimb(ctx, -facing * 6, hipY + 4, -facing * (9 + kneeBend * 0.65), (hipY - 4) * 0.5, backFootX, -5.5, 7.2, true);
    drawCartoonShoe(ctx, backFootX, -5, facing, -facing * hike * 0.016, true);

    drawRubberHoseLimb(ctx, facing * 6, hipY + 4, facing * (10 + kneeBend * 0.6), (hipY - 4) * 0.5, frontFootX, -5.5, 7.4, false);
    drawCartoonShoe(ctx, frontFootX, -5, facing, 0, false);

    // 2) Torso & hiking crimson shorts
    drawTorsoAndShorts(ctx, 0, hipY, facing, { shortsLift: hike * 0.62 });

    // 3) Oversized porcelain mug head with cheeky grin & bouncy straw
    var headY = hipY - 34.5 - hike * 0.22;
    var headTilt = -facing * (hike * 0.016 - dip * 0.012);
    drawMugHead(ctx, 0, headY, facing, {
      tilt: headTilt,
      lookX: facing,
      lookY: hike > 3 ? -0.15 : 0,
      strawBend: -hike * 0.026 + dip * 0.02,
      milkSlosh: (hike - dip) * 0.25,
      expression: snap > 0.55 ? 'shoot' : 'intro',
      t: t
    });

    // 4) Both white gloves firmly clutching outer edges of his red shorts waistband!
    var shoulderY = hipY - 16.0;
    if (snap < 0.05) {
      var grabY = hipY - 6.2 - hike * 0.64;
      // Back arm bowed outward at elbow, glove gripping left waistband corner
      drawRubberHoseLimb(ctx, -facing * 8, shoulderY, -facing * 24, shoulderY + 6, -facing * 13.5, grabY, 6.8, true);
      drawCartoonGlove(ctx, -facing * 13.5, grabY, facing > 0 ? 0.22 : Math.PI - 0.22, 0.96, 'grab', false);

      // Front arm bowed outward at elbow, glove gripping right waistband corner
      drawRubberHoseLimb(ctx, facing * 8, shoulderY, facing * 24, shoulderY + 6, facing * 13.5, grabY, 7.0, false);
      drawCartoonGlove(ctx, facing * 13.5, grabY, facing > 0 ? Math.PI - 0.22 : 0.22, 0.98, 'grab', false);

      if (hike > 5.2) {
        drawFourPointSparkle(ctx, facing * 26, headY - 14, 9.5, t * 5, ART.goldBright, ART.ink, 1.8);
      }
    } else {
      // Smooth snap-in to battle stance
      var backHandX = lerp(-facing * 13.5, -facing * 16.5, snap);
      var backHandY = lerp(hipY - 6, hipY - 2, snap);
      drawRubberHoseLimb(ctx, -facing * 8, shoulderY, -facing * 22, shoulderY + 8, backHandX, backHandY, 6.8, true);
      drawCartoonGlove(ctx, backHandX, backHandY, facing > 0 ? 0.6 : Math.PI - 0.6, 0.94, 'fist', false);

      var frontAimAngle = facing > 0 ? 0 : Math.PI;
      var wristX = lerp(facing * 13.5, facing * 27, snap);
      var wristY = lerp(hipY - 6, -43, snap);
      drawRubberHoseLimb(ctx, facing * 8, shoulderY, facing * 18, shoulderY + 6 * (1 - snap), wristX, wristY, 7.0, false);
      drawFingerGunGlove(ctx, wristX, wristY, frontAimAngle, 0, false, facing);

      if (snap > 0.65 && snap < 0.96) {
        drawFourPointSparkle(ctx, facing * 45, -45, 11 * Math.sin(((snap - 0.65) / 0.31) * Math.PI), t * 10, '#ffffff', ART.ink, 1.8);
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // POSE 2 & 3 & 4: 1930s JAZZ IDLE BOUNCE & RUBBER-HOSE RUN CYCLE + 8-WAY AIM
  // =========================================================================
  function drawStandingOrRunning(ctx, p, facing, aim, isMoving, runCycle, t) {
    var ax = aim.ax;
    var ay = aim.ay;
    var aimAngle = aim.angle;
    var isShooting = !!(p.shooting || (p.muzzleFlash && p.muzzleFlash > 0));
    var isHurt = !!((p.hurtTimer && p.hurtTimer > 0) || (p.hurtAnim && p.hurtAnim > 0));
    var recoil = clamp(p.shotRecoil || 0, 0, 1);

    // Squash & stretch (physics + landing settle + dash exit lunge)
    var baseSX = (typeof p.squashX === 'number') ? p.squashX : (p.scaleX || 1);
    var baseSY = (typeof p.squashY === 'number') ? p.squashY : (p.scaleY || 1);
    var landRatio = clamp((p.landTimer || 0) / 0.16, 0, 1);
    var dashExitRatio = clamp((p.dashExitTimer || 0) / 0.18, 0, 1);

    var landSquash = Math.sin(landRatio * Math.PI);
    var sx = baseSX + landSquash * 0.16 + dashExitRatio * 0.08;
    var sy = baseSY - landSquash * 0.14 - dashExitRatio * 0.05;

    // 1930s Jazz Idle rhythmic knee-bob vs Run stride bob
    var idleWave = Math.sin(t * 8.5);
    var idleDip = (1 - Math.cos(t * 8.5)) * 2.7;
    var runBounce = isMoving ? Math.abs(Math.sin(runCycle)) * 7.2 : 0;

    if (!isMoving) {
      sx *= (1 + (idleDip / 5.4 - 0.5) * 0.055);
      sy *= (1 - (idleDip / 5.4 - 0.5) * 0.055);
    }

    var leanAngle = 0;
    if (isHurt) {
      leanAngle = -facing * 0.14;
    } else if (dashExitRatio > 0) {
      leanAngle = facing * 0.16 * dashExitRatio;
    } else if (isMoving) {
      leanAngle = facing * 0.125;
    }

    var hipY = isMoving ? (-33.5 - runBounce * 0.85) : (-32.5 + idleDip * 0.85);
    var hipX = isMoving ? (facing * 2.5) : 0;

    // Landing cartoon dust puffs right at Cuphead's heels
    if (landRatio > 0.05) {
      ctx.save();
      ctx.globalAlpha = landRatio * 0.84;
      ctx.fillStyle = ART.porcelain;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.0;
      var dustSpread = 16 + (1 - landRatio) * 24;
      var dustR = 5.5 + (1 - landRatio) * 5;
      ctx.beginPath();
      ctx.arc(p.x - dustSpread, p.y - 4, dustR, 0, Math.PI * 2);
      ctx.arc(p.x + dustSpread, p.y - 4, dustR * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Fading smoke ring behind Cuphead on Smoke Bomb Dash exit
    if (dashExitRatio > 0.04) {
      var exitDir = p.dashDir || facing;
      ctx.save();
      ctx.globalAlpha = dashExitRatio * 0.78;
      ctx.strokeStyle = ART.smokeBlue;
      ctx.lineWidth = 4.5 * dashExitRatio;
      ctx.beginPath();
      ctx.ellipse(p.x - exitDir * (14 + (1 - dashExitRatio) * 24), p.y - 44, 12 + (1 - dashExitRatio) * 16, 28 + (1 - dashExitRatio) * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ART.smokeWhite;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(p.x - exitDir * 24, p.y - 54, 7 * dashExitRatio, 0, Math.PI * 2);
      ctx.arc(p.x - exitDir * 20, p.y - 26, 6 * dashExitRatio, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sx, sy);

    // -----------------------------------------------------------------------
    // 1) BACK ARM (behind torso)
    // -----------------------------------------------------------------------
    var shoulderY = hipY - 15.5;
    if (isMoving) {
      var swing = Math.sin(runCycle + Math.PI);
      var bHandX = hipX - facing * (12 + swing * 12);
      var bHandY = shoulderY + 12 - Math.max(0, -swing) * 8;
      var bCtrlX = hipX - facing * (16 + swing * 4);
      var bCtrlY = shoulderY + 10;
      drawRubberHoseLimb(ctx, hipX - facing * 6, shoulderY, bCtrlX, bCtrlY, bHandX, bHandY, 6.8, true);
      drawCartoonGlove(ctx, bHandX, bHandY, facing * (0.4 - swing * 0.5), 0.92, 'fist', false);
    } else {
      var bIdleX = hipX - facing * (15.8 + idleWave * 1.4);
      var bIdleY = hipY - 2.5 + idleDip * 0.3;
      drawRubberHoseLimb(ctx, hipX - facing * 7, shoulderY, hipX - facing * 22.5, shoulderY + 7, bIdleX, bIdleY, 6.8, true);
      drawCartoonGlove(ctx, bIdleX, bIdleY, facing > 0 ? 0.55 : Math.PI - 0.55, 0.94, 'fist', false);
    }

    // -----------------------------------------------------------------------
    // 2) RUBBER-HOSE NOODLE LEGS & CHUNKY BROWN LEATHER SHOES
    // -----------------------------------------------------------------------
    if (isMoving) {
      for (var li = 0; li < 2; li++) {
        var isBackLeg = (li === 0);
        var legPhase = isBackLeg ? (runCycle + Math.PI) : runCycle;
        var hipOff = isBackLeg ? (-facing * 4.5) : (facing * 4.5);
        var s = Math.sin(legPhase);
        var c = Math.cos(legPhase);
        var footX = hipX + facing * (s * 21);
        var lift = Math.max(0, -c) * 16.5;
        var footY = -5.0 - lift;
        var shoeRot = (lift > 2)
          ? (s < 0 ? (-facing * 0.45 * (lift / 16.5)) : (facing * 0.22 * (lift / 16.5)))
          : 0;
        var kneeX = (hipX + hipOff + footX) * 0.5 + facing * (5.5 + Math.max(0, c) * 4);
        var kneeY = (hipY + 5 + footY) * 0.5 - 3.5;

        drawRubberHoseLimb(ctx, hipX + hipOff, hipY + 4, kneeX, kneeY, footX, footY, isBackLeg ? 7.0 : 7.4, isBackLeg);
        drawCartoonShoe(ctx, footX, footY, facing, shoeRot, isBackLeg);
      }
    } else {
      var backFX = -facing * 8.8;
      var frontFX = facing * 9.8;
      var kneeBow = 4.6 + idleDip * 1.15;

      drawRubberHoseLimb(
        ctx,
        -facing * 5.5, hipY + 4,
        -facing * (6.8 + kneeBow * 0.65), (hipY + 4 - 5) * 0.5,
        backFX, -5.2,
        7.0, true
      );
      drawCartoonShoe(ctx, backFX, -5.0, facing, 0, true);

      drawRubberHoseLimb(
        ctx,
        facing * 5.5, hipY + 4,
        facing * (8.8 + kneeBow * 0.72), (hipY + 4 - 5) * 0.5,
        frontFX, -5.2,
        7.4, false
      );
      drawCartoonShoe(ctx, frontFX, -5.0, facing, 0, false);
    }

    // -----------------------------------------------------------------------
    // 3) SLEEK BLACK TORSO & BRIGHT CRIMSON SHORTS
    // -----------------------------------------------------------------------
    ctx.save();
    ctx.translate(hipX, hipY);
    if (leanAngle) ctx.rotate(leanAngle);
    drawTorsoAndShorts(ctx, 0, 0, facing, EMPTY_OPTS);

    // -----------------------------------------------------------------------
    // 4) OVERSIZED CURVED PORCELAIN MUG HEAD (with phase-lag follow-through!)
    // -----------------------------------------------------------------------
    var headLag = isMoving
      ? Math.sin(runCycle * 2 - 0.55) * 2.2
      : Math.sin(t * 8.5 - 0.5) * 1.8;
    var aimUpTilt = (ay < -0.85) ? -0.28 : (ay < -0.35 ? -0.14 : (ay > 0.35 ? 0.12 : 0));
    var headTilt = aimUpTilt + (isMoving ? 0.06 : Math.sin(t * 8.5 - 0.6) * 0.035) - recoil * 0.04;
    var strawLag = isMoving
      ? (-0.16 + Math.sin(runCycle * 2 - 1.1) * 0.09)
      : (Math.sin(t * 8.5 - 1.1) * 0.065 - recoil * 0.08);
    var milkSlosh = isMoving
      ? (-1.6 + Math.sin(runCycle * 2) * 1.1)
      : (Math.sin(t * 8.5 - 0.4) * 1.1 - recoil * 1.4);

    var expr = isHurt ? 'hurt' : (isShooting ? 'shoot' : 'idle');
    drawMugHead(ctx, facing * (isMoving ? 2.5 : 0.6), -34.5 + headLag, facing, {
      tilt: headTilt,
      lookX: ax,
      lookY: ay,
      strawBend: strawLag,
      milkSlosh: milkSlosh,
      milkSplash: isHurt ? 0.95 : 0,
      expression: expr,
      t: t
    });
    ctx.restore();

    // -----------------------------------------------------------------------
    // 5) FRONT AIMING RUBBER-HOSE ARM + FINGER-GUN GLOVE + 3-SHAPE MUZZLE FLASH
    // -----------------------------------------------------------------------
    var shX, shY, wristX, wristY, ctrlX, ctrlY, reach;
    if (ay < -0.85) {
      // Straight UP aim pose: arm raised cleanly outside mug rim
      shX = hipX + facing * 10;
      shY = hipY - 18;
      wristX = hipX + facing * 18;
      wristY = -75;
      ctrlX = hipX + facing * 24;
      ctrlY = (shY + wristY) * 0.5 + 3;
    } else if (ay < -0.35) {
      // Diagonal UP aim pose
      shX = hipX + facing * 8;
      shY = hipY - 16.5;
      reach = 20.5;
      wristX = shX + ax * reach;
      wristY = shY + ay * reach;
      ctrlX = shX + ax * 10 + facing * 3;
      ctrlY = shY + ay * 6 + 5;
    } else if (ay > 0.35) {
      // Diagonal/Straight DOWN aim
      shX = hipX + facing * 7;
      shY = hipY - 13;
      reach = 18;
      wristX = shX + ax * reach;
      wristY = shY + ay * reach;
      ctrlX = shX + ax * 8 + facing * 4;
      ctrlY = shY + ay * 10;
    } else {
      // Horizontal forward aim
      shX = hipX + facing * 8;
      shY = hipY - 13.5;
      wristX = facing * 27;
      wristY = -43 + (isMoving ? -runBounce * 0.35 : idleDip * 0.35);
      ctrlX = (shX + wristX) * 0.5;
      ctrlY = Math.max(shY, wristY) + 5.5;
    }

    var recoilPx = recoil * 5.2;
    drawRubberHoseLimb(ctx, shX, shY, ctrlX, ctrlY, wristX - ax * recoilPx, wristY - ay * recoilPx, 7.2, false);
    drawFingerGunGlove(ctx, wristX, wristY, aimAngle, recoilPx, isShooting, facing);

    if (p.muzzleFlash > 0) {
      var tipDist = 17 - recoilPx * 0.4;
      var mfX = wristX + Math.cos(aimAngle) * tipDist;
      var mfY = wristY + Math.sin(aimAngle) * tipDist;
      drawMuzzleFlash(ctx, mfX, mfY, aimAngle, p.muzzleFlash, p.muzzleIdx, t);
    }

    ctx.restore();
  }

  // =========================================================================
  // POSE 5: COMPACT AUTHENTIC CUPHEAD LOW DUCK / CROUCH
  // =========================================================================
  function drawDuckingPlayer(ctx, p, facing, aim, t) {
    var isShooting = !!(p.shooting || (p.muzzleFlash && p.muzzleFlash > 0));
    var isHurt = !!((p.hurtTimer && p.hurtTimer > 0) || (p.hurtAnim && p.hurtAnim > 0));
    var recoil = clamp(p.shotRecoil || 0, 0, 1);
    var breathe = Math.sin(t * 7.5) * 0.8;

    ctx.save();
    ctx.translate(p.x, p.y);

    // 1) Wide-planted chunky brown cartoon shoes right on floor
    drawRubberHoseLimb(ctx, -facing * 9, -12, -facing * 15, -9, -facing * 12, -5.2, 6.8, true);
    drawCartoonShoe(ctx, -facing * 12, -5.0, facing, 0, true);

    drawRubberHoseLimb(ctx, facing * 9, -12, facing * 15, -9, facing * 11, -5.2, 7.0, false);
    drawCartoonShoe(ctx, facing * 11, -5.0, facing, 0, false);

    // 2) Back glove bracing low behind hip
    drawRubberHoseLimb(ctx, -facing * 8, -22, -facing * 18, -19, -facing * 15, -13, 6.5, true);
    drawCartoonGlove(ctx, -facing * 15, -13, facing > 0 ? 0.5 : Math.PI - 0.5, 0.9, 'fist', false);

    // 3) Compressed crimson shorts & compact black torso hugging ground
    drawTorsoAndShorts(ctx, 0, -14.5 + breathe * 0.4, facing, { crouch: true });

    // 4) Low tucked porcelain mug head (clears high_duck laser cleanly!)
    drawMugHead(ctx, facing * 2.5, -30.5 + breathe * 0.6, facing, {
      tilt: 0.08,
      lookX: facing,
      lookY: 0,
      strawBend: -0.18 - recoil * 0.06,
      strawTuck: true,
      milkSlosh: -1.4 - recoil * 1.2,
      milkSplash: isHurt ? 0.75 : 0,
      expression: isHurt ? 'hurt' : 'duck',
      scaleX: 1.04,
      scaleY: 0.88,
      t: t
    });

    // 5) White-gloved finger-gun sliding cleanly forward low at y = -21
    var duckAngle = facing > 0 ? 0 : Math.PI;
    var wristX = facing * 25;
    var wristY = -20.5;
    var recoilPx = recoil * 4.8;
    drawRubberHoseLimb(ctx, facing * 9, -21, facing * 16, -18, wristX - facing * recoilPx, wristY, 6.8, false);
    drawFingerGunGlove(ctx, wristX, wristY, duckAngle, recoilPx, isShooting, facing);

    if (p.muzzleFlash > 0) {
      drawMuzzleFlash(ctx, facing * (42 - recoilPx * 0.4), -21, duckAngle, p.muzzleFlash, p.muzzleIdx, t);
    }

    ctx.restore();
  }

  // =========================================================================
  // POSE 6 & 7: ICONIC TUCKED SOMERSAULT JUMP & MID-AIR PINK PARRY SLAP
  // =========================================================================
  function drawAirborneOrParry(ctx, p, facing, aim, t) {
    var isParry = (p.parryTimer > 0);
    var isTakeoff = (!isParry && (p.vy || 0) < -450 && (typeof p.airTime === 'number' ? p.airTime < 0.085 : false));
    var isShooting = !!(p.shooting || (p.muzzleFlash && p.muzzleFlash > 0));
    var isHurt = !!((p.hurtTimer && p.hurtTimer > 0) || (p.hurtAnim && p.hurtAnim > 0));
    var recoil = clamp(p.shotRecoil || 0, 0, 1);

    // 6A) Takeoff vertical rubber-hose stretch!
    if (isTakeoff) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(0.84, 1.18);

      drawRubberHoseLimb(ctx, -facing * 5, -28, -facing * 7, -16, -facing * 6, -4, 6.8, true);
      drawCartoonShoe(ctx, -facing * 6, -3, facing, facing * 0.55, true);

      drawRubberHoseLimb(ctx, facing * 5, -28, facing * 8, -15, facing * 7, -5, 7.2, false);
      drawCartoonShoe(ctx, facing * 7, -4, facing, facing * 0.48, false);

      drawRubberHoseLimb(ctx, -facing * 7, -46, -facing * 16, -38, -facing * 18, -28, 6.6, true);
      drawCartoonGlove(ctx, -facing * 18, -28, facing > 0 ? 1.1 : Math.PI - 1.1, 0.92, 'fist', false);

      drawTorsoAndShorts(ctx, 0, -33, facing, EMPTY_OPTS);
      drawMugHead(ctx, 0, -67, facing, {
        tilt: -0.08,
        lookX: aim.ax,
        lookY: aim.ay,
        strawBend: 0.24,
        milkSlosh: 1.8,
        milkSplash: 0.55,
        expression: isHurt ? 'hurt' : (isShooting ? 'shoot' : 'idle'),
        t: t
      });

      var tkWristX = facing * 9 + aim.ax * 17;
      var tkWristY = -46 + aim.ay * 17;
      drawRubberHoseLimb(ctx, facing * 7, -46, facing * 12, -44, tkWristX, tkWristY, 7.0, false);
      drawFingerGunGlove(ctx, tkWristX, tkWristY, aim.angle, recoil * 4.5, isShooting, facing);
      if (p.muzzleFlash > 0) {
        drawMuzzleFlash(ctx, tkWristX + aim.ax * 16, tkWristY + aim.ay * 16, aim.angle, p.muzzleFlash, p.muzzleIdx, t);
      }

      ctx.restore();
      return;
    }

    // 6B & 7) ICONIC CUPHEAD TUCKED SPINNING SOMERSAULT (+ PARRY PINK SLAP!)
    var cx = p.x;
    var cy = p.y - 44;
    var baseSpin = (typeof p.jumpSpin === 'number' && p.jumpSpin !== 0)
      ? p.jumpSpin
      : (t * 13 * facing);
    var spin = isParry ? (t * 25 * facing) : baseSpin;

    ctx.save();
    ctx.translate(cx, cy);

    if (isParry) {
      // Vibrant Parry Pink spinning slap-wave halo & comic spikes
      var ringR = 42 + Math.sin(t * 36) * 3.2;

      ctx.fillStyle = 'rgba(255, 94, 168, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 10, 0, Math.PI * 2);
      ctx.fill();

      drawStarPolygon(ctx, 0, 0, 12, ringR + 8.5, ringR - 2, -spin * 0.65);
      ctx.fillStyle = ART.parryPink;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 214, 234, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, ringR - 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = ART.parryCore;
      ctx.lineWidth = 3.4;
      ctx.setLineDash(DASH_PARRY_RING);
      ctx.lineDashOffset = -t * 190;
      ctx.beginPath();
      ctx.arc(0, 0, ringR - 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash(DASH_EMPTY);

      // Sweeping pink slap-wave arc trailing the slapping hand
      ctx.save();
      ctx.rotate(spin);
      ctx.strokeStyle = ART.parryCore;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 29, -facing * 1.4, facing * 0.15, facing < 0);
      ctx.stroke();
      ctx.restore();

      for (var si = 0; si < 4; si++) {
        var sa = spin * 0.42 + (si * Math.PI) / 2;
        drawFourPointSparkle(
          ctx,
          Math.cos(sa) * (ringR + 10),
          Math.sin(sa) * (ringR + 10),
          11.5,
          sa + t * 5,
          ART.parryCore,
          ART.ink,
          2.0
        );
      }
    } else {
      // Classic Cuphead curved white cartoon motion-blur speed arcs around somersault!
      ctx.save();
      ctx.rotate(spin * 0.72);
      for (var ai = 0; ai < 3; ai++) {
        var a0 = (ai * Math.PI * 2) / 3;
        ctx.strokeStyle = 'rgba(20, 13, 10, 0.45)';
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 32 + (ai % 2) * 3.5, a0, a0 + 0.94);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 252, 244, 0.88)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 0, 32 + (ai % 2) * 3.5, a0 + 0.04, a0 + 0.90);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Compact cohesive tucked spinning Cuphead somersault ball
    ctx.save();
    ctx.rotate(spin);

    // 1) Tucked brown shoes neatly nestled along the lower curve (trailing cleanly, never overlapping face)
    drawCartoonShoe(ctx, -facing * 11, 17, facing, facing * 0.62, true);
    drawCartoonShoe(ctx, facing * 3, 20, facing, facing * 0.45, false);

    // 2) Compact curled black torso + bright crimson shorts ball
    ctx.fillStyle = ART.hoseBlack;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.arc(-facing * 2, 7, 11.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ART.shortsRed;
    ctx.beginPath();
    ctx.ellipse(-facing * 2, 12.5, 13.5, 9.2, facing * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3) Porcelain mug head curled cleanly at top of somersault
    drawMugHead(ctx, facing * 1, -8.5, facing, {
      tilt: facing * 0.12,
      lookX: aim.ax,
      lookY: aim.ay,
      strawBend: -0.22,
      milkSlosh: 2.0,
      expression: isHurt ? 'hurt' : (isParry ? 'ex' : (isShooting ? 'shoot' : 'idle')),
      scaleX: 0.88,
      scaleY: 0.88,
      t: t
    });

    if (isParry) {
      // Oversized open slapping white 4-finger cartoon glove whipping around the arc
      drawRubberHoseLimb(ctx, facing * 4, 2, facing * 17, -4, facing * 26, -2, 7.0, false);
      drawCartoonGlove(ctx, facing * 27, -2, facing > 0 ? -0.15 : Math.PI + 0.15, 1.18, 'open_slap', false);
    } else {
      // Tucked white cartoon glove hugging knees cleanly
      drawCartoonGlove(ctx, -facing * 12, 8, facing > 0 ? 0.55 : Math.PI - 0.55, 0.86, 'fist', false);
    }

    ctx.restore();

    // Mid-air 8-way shooting: finger-gun pivots cleanly outward along aim!
    if (!isParry && (isShooting || Math.abs(aim.ay) > 0.25)) {
      var armStartX = aim.ax * 9;
      var armStartY = aim.ay * 7;
      var armWristX = aim.ax * 24;
      var armWristY = aim.ay * 23;
      var recPx = recoil * 4.5;
      drawRubberHoseLimb(ctx, armStartX, armStartY, (armStartX + armWristX) * 0.5, (armStartY + armWristY) * 0.5 + 3, armWristX - aim.ax * recPx, armWristY - aim.ay * recPx, 6.8, false);
      drawFingerGunGlove(ctx, armWristX, armWristY, aim.angle, recPx, isShooting, facing);
      if (p.muzzleFlash > 0) {
        drawMuzzleFlash(ctx, armWristX + aim.ax * 17, armWristY + aim.ay * 17, aim.angle, p.muzzleFlash, p.muzzleIdx, t);
      }
    }

    ctx.restore();
  }

  // =========================================================================
  // POSE 8: SMOKE BOMB DASH (Billowing white & ice-blue inked cloud + motes)
  // =========================================================================
  function drawSmokeDashCloud(ctx, x, y, facing, t) {
    ctx.save();
    ctx.translate(x, y);

    // Crisp cartoon cyan & cream speedlines streaming behind the dash cloud
    ctx.lineCap = 'round';
    for (var s = 0; s < 5; s++) {
      var ly = -24 + s * 12;
      var len = 38 + ((s * 17) % 26) + Math.sin(t * 42 + s) * 6;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 6.0;
      ctx.beginPath();
      ctx.moveTo(-facing * 20, ly);
      ctx.lineTo(-facing * (20 + len), ly);
      ctx.stroke();

      ctx.strokeStyle = (s % 2 === 0) ? ART.cyanBright : ART.smokeWhite;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-facing * 20, ly);
      ctx.lineTo(-facing * (20 + len - 2), ly);
      ctx.stroke();
    }

    // Pass 1: Thick unified dark ink silhouette around entire billowing smoke cloud
    ctx.fillStyle = ART.ink;
    for (var i = 0; i < SMOKE_DASH_PUFFS.length; i++) {
      var p1 = SMOKE_DASH_PUFFS[i];
      var a1 = t * 15 + i * 1.15;
      ctx.beginPath();
      ctx.arc(p1.ox + Math.cos(a1) * 4.2, p1.oy + Math.sin(a1) * 4.2, p1.r + 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass 2: Layered billowing ice-blue & cream-white smoke fills + internal cel curl arcs
    for (var j = 0; j < SMOKE_DASH_PUFFS.length; j++) {
      var p2 = SMOKE_DASH_PUFFS[j];
      var a2 = t * 15 + j * 1.15;
      var px = p2.ox + Math.cos(a2) * 4.2;
      var py = p2.oy + Math.sin(a2) * 4.2;
      ctx.fillStyle = p2.col;
      ctx.beginPath();
      ctx.arc(px, py, p2.r, 0, Math.PI * 2);
      ctx.fill();

      if (j >= 2) {
        ctx.strokeStyle = 'rgba(20, 13, 10, 0.30)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(px, py, p2.r * 0.72, a2, a2 + 1.45);
        ctx.stroke();
      }
    }

    // 3 swirling sparkle motes dancing inside & around the Smoke Bomb cloud
    drawFourPointSparkle(ctx, facing * 10, -6, 11.5, t * 12, ART.cyanBright, ART.ink, 1.9);
    drawFourPointSparkle(ctx, -facing * 12, 10, 8.5, -t * 14, '#ffffff', ART.ink, 1.7);
    drawFourPointSparkle(ctx, facing * 24, -18, 7.0, t * 10, ART.goldBright, ART.ink, 1.6);

    ctx.restore();
  }

  // =========================================================================
  // POSE 9: EX MEGA-PEA DRAMATIC ARCHED-BACK RECOIL POSE
  // =========================================================================
  function drawExRecoilPose(ctx, p, facing, aim, t) {
    var prog = clamp(1 - (p.exPoseTimer || 0) / 0.16, 0, 1);

    ctx.save();
    ctx.translate(p.x, p.y);

    // 1) Bright circular cyan-white blast shockwave ring behind Cuphead
    ctx.save();
    ctx.translate(-aim.ax * 8, -48 - aim.ay * 6);
    var ringR = 26 + prog * 34;
    ctx.globalAlpha = clamp(1.1 - prog * 0.85, 0.15, 0.95);
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 8.5 * (1 - prog * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ART.cyanBright;
    ctx.lineWidth = 4.6 * (1 - prog * 0.45);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    for (var ri = 0; ri < 10; ri++) {
      var ra = (ri * Math.PI * 2) / 10 + t * 8;
      ctx.strokeStyle = (ri % 2 === 0) ? ART.goldMain : '#ffffff';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ra) * (ringR + 4), Math.sin(ra) * (ringR + 4));
      ctx.lineTo(Math.cos(ra) * (ringR + 22), Math.sin(ra) * (ringR + 22));
      ctx.stroke();
    }
    ctx.restore();

    // 2) Dramatic arched-back Cuphead body
    ctx.translate(-aim.ax * 6, -4);
    ctx.rotate(-facing * 0.26);

    drawRubberHoseLimb(ctx, -facing * 4, -30, facing * 2, -18, facing * 2, -6, 7.0, true);
    drawCartoonShoe(ctx, facing * 2, -5, facing, -facing * 0.25, true);

    drawRubberHoseLimb(ctx, facing * 5, -30, facing * 14, -20, facing * 18, -10, 7.4, false);
    drawCartoonShoe(ctx, facing * 18, -9, facing, -facing * 0.42, false);

    drawTorsoAndShorts(ctx, 0, -34, facing, { archBack: 4 });

    drawMugHead(ctx, -facing * 3, -68, facing, {
      tilt: -0.18,
      lookX: aim.ax,
      lookY: aim.ay,
      strawBend: -0.30,
      milkSlosh: -3.2,
      milkSplash: 1.0 - prog * 0.4,
      expression: 'ex',
      t: t
    });

    // Both oversized white gloves thrusting the EX Mega Blast forward!
    var thrustX = aim.ax * 26;
    var thrustY = -46 + aim.ay * 24;
    drawRubberHoseLimb(ctx, -facing * 5, -48, thrustX * 0.5, -52 + aim.ay * 10, thrustX - aim.ay * 5, thrustY - 6, 6.8, true);
    drawCartoonGlove(ctx, thrustX - aim.ay * 5, thrustY - 6, aim.angle, 0.98, 'open_slap', false);

    drawRubberHoseLimb(ctx, facing * 7, -45, thrustX * 0.5, -42 + aim.ay * 12, thrustX, thrustY + 2, 7.2, false);
    drawFingerGunGlove(ctx, thrustX, thrustY + 2, aim.angle, 0, true, facing);

    drawFourPointSparkle(ctx, thrustX + aim.ax * 18, thrustY + aim.ay * 16, 20 * (1.1 - prog * 0.4), t * 18, '#ffffff', ART.cyanInk, 2.2);

    ctx.restore();
  }

  // =========================================================================
  // POSE 10: SUPER ART I — ICONIC TILTED-MUG LIQUID ENERGY TORRENT!
  // =========================================================================
  function drawSuperArtPose(ctx, p, state, t) {
    var sb = state && state.superBeam;
    var dir = (sb && sb.dir) ? sb.dir : (p.facing < 0 ? -1 : 1);
    var isCharging = !!(sb && sb.flashTimer > 0);
    var lipX = dir * 34;
    var lipY = -58;
    var vibX = isCharging ? Math.sin(t * 70) * 2.5 : Math.sin(t * 85) * 1.6;
    var vibY = isCharging ? Math.cos(t * 65) * 2.5 : Math.cos(t * 78) * 2.0;

    ctx.save();

    // 1) Dramatic radial golden-cyan levitation aura behind Cuphead
    ctx.save();
    ctx.translate(p.x - dir * 4, p.y - 50);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, 56 + Math.sin(t * 32) * 5, 0, Math.PI * 2);
    ctx.fill();

    for (var i = 0; i < 12; i++) {
      var a = (i * Math.PI * 2) / 12 + t * 5;
      ctx.strokeStyle = (i % 2 === 0) ? ART.goldMain : ART.cyanBright;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      ctx.lineTo(Math.cos(a) * (62 + (i % 3) * 8), Math.sin(a) * (62 + (i % 3) * 8));
      ctx.stroke();
    }
    ctx.restore();

    // 2) Levitating Cuphead leaning & tilting his porcelain mug sideways!
    ctx.translate(p.x + vibX, p.y + vibY);

    // Kicking/fluttering mid-air rubber-hose legs & chunky brown shoes
    var kick = Math.sin(t * 44);
    drawRubberHoseLimb(ctx, -dir * 10, -34, -dir * 22, -24 + kick * 5, -dir * 30, -14 + kick * 7, 7.0, true);
    drawCartoonShoe(ctx, -dir * 30, -13 + kick * 7, dir, -dir * (0.55 + kick * 0.2), true);

    drawRubberHoseLimb(ctx, -dir * 4, -32, -dir * 14, -18 - kick * 5, -dir * 20, -8 - kick * 7, 7.4, false);
    drawCartoonShoe(ctx, -dir * 20, -7 - kick * 7, dir, -dir * (0.45 - kick * 0.2), false);

    // Bracing back arm & glove flung backward against torrent thrust
    drawRubberHoseLimb(ctx, -dir * 10, -48, -dir * 24, -52, -dir * 34, -42, 6.8, true);
    drawCartoonGlove(ctx, -dir * 34, -42, dir > 0 ? Math.PI - 0.3 : 0.3, 1.0, 'open_slap', false);

    // Arched floating black torso & flared crimson shorts
    ctx.save();
    ctx.translate(-dir * 6, -36);
    ctx.rotate(-dir * 0.34);
    drawTorsoAndShorts(ctx, 0, 0, dir, { archBack: 5 });
    ctx.restore();

    // Front glove bracing downward/back
    drawRubberHoseLimb(ctx, 0, -44, -dir * 8, -34, -dir * 18, -28, 7.2, false);
    drawCartoonGlove(ctx, -dir * 18, -28, dir > 0 ? 2.4 : 0.74, 1.04, 'fist', false);

    // 3) THE ICONIC SIDEWAYS-TILTED PORCELAIN MUG HEAD!
    // Placed clearly behind the beam flare so the full tilted mug + squinting > < face
    // + pouring open elliptical rim at (dir * 34, -58) read unmistakably!
    var mugTilt = isCharging ? 0.92 : 1.54;
    var mugX = isCharging ? (dir * 8) : (dir * 16);
    var mugY = -58;
    drawMugHead(ctx, mugX, mugY, dir, {
      tilt: mugTilt,
      lookX: dir,
      lookY: 0,
      strawBend: -0.35,
      milkSlosh: 0,
      expression: 'super',
      scaleX: 1.06,
      scaleY: 1.05,
      t: t
    });

    // 4) Compact glowing milk-pour collar right at the open mug lip (leaving mug fully visible!)
    if (!isCharging) {
      ctx.save();
      ctx.translate(lipX, lipY);
      ctx.fillStyle = ART.cyanBright;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(dir * 3, 0, 8, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(dir * 4, 0, 6, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // MAIN EXPORT: drawPlayer(ctx, state, tOpt)
  // =========================================================================
  function drawPlayer(ctx, state, tOpt) {
    if (!ctx || !state || !state.player) return;
    var C = getConst();
    var p = state.player;
    var t = resolveTime(state, tOpt);
    var facing = (p.facing < 0) ? -1 : 1;
    var GY = C.GROUND_Y;

    // 1) Smoke Bomb Dash trailing inked puffs & sparkle motes
    if (p.trails && p.trails.length > 0) {
      ctx.save();
      for (var ti = 0; ti < p.trails.length; ti++) {
        var tr = p.trails[ti];
        var ta = clamp(tr.alpha || 0.4, 0, 1);
        var rad = 14 + (1 - ta) * 15;
        ctx.globalAlpha = ta * 0.72;
        ctx.fillStyle = (ti % 2 === 0) ? ART.smokeIce : ART.smokeWhite;
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y - 44, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if (ti % 2 === 1) {
          drawFourPointSparkle(ctx, tr.x, tr.y - 44 + Math.sin(t * 14 + ti) * 8, 7 * ta, t * 8 + ti, ART.cyanBright, ART.ink, 1.4);
        }
      }
      ctx.restore();
    }

    // 2) Ground contact shadow
    var airDist = Math.max(0, GY - p.y);
    var shScale = clamp(1 - airDist / 360, 0.32, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(20, 13, 10, ' + (0.38 * shScale) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, GY + 2, (p.ducking ? 30 : 25) * shScale, 7 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3) Parry success burst ring & 4-point sparkles at (parryBurstX, parryBurstY)
    var pBurst = (p.parryBurstTimer > 0)
      ? clamp(p.parryBurstTimer / 0.24, 0, 1)
      : ((p.parryFlash > 0) ? clamp(p.parryFlash / 0.35, 0, 1) : 0);
    if (pBurst > 0) {
      var bx = (typeof p.parryBurstX === 'number' && p.parryBurstTimer > 0) ? p.parryBurstX : p.x;
      var by = (typeof p.parryBurstY === 'number' && p.parryBurstTimer > 0) ? p.parryBurstY : (p.y - 44);
      var bProg = 1 - pBurst;
      var bRad = 22 + bProg * 48;

      ctx.save();
      ctx.globalAlpha = pBurst * 0.92;
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 8.5 * pBurst;
      ctx.beginPath();
      ctx.arc(bx, by, bRad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ART.parryPink;
      ctx.lineWidth = 4.6 * pBurst;
      ctx.beginPath();
      ctx.arc(bx, by, bRad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ART.parryCore;
      ctx.lineWidth = 2.4 * pBurst;
      ctx.setLineDash(DASH_PARRY_BURST);
      ctx.beginPath();
      ctx.arc(bx, by, bRad * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash(DASH_EMPTY);

      for (var pk = 0; pk < 6; pk++) {
        var pa = (pk * Math.PI * 2) / 6 + bProg * 1.4;
        var spDist = bRad + 6;
        drawFourPointSparkle(
          ctx,
          bx + Math.cos(pa) * spDist,
          by + Math.sin(pa) * spDist,
          (9 + (pk % 2) * 4) * pBurst,
          pa,
          (pk % 2 === 0) ? ART.parryCore : ART.parryPink,
          ART.ink,
          1.8
        );
      }
      ctx.restore();
    }

    // 4) Smoke Bomb Dash: hero vanishes into multi-puff white/ice-blue inked smoke cloud!
    if (p.dashTime > 0) {
      drawSmokeDashCloud(ctx, p.x, p.y - 44, p.dashDir || facing, t);
      return;
    }

    // 5) Classic invulnerability blink (keep solid during initial impact shock so hurt expression reads clearly!)
    var hurtVal = Math.max(p.hurtTimer || 0, p.hurtAnim || 0);
    var blinkAlpha = 1;
    if (p.invuln > 0 && hurtVal < 0.25 && !(p.superTimer > 0) && Math.floor(p.invuln * 18) % 2 === 0) {
      blinkAlpha = 0.38;
    }

    ctx.save();
    ctx.globalAlpha = blinkAlpha;

    var aim = getAimVector(p);
    var isSuper = (p.superTimer > 0) || (state.superBeam && state.superBeam.active === true);

    // 6) Dispatch to the exact Cuphead animation pose
    if (isSuper) {
      drawSuperArtPose(ctx, p, state, t);
    } else if (p.exPoseTimer > 0) {
      drawExRecoilPose(ctx, p, facing, aim, t);
    } else if (p.parryTimer > 0 || p.onGround === false) {
      drawAirborneOrParry(ctx, p, facing, aim, t);
    } else if (p.ducking) {
      drawDuckingPlayer(ctx, p, facing, aim, t);
    } else {
      var introActive = (state.gameState === 'INTRO') ||
        (typeof p.introPose === 'number' && p.introPose > 0 && p.introPose < 1);
      var isMoving = Math.abs(p.vx || 0) > 22;

      if (introActive && !isMoving) {
        var introProg = (typeof p.introPose === 'number')
          ? p.introPose
          : ((state.intro && state.intro.duration > 0) ? clamp((state.intro.timer || 0) / state.intro.duration, 0, 1) : 0.5);
        drawIntroPantsHike(ctx, p, facing, introProg, t);
      } else {
        var runCycle = (typeof p.runPhase === 'number') ? p.runPhase : (p.runCycle || 0);
        drawStandingOrRunning(ctx, p, facing, aim, isMoving, runCycle, t);
      }
    }

    // 7) Comic radiating pain/shock zap lines around mug when hurt
    if (hurtVal > 0) {
      var hy = p.ducking ? (p.y - 34) : (p.onGround === false ? (p.y - 52) : (p.y - 70));
      ctx.save();
      ctx.lineCap = 'round';
      for (var hz = 0; hz < 4; hz++) {
        var ha = -Math.PI * 0.85 + hz * 0.56 + Math.sin(t * 28 + hz) * 0.08;
        var r0 = 28;
        var r1 = 44 + (hz % 2) * 5;
        ctx.strokeStyle = ART.ink;
        ctx.lineWidth = 5.0;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(ha) * r0, hy + Math.sin(ha) * r0 * 0.72);
        ctx.lineTo(p.x + Math.cos(ha) * r1, hy + Math.sin(ha) * r1 * 0.72);
        ctx.stroke();

        ctx.strokeStyle = (hz % 2 === 0) ? ART.shortsRed : ART.goldBright;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(ha) * r0, hy + Math.sin(ha) * r0 * 0.72);
        ctx.lineTo(p.x + Math.cos(ha) * r1, hy + Math.sin(ha) * r1 * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  // =========================================================================
  // CUPHEAD WEAPONS: drawBullets(ctx, state, tOpt) & drawHitSpark(...)
  // =========================================================================
  function drawPeashooterDart(ctx, b, t) {
    var ang = (typeof b.angle === 'number') ? b.angle : Math.atan2(b.vy || 0, b.vx || 1);
    var pulse = 1 + Math.sin(t * 36 + (b.x || 0) * 0.04) * 0.07;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);

    // 1) 3 trailing neon-cyan & white sparkle tail beads (unrolled, zero per-bullet allocs)
    var wave = Math.sin(t * 30 + (b.x || 0));
    ctx.strokeStyle = ART.cyanInk;
    ctx.lineWidth = 1.6;

    ctx.fillStyle = ART.cyanBright;
    ctx.beginPath();
    ctx.arc(-21, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-29, wave * 1.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ART.cyanMain;
    ctx.beginPath();
    ctx.arc(-36, -wave * 1.2, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2) Luminous outer cyan glow aura
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.beginPath();
    ctx.ellipse(1, 0, 21, 10.2 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3) Sleek ~37px tapered Cuphead neon-cyan magic teardrop dart (-17.5 to +19.5)
    ctx.fillStyle = ART.cyanMain;
    ctx.strokeStyle = ART.cyanInk;
    ctx.lineWidth = 2.7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(19.5, 0);
    ctx.bezierCurveTo(15, -7.8 * pulse, 2, -8.4 * pulse, -13, -3.8);
    ctx.lineTo(-17.5, 0);
    ctx.lineTo(-13, 3.8);
    ctx.bezierCurveTo(2, 8.4 * pulse, 15, 7.8 * pulse, 19.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4) Bright electric-cyan inner highlight band
    ctx.fillStyle = ART.cyanBright;
    ctx.beginPath();
    ctx.moveTo(16.2, 0);
    ctx.quadraticCurveTo(6.5, -5.4, -10, -2.2);
    ctx.lineTo(-12.5, 0);
    ctx.lineTo(-10, 2.2);
    ctx.quadraticCurveTo(6.5, 5.4, 16.2, 0);
    ctx.closePath();
    ctx.fill();

    // 5) Blazing pure-white core & nose glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(6.0, 0, 8.8, 3.1, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawExMegaBlast(ctx, b, t) {
    var r = Math.max(24, b.r || 30);
    var ang = Math.atan2(b.vy || 0, b.vx || 1);
    var spin = (typeof b.rot === 'number') ? b.rot : (t * 14);

    ctx.save();
    ctx.translate(b.x, b.y);

    // 1) Trailing energy rings & jagged crackling plasma tail behind EX comet
    ctx.save();
    ctx.rotate(ang);

    for (var tr = 1; tr <= 2; tr++) {
      var rx = -r * (0.95 + tr * 0.52);
      var ry = r * (0.76 - tr * 0.16);
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.ellipse(rx, 0, 5.5, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = (tr === 1) ? ART.cyanBright : '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(rx, 0, 5.5, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = ART.cyanMain;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.78);
    ctx.lineTo(-r * 1.95, -r * 0.34);
    ctx.lineTo(-r * 1.38, -r * 0.06);
    ctx.lineTo(-r * 2.25, 0);
    ctx.lineTo(-r * 1.42, r * 0.08);
    ctx.lineTo(-r * 1.95, r * 0.36);
    ctx.lineTo(0, r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2) Luminous outer energy sphere aura
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // 3) Spinning jagged cyan electric petals with thick ink outline
    drawStarPolygon(ctx, 0, 0, 10, r * 1.24, r * 0.78, spin);
    ctx.fillStyle = ART.cyanMain;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 4) Counter-rotating crackling electric-white petals
    drawStarPolygon(ctx, 0, 0, 8, r * 0.90, r * 0.52, -spin * 1.35);
    ctx.fillStyle = ART.cyanBright;
    ctx.fill();
    ctx.strokeStyle = ART.cyanInk;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    drawStarPolygon(ctx, 0, 0, 6, r * 0.62, r * 0.34, spin * 1.6);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 5) Bright inner white energy core + orbiting crackle sparks
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
    ctx.fill();

    for (var sp = 0; sp < 3; sp++) {
      var sa = spin * 0.9 + (sp * Math.PI * 2) / 3;
      drawFourPointSparkle(ctx, Math.cos(sa) * (r * 1.22), Math.sin(sa) * (r * 1.22), 8.5, sa, '#ffffff', ART.ink, 1.6);
    }

    ctx.restore();
  }

  function drawBullets(ctx, state, tOpt) {
    if (!ctx || !state || !state.bullets || state.bullets.length === 0) return;
    var t = resolveTime(state, tOpt);
    var list = state.bullets;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!b) continue;
      if (b.kind === 'ex') {
        drawExMegaBlast(ctx, b, t);
      } else {
        drawPeashooterDart(ctx, b, t);
      }
    }
  }

  // Crisp authentic Cuphead 4-petal cross-spark for bullet impacts
  function drawHitSpark(ctx, x, y, lifeRatio, color) {
    if (!ctx) return;
    var lr = clamp(typeof lifeRatio === 'number' ? lifeRatio : 1, 0, 1);
    if (lr <= 0) return;

    var prog = 1 - lr;
    var col = color || ART.cyanMain;
    var outerR = 13 + prog * 17;
    var innerR = outerR * 0.25;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp(lr * 1.25, 0, 1);

    // 4-petal cross-spark rotated 45 deg
    ctx.save();
    ctx.rotate(Math.PI * 0.25 + prog * 0.25);
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var r = (i % 2 === 0) ? outerR : innerR;
      var a = (i * Math.PI) / 4;
      var px = Math.cos(a) * r;
      var py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    drawFourPointSparkle(ctx, 0, 0, outerR * 0.56, 0, '#ffffff', null, 0);
    ctx.restore();

    // 4 crisp flying impact spark beads radiating outward
    var beadDist = outerR * 0.72 + prog * 14;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 1.6;
    for (var d = 0; d < 4; d++) {
      var da = d * (Math.PI * 0.5);
      ctx.beginPath();
      ctx.arc(Math.cos(da) * beadDist, Math.sin(da) * beadDist, 2.5 * lr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // SUPER ART I LIQUID-MILK ENERGY TORRENT: drawSuperBeam(ctx, state, tOpt)
  // =========================================================================
  function drawSuperBeam(ctx, state, tOpt) {
    if (!ctx || !state || !state.superBeam) return;
    var sb = state.superBeam;
    if (sb.active === false && !(sb.flashTimer > 0)) return;
    if (sb.life !== undefined && sb.life <= 0) return;

    var C = getConst();
    var t = resolveTime(state, tOpt);
    var p = state.player;
    var dir = sb.dir || sb.facing || (p && p.facing < 0 ? -1 : 1);
    var ox = (typeof sb.x === 'number') ? sb.x : (p ? (p.x + dir * 34) : 274);
    var oy = (typeof sb.y === 'number') ? sb.y : (p ? (p.y - 58) : (C.GROUND_Y - 58));

    // 1) Dramatic charge-up flash sphere converging into Cuphead's mug rim
    if (sb.flashTimer && sb.flashTimer > 0) {
      var fp = clamp(1 - sb.flashTimer / 0.14, 0, 1);
      ctx.save();
      ctx.translate(ox, oy);
      for (var fl = 0; fl < 14; fl++) {
        var fa = (fl * Math.PI * 2) / 14 + t * 14;
        ctx.strokeStyle = (fl % 2 === 0) ? ART.cyanBright : ART.goldMain;
        ctx.lineWidth = 3.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(fa) * (105 - fp * 52), Math.sin(fa) * (105 - fp * 52));
        ctx.lineTo(Math.cos(fa) * (38 - fp * 14), Math.sin(fa) * (38 - fp * 14));
        ctx.stroke();
      }
      drawStarPolygon(ctx, 0, 0, 10, 50 * (0.65 + fp * 0.65), 24 * (0.65 + fp * 0.65), t * 20);
      ctx.fillStyle = ART.cyanMain;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.4;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 22 * (0.7 + fp * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 2) Smooth envelope opening & closing
    var env = 1;
    if (typeof sb.timer === 'number' && sb.duration) {
      var prog = clamp(sb.timer / sb.duration, 0, 1);
      env = prog < 0.09 ? (prog / 0.09) : (prog > 0.85 ? (1 - prog) / 0.15 : 1);
    } else if (typeof sb.life === 'number' && sb.maxLife) {
      var rem = clamp(sb.life / sb.maxLife, 0, 1);
      env = rem < 0.15 ? (rem / 0.15) : (rem > 0.88 ? (1 - rem) / 0.12 : 1);
    }
    env = clamp(env, 0.18, 1);

    var beamLen = C.CANVAS_W + 120;
    var baseHalfH = (sb.halfHeight || ((sb.height || sb.h || 112) * 0.5)) * env;

    // Detect boss impact point
    var impactX;
    var impactY = (typeof sb.hitY === 'number') ? sb.hitY : oy;
    if (typeof sb.hitX === 'number' && sb.hitX > 24 && sb.hitX < C.CANVAS_W - 24) {
      impactX = sb.hitX;
    } else if (sb.hitX === undefined && state.boss) {
      var boss = state.boss;
      var inFront = dir > 0 ? (boss.x > ox - 40) : (boss.x < ox + 40);
      var bossMidY = boss.y - (boss.size || 250) * 0.46;
      if (inFront && Math.abs(bossMidY - oy) < (boss.size || 250) * 0.65) {
        impactX = boss.x;
        impactY = oy;
      }
    }

    ctx.save();
    ctx.translate(ox, oy);
    if (dir < 0) ctx.scale(-1, 1);

    // Layer 1: Smooth funnel-tapered luminous cyan glow aura (zero hard vertical box edge!)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, -18 * env);
    ctx.quadraticCurveTo(45, -baseHalfH * 1.45, 95, -baseHalfH * 1.45);
    ctx.lineTo(beamLen, -baseHalfH * 1.45);
    ctx.lineTo(beamLen, baseHalfH * 1.45);
    ctx.lineTo(95, baseHalfH * 1.45);
    ctx.quadraticCurveTo(45, baseHalfH * 1.45, 0, 18 * env);
    ctx.closePath();
    ctx.fill();

    // Layer 2: Undulating 1930s inked outer cyan cartoon liquid torrent pouring out of mug lip
    var segs = 34;
    var step = beamLen / segs;
    ctx.beginPath();
    ctx.moveTo(0, -16 * env);
    for (var i = 1; i <= segs; i++) {
      var bx = i * step;
      var flare = clamp(bx / 85, 0.34, 1);
      var waveTop = -baseHalfH * flare + Math.sin(i * 0.85 - t * 38) * (9.5 * env * flare);
      ctx.lineTo(bx, waveTop);
    }
    for (var j = segs; j >= 0; j--) {
      var bx2 = j * step;
      var flare2 = clamp(bx2 / 85, 0.34, 1);
      var waveBot = baseHalfH * flare2 + Math.cos(j * 0.85 - t * 38) * (9.5 * env * flare2);
      ctx.lineTo(bx2, waveBot);
    }
    ctx.closePath();
    ctx.fillStyle = ART.cyanMain;
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 5.0;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Layer 3: Tapered bright ice-cyan & swirling creamy milk-white energy ribbons
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(2, -12 * env);
    ctx.quadraticCurveTo(42, -baseHalfH * 0.68, 86, -baseHalfH * 0.68);
    ctx.lineTo(beamLen, -baseHalfH * 0.68);
    ctx.lineTo(beamLen, baseHalfH * 0.68);
    ctx.lineTo(86, baseHalfH * 0.68);
    ctx.quadraticCurveTo(42, baseHalfH * 0.68, 2, 12 * env);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = ART.milk;
    ctx.lineWidth = Math.max(4, baseHalfH * 0.22);
    ctx.lineCap = 'round';
    for (var w = 0; w < 2; w++) {
      ctx.beginPath();
      for (var sx = 12; sx <= beamLen; sx += 34) {
        var wf = clamp(sx / 80, 0.32, 1);
        var wy = Math.sin(sx * 0.022 - t * 28 + w * Math.PI) * baseHalfH * 0.46 * wf;
        if (sx === 12) ctx.moveTo(sx, wy);
        else ctx.lineTo(sx, wy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Layer 4: Pulsing blazing white-gold central energy core
    var coreH = baseHalfH * (0.34 + Math.sin(t * 52) * 0.08);
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(2, -8 * env);
    ctx.quadraticCurveTo(38, -coreH, 80, -coreH);
    ctx.lineTo(beamLen, -coreH);
    ctx.lineTo(beamLen, coreH);
    ctx.lineTo(80, coreH);
    ctx.quadraticCurveTo(38, coreH, 2, 8 * env);
    ctx.closePath();
    ctx.fill();

    // Layer 5: Dynamic rushing inked comic shock-rings & horizontal speedlines (batched paths)
    var ringSpan = 148;
    var ringShift = (t * 1050) % ringSpan;
    var ringRY = baseHalfH * 0.86;
    ctx.strokeStyle = 'rgba(20, 13, 10, 0.55)';
    ctx.lineWidth = 6.0;
    ctx.beginPath();
    for (var rx = 74 + ringShift; rx < beamLen; rx += ringSpan) {
      ctx.moveTo(rx + Math.cos(-Math.PI * 0.44) * 10, Math.sin(-Math.PI * 0.44) * ringRY);
      ctx.ellipse(rx, 0, 10, ringRY, 0, -Math.PI * 0.44, Math.PI * 0.44);
    }
    ctx.stroke();

    ctx.strokeStyle = ART.goldBright;
    ctx.lineWidth = 3.0;
    ctx.stroke();

    // Comic horizontal speed streaks inside beam (single batched stroke)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var sl = 0; sl < 6; sl++) {
      var slX = ((sl * 210 + t * 1400) % (beamLen - 90)) + 60;
      var slY = ((sl % 2 === 0 ? -1 : 1) * (10 + (sl % 3) * 12)) * env;
      ctx.moveTo(slX, slY);
      ctx.lineTo(slX + 68, slY);
    }
    ctx.stroke();

    // Foaming milk-energy splash droplets leaping off beam edges
    ctx.fillStyle = ART.milk;
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 2.0;
    for (var d = 0; d < 10; d++) {
      var dx = ((d * 145 + t * 820) % (beamLen - 70)) + 55;
      var side = (d % 2 === 0) ? -1 : 1;
      var dy = side * (baseHalfH + 10 + Math.sin(t * 20 + d) * 6);
      ctx.beginPath();
      ctx.ellipse(dx, dy, 7.5, 4.0, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Layer 6: Flared energy starburst shifted cleanly in front of Cuphead's tilted mug rim
    drawStarPolygon(ctx, 26, 0, 10, baseHalfH * 0.92, baseHalfH * 0.42, t * 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    ctx.restore();

    // Layer 7: Huge sparkling cartoon impact explosion where beam blasts the BOSS
    if (impactX !== undefined) {
      ctx.save();
      ctx.translate(impactX, impactY);

      drawStarPolygon(ctx, 0, 0, 12, (70 + Math.sin(t * 46) * 11) * env, 34 * env, -t * 11);
      ctx.fillStyle = ART.goldMain;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 3.8;
      ctx.lineJoin = 'round';
      ctx.stroke();

      drawStarPolygon(ctx, 0, 0, 10, (52 + Math.cos(t * 40) * 7) * env, 24 * env, t * 14);
      ctx.fillStyle = ART.cyanBright;
      ctx.fill();
      ctx.strokeStyle = ART.ink;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      drawStarPolygon(ctx, 0, 0, 8, 34 * env, 16 * env, -t * 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      for (var k = 0; k < 5; k++) {
        var ka = t * 8 + (k * Math.PI * 2) / 5;
        drawFourPointSparkle(
          ctx,
          Math.cos(ka) * (66 * env),
          Math.sin(ka) * (66 * env),
          14 * env,
          ka,
          (k % 2 === 0) ? ART.goldBright : '#ffffff',
          ART.ink,
          2.0
        );
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // POSE 11: CLASSIC CUPHEAD FLOATING ANGEL-GHOST DEATH: drawDeathGhost
  // =========================================================================
  function drawDeathGhost(ctx, state, tOpt) {
    if (!ctx || !state || !state.deathGhost || !state.deathGhost.active) return;
    var g = state.deathGhost;
    var t = resolveTime(state, tOpt);
    var dur = Math.max(0.01, g.duration || 0.9);
    var prog = clamp((g.timer || 0) / dur, 0, 1);

    var baseX = (typeof g.x === 'number') ? g.x : (state.player ? state.player.x : 260);
    var baseY = (typeof g.y === 'number') ? g.y : (state.player ? state.player.y : 616);
    var facing = (state.player && state.player.facing < 0) ? -1 : 1;

    var riseY = prog * 142;
    var driftX = Math.sin(prog * Math.PI * 3.2) * 14;
    var gx = baseX + driftX;
    var gy = baseY - 48 - riseY;
    var alpha = prog < 0.12 ? (prog / 0.12) : (prog > 0.85 ? clamp((1 - prog) / 0.15, 0.25, 1) : 1);
    var wingFlap = Math.sin(t * 17) * 0.42;

    ctx.save();
    ctx.translate(gx, gy);
    ctx.globalAlpha = alpha;

    // 1) Soft luminous heavenly pale-blue aura (3-step translucent cel glow, zero per-frame gradient)
    ctx.fillStyle = 'rgba(125, 211, 252, 0.11)';
    ctx.beginPath();
    ctx.arc(0, -10, 64, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(186, 230, 253, 0.18)';
    ctx.beginPath();
    ctx.arc(0, -10, 48, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(224, 242, 254, 0.30)';
    ctx.beginPath();
    ctx.arc(0, -10, 33, 0, Math.PI * 2);
    ctx.fill();

    // 2) Flapping feathered angel wings on both sides
    for (var side = -1; side <= 1; side += 2) {
      ctx.save();
      ctx.translate(side * 13, -4);
      ctx.scale(side, 1);
      ctx.rotate(-0.22 + wingFlap);

      ctx.fillStyle = ART.ghostWing;
      ctx.strokeStyle = ART.ghostInk;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(12, -16, 29, -14, 28, -4);
      ctx.quadraticCurveTo(22, -2, 25, 3);
      ctx.quadraticCurveTo(18, 4, 20, 9);
      ctx.quadraticCurveTo(9, 10, 0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(5, 1);
      ctx.quadraticCurveTo(14, -4, 22, -4);
      ctx.moveTo(5, 4);
      ctx.quadraticCurveTo(12, 2, 18, 3);
      ctx.stroke();

      ctx.restore();
    }

    // 3) Wavy translucent cartoon ghost tail robe
    var tailWave = Math.sin(t * 14) * 6;
    ctx.fillStyle = ART.ghostBody;
    ctx.strokeStyle = ART.ghostInk;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.bezierCurveTo(-17, 10, -14, 24, tailWave - 2, 37);
    ctx.bezierCurveTo(10, 24, 16, 12, 14, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4) Peaceful crossed/folded pale-blue cartoon gloves on chest
    drawCartoonGlove(ctx, -7, 5, 0.25, 0.72, 'fist', true);
    drawCartoonGlove(ctx, 7, 5, Math.PI - 0.25, 0.72, 'fist', true);

    // 5) Translucent pale-blue/white Cuphead mug-angel head
    drawMugHead(ctx, 0, -24, facing, {
      tilt: Math.sin(t * 6) * 0.05,
      lookX: facing,
      lookY: 0,
      strawBend: Math.sin(t * 8) * 0.08,
      expression: 'ghost',
      scaleX: 0.94,
      scaleY: 0.94,
      t: t
    });

    // 6) Glowing golden tilted halo floating cleanly above Cuphead's straw!
    ctx.save();
    ctx.translate(facing * 1, -61 + Math.sin(t * 9) * 2.5);
    ctx.rotate(-facing * 0.14);

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.48)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ART.ink;
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ART.goldBright;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 19, 5.8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Twinkling little heaven sparkles beside the ghost
    drawFourPointSparkle(ctx, -30, -34, 7.5, t * 5, ART.goldBright, ART.ghostInk, 1.4);
    drawFourPointSparkle(ctx, 32, -20, 6.2, -t * 6, '#ffffff', ART.ghostInk, 1.3);

    ctx.restore();
  }

  // =========================================================================
  // PUBLIC EXPORTS on window.SGB.CupheadHero
  // =========================================================================
  SGB.CupheadHero = {
    getMuzzlePos: getMuzzlePos,
    getSuperOrigin: getSuperOrigin,
    drawPlayer: drawPlayer,
    drawBullets: drawBullets,
    drawSuperBeam: drawSuperBeam,
    drawDeathGhost: drawDeathGhost,
    drawHitSpark: drawHitSpark
  };
})(window);
