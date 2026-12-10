(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  function getConst() {
    var c = SGB.CONST || {};
    var p = c.PALETTE || {};
    return {
      CANVAS_W: c.CANVAS_W || 1280,
      CANVAS_H: c.CANVAS_H || 720,
      GROUND_Y: c.GROUND_Y || 616,
      FRAME_SIZE: c.FRAME_SIZE || 320,
      PHASE_P2_RATIO: c.PHASE_P2_RATIO || 0.66,
      PHASE_P3_RATIO: c.PHASE_P3_RATIO || 0.33,
      PALETTE: {
        ink: p.ink || '#140d0a',
        cream: p.cream || '#f6ead4',
        gold: p.gold || '#f5b82e',
        cyan: p.cyan || '#38bdf8',
        crimson: p.crimson || '#dc2626',
        parryPink: p.parryPink || '#ff5ea8',
        parryCore: p.parryCore || '#ffd6ea',
        amber: p.amber || '#f59e0b',
        smoke: p.smoke || '#f1f5f9'
      }
    };
  }

  function clamp(val, min, max) {
    return val < min ? min : (val > max ? max : val);
  }

  function lerp(a, b, t) {
    return a + (b - a) * clamp(t, 0, 1);
  }

  function ensureStateCollections(state) {
    if (!state) return;
    if (!Array.isArray(state.shockwaves)) state.shockwaves = [];
    if (!Array.isArray(state.projectiles)) state.projectiles = [];
    if (!Array.isArray(state.lasers)) state.lasers = [];
    if (!Array.isArray(state.parryObjects)) state.parryObjects = [];
    if (!Array.isArray(state.orbs)) state.orbs = [];
    if (!Array.isArray(state.geysers)) state.geysers = [];
    if (!Array.isArray(state.floorDecals)) state.floorDecals = [];
    if (typeof state.vortex === 'undefined') state.vortex = null;
  }

  function playSfx(cb, name, fallbackName) {
    var audio = (cb && cb.audio) || SGB.Audio;
    if (!audio) return;
    if (typeof audio[name] === 'function') {
      audio[name]();
    } else if (fallbackName && typeof audio[fallbackName] === 'function') {
      audio[fallbackName]();
    }
  }

  function callToast(cb, text) {
    if (cb && typeof cb.showToast === 'function') {
      cb.showToast(text);
    }
  }

  function callShake(cb, mag, dur) {
    if (cb && typeof cb.addShake === 'function') {
      cb.addShake(mag, dur);
    }
  }

  function callParticles(cb, x, y, color, count, speed, upBias) {
    if (cb && typeof cb.spawnParticles === 'function') {
      cb.spawnParticles(x, y, color, count, speed, upBias);
    }
  }

  function callComicBurst(cb, x, y, text, color) {
    if (cb && typeof cb.spawnComicBurst === 'function') {
      cb.spawnComicBurst(x, y, text, color);
    } else if (cb && typeof cb.spawnFloatText === 'function') {
      cb.spawnFloatText(x, y, text, color);
    }
  }

  function callSmoke(cb, x, y, count) {
    if (cb && typeof cb.spawnSmoke === 'function') {
      cb.spawnSmoke(x, y, count);
    } else if (cb && typeof cb.spawnParticles === 'function') {
      cb.spawnParticles(x, y, '#f1f5f9', count || 4, 150, 0.35);
    }
  }

  function getIdleCooldown(boss) {
    var speed = boss.speedMul || 1.0;
    if (boss.phase >= 3) return 0.54 / speed;
    if (boss.phase === 2) return 0.70 / speed;
    return 0.92 / speed;
  }

  function getStunDuration(boss) {
    var speed = boss.speedMul || 1.0;
    var base = boss.phase >= 3 ? 1.12 : (boss.phase === 2 ? 1.24 : 1.35);
    return base / Math.sqrt(speed);
  }

  function addFloorDecal(state, kind, x, y, w, life, side) {
    if (!state) return;
    ensureStateCollections(state);
    if (state.floorDecals.length >= 18) {
      state.floorDecals.shift();
    }
    state.floorDecals.push({
      kind: kind,
      x: x,
      y: y,
      side: side || 0,
      w: w || 120,
      life: life || 4.0,
      maxLife: life || 4.0,
      seed: Math.floor(Math.random() * 10000)
    });
  }

  function addGeyser(state, x, opts) {
    if (!state) return;
    ensureStateCollections(state);
    var C = getConst();
    var o = opts || {};
    state.geysers.push({
      x: clamp(x, 115, C.CANVAS_W - 115),
      y: C.GROUND_Y,
      w: o.w || 64,
      maxH: o.maxH || 270,
      curH: 0,
      timer: 0,
      warnDur: typeof o.warnDur === 'number' ? o.warnDur : 0.62,
      activeDur: typeof o.activeDur === 'number' ? o.activeDur : 0.52,
      fadeDur: typeof o.fadeDur === 'number' ? o.fadeDur : 0.25,
      color: o.color || '#f43f5e',
      erupted: false,
      cause: o.cause || 'geyser'
    });
  }

  function spawnCounterOrbs(state, originX, originY, count, player) {
    if (!state) return;
    ensureStateCollections(state);
    var C = getConst();
    var total = count || 1;
    var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;

    for (var i = 0; i < total; i++) {
      var biasDir = originX < 240 ? 1 : (originX > C.CANVAS_W - 240 ? -1 : (px >= originX ? 1 : -1));
      var spread = total > 1 ? (i === 0 ? -1 : 1) * 90 : 0;
      var ox = clamp(originX + biasDir * (75 + i * 35) + spread + (Math.random() - 0.5) * 55, 120, C.CANVAS_W - 120);
      var oy = Math.min(originY - 46, C.GROUND_Y - 52);
      var vx = biasDir * (95 + Math.random() * 90) + (Math.random() - 0.5) * 90;
      var vy = -280 - Math.random() * 110;

      state.orbs.push({
        x: ox,
        y: oy,
        vx: vx,
        vy: vy,
        r: 15,
        life: 8.0,
        maxLife: 8.0
      });
    }
  }

  function spawnParryObject(state, opts) {
    if (!state) return;
    ensureStateCollections(state);
    var C = getConst();
    var life = opts.life || 5.0;
    state.parryObjects.push({
      x: clamp(opts.x, 105, C.CANVAS_W - 105),
      y: clamp(opts.y, 155, C.GROUND_Y - 62),
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      r: opts.r || 22,
      rot: typeof opts.rot === 'number' ? opts.rot : (Math.random() * Math.PI * 2),
      life: life,
      maxLife: life,
      parryable: true,
      parried: false,
      harmless: opts.harmless !== false,
      kind: opts.kind || 'pink_star',
      gravity: typeof opts.gravity === 'number' ? opts.gravity : 0
    });
  }

  function spawnStunPinkStar(state, boss, player, count) {
    var C = getConst();
    var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
    var n = count || 1;
    var baseDir = boss.x < 260 ? 1 : (boss.x > C.CANVAS_W - 260 ? -1 : (px >= boss.x ? 1 : -1));
    for (var i = 0; i < n; i++) {
      var dir = (i % 2 === 0) ? baseDir : -baseDir;
      spawnParryObject(state, {
        x: clamp(boss.x + dir * (155 + i * 45), 150, C.CANVAS_W - 150),
        y: C.GROUND_Y - (122 + (i % 2) * 32),
        vx: dir * 34,
        vy: 0,
        r: 22,
        life: 4.8,
        harmless: true,
        kind: 'pink_star',
        gravity: 0
      });
    }
  }

  var BASE_SKILLS = [
    'METEOR_SLAM',
    'PINBALL_RICOCHET',
    'PRISM_GLASSES_BEAM',
    'GRAVITY_METEOR_SHOWER',
    'GRAVITY_WELL_RING',
    'BELLY_BOUNCE_BLITZ'
  ];

  var PHASE3_SKILLS = [
    'METEOR_SLAM',
    'PINBALL_RICOCHET',
    'PRISM_GLASSES_BEAM',
    'GRAVITY_METEOR_SHOWER',
    'GRAVITY_WELL_RING',
    'BELLY_BOUNCE_BLITZ',
    'GRAVITY_PRESSURE_COMBO'
  ];

  function createShuffledBag(phase, excludeFirst) {
    var src = phase >= 3 ? PHASE3_SKILLS : BASE_SKILLS;
    var bag = src.slice();
    for (var i = bag.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }
    if (excludeFirst && bag[0] === excludeFirst && bag.length > 1) {
      var swapIdx = 1 + Math.floor(Math.random() * (bag.length - 1));
      var t = bag[0];
      bag[0] = bag[swapIdx];
      bag[swapIdx] = t;
    }
    return bag;
  }

  function createBoss(diffConfig) {
    var C = getConst();
    var cfg = diffConfig || {};
    var hp = (typeof cfg.bossHp === 'number' && cfg.bossHp > 0) ? cfg.bossHp : 300;
    var speedMul = (typeof cfg.speedMul === 'number' && cfg.speedMul > 0) ? cfg.speedMul : 1.0;

    return {
      x: 960,
      y: C.GROUND_Y,
      vx: 0,
      vy: 0,
      size: 250,
      hp: hp,
      maxHp: hp,
      phase: 1,
      anim: 'idle',
      animTime: 0,
      angle: 0,
      scaleX: 1,
      scaleY: 1,
      facing: -1,
      state: 'IDLE',
      stateTimer: 0,
      cooldown: 0.85,
      skillName: '',
      lastSkill: '',
      targetX: 640,
      dir: -1,
      bounces: 0,
      slamsLeft: 0,
      waveCount: 0,
      trails: [],
      hitFlash: 0,
      telegraph: null,
      stunSpawnsDone: false,
      speedMul: speedMul,

      // Internal AI state
      _skillBag: createShuffledBag(1, 'METEOR_SLAM'),
      _firstSkillDone: false,
      _nextForcedSkill: '',
      _slamIndex: 0,
      _rollStarTimer: 0,
      _rollStarsSpawned: 0,
      _rollSmokeTimer: 0,
      _hopFromX: 960,
      _hopToX: 640,
      _hopPeakY: 350,
      _hopDur: 0.75,
      _hopsLeft: 0,
      _laserMode: 'low_jump',
      _laserFollowup: false,
      _laserWarnDur: 0.6,
      _laserFireDur: 1.0,
      _laserSparkSpawned: false,
      _laserFloorSparksSent: 0,
      _laserShardFired: false,
      _laserObj: null,
      _showerPatternIdx: 0,
      _barrageSafeCol: -1,
      _vortexRingCount: 0,
      _vortexAngleOffset: 0,
      _comboGeysersSent: 0,
      _comboVolleysSent: 0,
      _comboSweepDir: 1,
      _customStunDur: 0,
      _customStunOrbs: 1,
      _customStunStars: 1
    };
  }

  function getActiveFrameCol(boss) {
    var anims = SGB.BOSS_ANIMS || {
      idle: { frames: [0, 1, 0, 2], fps: 5, loop: true },
      charge: { frames: [3, 4], fps: 8, loop: true },
      air_drop: { frames: [5, 6, 5, 7], fps: 12, loop: true },
      smash: { frames: [8, 9], fps: 10, loop: false },
      roll: { frames: [10], fps: 1, loop: true },
      stun: { frames: [11, 12], fps: 5, loop: true }
    };
    var anim = anims[boss.anim] || anims.idle;
    var animTime = boss.animTime || 0;
    var idx = anim.loop
      ? (Math.floor(animTime * anim.fps) % anim.frames.length)
      : Math.min(Math.floor(animTime * anim.fps), anim.frames.length - 1);
    return anim.frames[idx];
  }

  function getBossHurtbox(boss) {
    if (!boss) return { cx: 960, cy: 500, r: 85 };
    var size = boss.size || 250;
    var metrics = SGB.BOSS_FRAME_METRICS;

    if (Array.isArray(metrics) && metrics.length === 13) {
      var col = getActiveFrameCol(boss);
      var m = metrics[col];
      if (m) {
        var effScale = m.scale || 1;
        var sy = boss.scaleY || 1;
        var sx = boss.scaleX || 1;
        var avgMass = ((m.wNorm || 0.78) + (m.hNorm || 0.80)) * 0.5;
        var bodyOff = Math.max(0.28, (m.footY || 0.95) - (m.centerY || 0.52));
        var cy = boss.y - size * bodyOff * effScale * sy;
        var rawR = size * avgMass * effScale * ((sx + sy) * 0.5) * 0.43;

        if (boss.state === 'ROLLING' || boss.state === 'CHARGE' || boss.state === 'RICOCHET_AIR' || boss.anim === 'roll') {
          return {
            cx: boss.x,
            cy: clamp(cy, boss.y - size * 0.55, boss.y - size * 0.32),
            r: clamp(rawR * 0.92, size * 0.30, size * 0.34)
          };
        }
        return {
          cx: boss.x,
          cy: cy,
          r: clamp(rawR, size * 0.32, size * 0.39)
        };
      }
    }

    if (boss.state === 'SMASH' || boss.anim === 'smash') {
      return { cx: boss.x, cy: boss.y - size * 0.38, r: size * 0.37 };
    }
    if (boss.state === 'ROLLING' || boss.state === 'CHARGE' || boss.state === 'RICOCHET_AIR' || boss.anim === 'roll') {
      return { cx: boss.x, cy: boss.y - size * 0.45, r: size * 0.33 };
    }
    if (boss.state === 'STUN' || boss.anim === 'stun') {
      return { cx: boss.x, cy: boss.y - size * 0.44, r: size * 0.35 };
    }
    if (boss.skillName === 'PRISM_GLASSES_BEAM' && boss._laserMode === 'high_duck' &&
        (boss.state === 'AIM' || boss.state === 'MOVE_SIDE')) {
      return { cx: boss.x, cy: boss.y - size * 0.42, r: size * 0.34 };
    }
    return { cx: boss.x, cy: boss.y - size * 0.46, r: size * 0.35 };
  }

  function isBossBodyDangerous(boss) {
    if (!boss || boss.hp <= 0) return false;
    var st = boss.state;
    return (
      st === 'FALLING' ||
      st === 'SMASH' ||
      st === 'ROLLING' ||
      st === 'LAND' ||
      st === 'HOP_AIR' ||
      st === 'RICOCHET_AIR'
    );
  }

  function enterStun(boss, dur, orbs, stars) {
    boss.vx = 0;
    boss.vy = 0;
    boss.angle = 0;
    boss.telegraph = null;
    boss.state = 'STUN';
    boss.stateTimer = 0;
    boss.anim = 'stun';
    boss.animTime = 0;
    boss.stunSpawnsDone = false;
    boss._customStunDur = dur || 0;
    boss._customStunOrbs = typeof orbs === 'number' ? orbs : 1;
    boss._customStunStars = typeof stars === 'number' ? stars : 1;
  }

  function finishSkillToIdle(boss) {
    boss.state = 'IDLE';
    boss.stateTimer = 0;
    boss.anim = 'idle';
    boss.animTime = 0;
    boss.skillName = '';
    boss.telegraph = null;
    boss.angle = 0;
    boss.vx = 0;
    boss.vy = 0;
    boss.cooldown = getIdleCooldown(boss);
  }

  function updateCommonStun(boss, dt, player, state) {
    var C = getConst();
    boss.scaleX = lerp(boss.scaleX, 1, dt * 8);
    boss.scaleY = lerp(boss.scaleY, 1, dt * 8);
    boss.y = lerp(boss.y, C.GROUND_Y, dt * 10);

    if (!boss.stunSpawnsDone) {
      boss.stunSpawnsDone = true;
      if (boss._customStunOrbs > 0) {
        spawnCounterOrbs(state, boss.x, C.GROUND_Y, boss._customStunOrbs, player);
      }
      if (boss._customStunStars > 0) {
        spawnStunPinkStar(state, boss, player, boss._customStunStars);
      }
    }

    var stunDur = boss._customStunDur > 0 ? boss._customStunDur : getStunDuration(boss);
    if (boss.stateTimer >= stunDur) {
      boss._customStunDur = 0;
      finishSkillToIdle(boss);
    }
  }

  // ===========================================================================
  // Skill 1: METEOR_SLAM (泰山陨石压顶 · 裂地喷泉)
  // ===========================================================================
  var METEOR_SLAM = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'METEOR_SLAM';
      boss.state = 'TELEGRAPH';
      boss.stateTimer = 0;
      boss.anim = 'charge';
      boss.animTime = 0;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss.stunSpawnsDone = false;
      boss._slamIndex = 0;

      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
      boss.targetX = clamp(px, 140, C.CANVAS_W - 140);
      boss.facing = px >= boss.x ? 1 : -1;
      boss.slamsLeft = boss.phase >= 3 ? 3 : (boss.phase === 2 ? 2 : 1);
      boss.telegraph = { type: 'slam', x: boss.targetX, pulse: 0.6 };

      var toastText = boss.phase >= 3
        ? '三连陨石压顶 · 裂地喷泉'
        : (boss.phase === 2 ? '二连陨石压顶 · 裂地喷泉' : '泰山陨石压顶');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;

      if (boss.state === 'TELEGRAPH') {
        boss.targetX = clamp(lerp(boss.targetX, px, dt * 6.0), 140, C.CANVAS_W - 140);
        boss.facing = px >= boss.x ? 1 : -1;
        boss.scaleX = lerp(boss.scaleX, 1.08, dt * 10);
        boss.scaleY = lerp(boss.scaleY, 0.92, dt * 10);
        boss.telegraph = {
          type: 'slam',
          x: boss.targetX,
          pulse: 0.55 + 0.45 * Math.abs(Math.sin(boss.stateTimer * 14))
        };

        var teleDur = (boss.phase >= 3 ? 0.44 : (boss.phase === 2 ? 0.50 : 0.58)) / speed;
        if (boss.stateTimer >= teleDur) {
          boss.state = 'ASCEND';
          boss.stateTimer = 0;
          boss.anim = 'air_drop';
          boss.animTime = 0;
          boss.vy = -(boss.phase >= 3 ? 1840 : (boss.phase === 2 ? 1700 : 1550)) * Math.sqrt(speed);
          boss.scaleX = 0.88;
          boss.scaleY = 1.14;
          playSfx(cb, 'feintWhoosh', 'smokeDash');
          callSmoke(cb, boss.x, C.GROUND_Y - 12, 5);
        }
      } else if (boss.state === 'ASCEND') {
        boss.y += boss.vy * dt;
        boss.targetX = clamp(lerp(boss.targetX, px, dt * 5.0), 140, C.CANVAS_W - 140);
        boss.telegraph = {
          type: 'slam',
          x: boss.targetX,
          pulse: 0.6 + 0.4 * Math.abs(Math.sin(boss.stateTimer * 18))
        };

        if (boss.y < -220) {
          boss.x = boss.targetX;
          boss.y = -210;
          boss.vy = 0;
          boss.state = 'LOCK';
          boss.stateTimer = 0;
        }
      } else if (boss.state === 'LOCK') {
        boss.telegraph = {
          type: 'slam',
          x: boss.x,
          pulse: 0.7 + 0.3 * Math.abs(Math.sin(boss.stateTimer * 26))
        };

        var lockDur = (boss.phase >= 3 ? 0.28 : (boss.phase === 2 ? 0.36 : 0.46)) / speed;
        if (boss.stateTimer >= lockDur) {
          boss.state = 'FALLING';
          boss.stateTimer = 0;
          boss.vy = (boss.phase >= 3 ? 1860 : (boss.phase === 2 ? 1680 : 1480)) * speed;
        }
      } else if (boss.state === 'FALLING') {
        boss.y += boss.vy * dt;
        boss.scaleX = 0.88;
        boss.scaleY = 1.14;
        boss.telegraph = { type: 'slam', x: boss.x, pulse: 1.0 };

        if (boss.y >= C.GROUND_Y) {
          boss.y = C.GROUND_Y;
          boss.vy = 0;
          boss.scaleX = 1.20;
          boss.scaleY = 0.82;
          boss.telegraph = null;
          boss.state = 'SMASH';
          boss.stateTimer = 0;
          boss.anim = 'smash';
          boss.animTime = 0;

          playSfx(cb, 'slam');
          callShake(cb, boss.phase >= 3 ? 18 : 15, 0.30);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.cream, 22, 340, 0.65);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.amber, 12, 270, 0.55);
          callSmoke(cb, boss.x, C.GROUND_Y - 10, 6);
          callComicBurst(
            cb,
            boss.x,
            C.GROUND_Y - 160,
            boss.slamsLeft === 1 && boss.phase >= 3 ? 'KABOOM!' : 'WHAM!',
            C.PALETTE.gold
          );

          // Persistent stage floor crack decal
          addFloorDecal(state, 'crack', boss.x, C.GROUND_Y, 152, 4.8, 0);

          // Dual shockwaves with 1 guaranteed PINK parryable wave
          var waveSpd = (boss.phase >= 3 ? 560 : (boss.phase === 2 ? 495 : 420)) * speed;
          var playerOnLeft = px <= boss.x;
          var leftParry = (boss._slamIndex % 2 === 0) ? playerOnLeft : !playerOnLeft;
          state.shockwaves.push({
            x: boss.x - 42,
            y: C.GROUND_Y,
            vx: -waveSpd,
            w: 38,
            h: 46,
            life: 2.6,
            maxLife: 2.6,
            parryable: leftParry,
            parried: false
          });
          state.shockwaves.push({
            x: boss.x + 42,
            y: C.GROUND_Y,
            vx: waveSpd,
            w: 38,
            h: 46,
            life: 2.6,
            maxLife: 2.6,
            parryable: !leftParry,
            parried: false
          });

          // Phase 2 & 3: erupt 2 timed floor geysers flanking the impact cracks
          if (boss.phase >= 2) {
            var leftGx = clamp(boss.x - 195, 120, C.CANVAS_W - 120);
            var rightGx = clamp(boss.x + 195, 120, C.CANVAS_W - 120);
            var gColor = boss.phase >= 3 ? '#dc2626' : '#f43f5e';
            var warnT = 0.62 / Math.sqrt(speed);
            if (Math.abs(leftGx - boss.x) >= 95) {
              addGeyser(state, leftGx, { w: 64, maxH: 270, warnDur: warnT, activeDur: 0.52, fadeDur: 0.25, color: gColor, cause: 'geyser' });
            }
            if (Math.abs(rightGx - boss.x) >= 95) {
              addGeyser(state, rightGx, { w: 64, maxH: 270, warnDur: warnT, activeDur: 0.52, fadeDur: 0.25, color: gColor, cause: 'geyser' });
            }
          }

          boss._slamIndex += 1;
        }
      } else if (boss.state === 'SMASH') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 10);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 10);
        var smashDur = (boss.phase >= 3 ? 0.30 : (boss.phase === 2 ? 0.36 : 0.42)) / speed;

        if (boss.stateTimer >= smashDur) {
          boss.slamsLeft -= 1;
          if (boss.slamsLeft > 0) {
            boss.state = 'ASCEND';
            boss.stateTimer = 0;
            boss.anim = 'air_drop';
            boss.animTime = 0;
            boss.vy = -(boss.phase >= 3 ? 1900 : 1760) * Math.sqrt(speed);
            boss.targetX = clamp(px, 140, C.CANVAS_W - 140);
            playSfx(cb, 'feintWhoosh', 'smokeDash');
            callSmoke(cb, boss.x, C.GROUND_Y - 12, 4);
          } else {
            enterStun(boss, 0, 1, 1);
          }
        }
      } else if (boss.state === 'STUN') {
        updateCommonStun(boss, dt, player, state);
      }
    }
  };

  // ===========================================================================
  // Skill 2: PINBALL_RICOCHET (弹球狂滚 · 火花弹射)
  // ===========================================================================
  var PINBALL_RICOCHET = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'PINBALL_RICOCHET';
      boss.state = 'CHARGE';
      boss.stateTimer = 0;
      boss.anim = 'roll';
      boss.animTime = 0;
      boss.y = C.GROUND_Y;
      boss.vx = 0;
      boss.vy = 0;
      boss.angle = 0;
      boss.trails = [];
      boss.stunSpawnsDone = false;

      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
      boss.dir = px >= boss.x ? 1 : -1;
      if (boss.x < 190) boss.dir = 1;
      if (boss.x > C.CANVAS_W - 190) boss.dir = -1;
      boss.facing = boss.dir;

      boss.bounces = boss.phase >= 3 ? 2 : (boss.phase === 2 ? 1 : 0);
      boss._rollSmokeTimer = 0;
      boss._rollStarTimer = 0;
      boss._rollStarsSpawned = 0;
      boss.telegraph = { type: 'roll', dir: boss.dir, y: C.GROUND_Y, x: boss.x, pulse: 0.6 };

      var toastText = boss.phase >= 3
        ? '弹球狂滚 · 二段凌空弹射'
        : (boss.phase === 2 ? '弹球狂滚 · 凌空反弹出击' : '弹球狂滚 · 火花弹射');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    spawnWallDebris: function (boss, state, hitRight, speed) {
      var C = getConst();
      var count = boss.phase >= 2 ? 3 : 2;
      var inward = hitRight ? -1 : 1;
      var pinkIdx = Math.floor(count * 0.5); // middle debris is guaranteed PINK!

      for (var i = 0; i < count; i++) {
        var isPink = (i === pinkIdx);
        var vxMag = (240 + i * 145) * Math.sqrt(speed);
        var vyMag = -(480 + (count - 1 - i) * 95);
        state.projectiles.push({
          x: boss.x + inward * 30,
          y: C.GROUND_Y - 120,
          vx: inward * vxMag,
          vy: vyMag,
          r: isPink ? 22 : 19,
          rot: Math.random() * Math.PI * 2,
          life: 3.6,
          maxLife: 3.6,
          parryable: isPink,
          parried: false,
          kind: 'debris',
          warnTime: 0,
          gravity: 900,
          bouncesLeft: isPink ? 1 : 0,
          cause: 'roll'
        });
      }
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
      var rollSpeed = (boss.phase >= 3 ? 850 : (boss.phase === 2 ? 765 : 675)) * speed;

      if (boss.state === 'CHARGE') {
        boss.angle += boss.dir * dt * 16;
        boss.scaleX = lerp(boss.scaleX, 1.05, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 0.95, dt * 8);
        boss.telegraph = {
          type: 'roll',
          dir: boss.dir,
          y: C.GROUND_Y,
          x: boss.x,
          pulse: 0.55 + 0.45 * Math.abs(Math.sin(boss.stateTimer * 16))
        };

        boss._rollSmokeTimer += dt;
        if (boss._rollSmokeTimer >= 0.13) {
          boss._rollSmokeTimer = 0;
          callSmoke(cb, boss.x - boss.dir * 52, C.GROUND_Y - 16, 2);
          callParticles(cb, boss.x - boss.dir * 45, C.GROUND_Y - 8, C.PALETTE.gold, 3, 150, 0.35);
        }

        var chargeDur = (boss.phase >= 3 ? 0.54 : (boss.phase === 2 ? 0.58 : 0.64)) / speed;
        if (boss.stateTimer >= chargeDur) {
          boss.state = 'ROLLING';
          boss.stateTimer = 0;
          boss.telegraph = null;
          boss.scaleX = 1;
          boss.scaleY = 1;
          boss.vx = boss.dir * rollSpeed;
          boss._rollStarTimer = 0.24;
          boss._rollStarsSpawned = 0;
          playSfx(cb, 'smokeDash');
          callSmoke(cb, boss.x - boss.dir * 55, C.GROUND_Y - 22, 6);
        }
      } else if (boss.state === 'ROLLING') {
        boss.x += boss.vx * dt;
        boss.angle += boss.dir * dt * (12 + boss.phase * 1.8);

        boss.trails.push({ x: boss.x, y: boss.y, angle: boss.angle, alpha: 0.48 });
        if (boss.trails.length > 8) boss.trails.shift();

        // Mid-roll harmless bouncing PINK parry stars
        var maxStars = boss.phase >= 2 ? 2 : 1;
        boss._rollStarTimer -= dt;
        if (boss._rollStarsSpawned < maxStars && boss._rollStarTimer <= 0 &&
            boss.x > 210 && boss.x < C.CANVAS_W - 210) {
          boss._rollStarsSpawned += 1;
          boss._rollStarTimer = (boss.phase >= 3 ? 0.42 : 0.50) / speed;
          spawnParryObject(state, {
            x: boss.x - boss.dir * 38,
            y: C.GROUND_Y - 118,
            vx: -boss.dir * (115 + Math.random() * 45),
            vy: -320,
            r: 22,
            life: 4.4,
            harmless: true,
            kind: 'pink_star',
            gravity: 520
          });
        }

        var hitRight = boss.dir > 0 && boss.x >= C.CANVAS_W - 115;
        var hitLeft = boss.dir < 0 && boss.x <= 115;

        if (hitRight || hitLeft) {
          boss.x = hitRight ? (C.CANVAS_W - 115) : 115;
          var wallX = hitRight ? (C.CANVAS_W - 42) : 42;
          addFloorDecal(state, 'wall_dent', wallX, C.GROUND_Y - 105, 96, 3.6, hitRight ? 1 : -1);
          playSfx(cb, 'pinballCrash', 'bounce');
          callShake(cb, 14, 0.28);
          callParticles(cb, boss.x + boss.dir * 45, C.GROUND_Y - 95, C.PALETTE.gold, 18, 320, 0.40);
          callSmoke(cb, boss.x + boss.dir * 35, C.GROUND_Y - 82, 6);
          callComicBurst(cb, boss.x - boss.dir * 52, C.GROUND_Y - 180, 'CRASH!', C.PALETTE.crimson);

          PINBALL_RICOCHET.spawnWallDebris(boss, state, hitRight, speed);

          if (boss.bounces > 0) {
            // Phase 2/3: launch a giant Cuphead pinball parabolic leap across the sky!
            boss.bounces -= 1;
            boss.dir *= -1;
            boss.facing = boss.dir;
            boss.vx = 0;
            boss._hopFromX = boss.x;
            var farTarget = boss.dir > 0
              ? clamp(Math.max(760, px + 80), 720, C.CANVAS_W - 165)
              : clamp(Math.min(520, px - 80), 165, 560);
            boss._hopToX = farTarget;
            boss._hopPeakY = 305;
            boss._hopDur = (boss.phase >= 3 ? 0.80 : 0.90) / speed;
            boss.state = 'RICOCHET_AIR';
            boss.stateTimer = 0;
            boss.anim = 'roll';
            boss.telegraph = {
              type: 'hop_arc',
              fromX: boss._hopFromX,
              fromY: C.GROUND_Y,
              toX: boss._hopToX,
              peakY: boss._hopPeakY,
              progress: 0
            };
            playSfx(cb, 'boingHop', 'bounce');
          } else {
            boss.trails = [];
            enterStun(boss, 0, boss.phase >= 2 ? 2 : 1, 1);
          }
        }
      } else if (boss.state === 'RICOCHET_AIR') {
        var u = clamp(boss.stateTimer / Math.max(0.1, boss._hopDur), 0, 1);
        boss.x = lerp(boss._hopFromX, boss._hopToX, u);
        boss.y = C.GROUND_Y - 4 * u * (1 - u) * (C.GROUND_Y - boss._hopPeakY);
        boss.angle += boss.dir * dt * 18;
        boss.trails.push({ x: boss.x, y: boss.y, angle: boss.angle, alpha: 0.44 });
        if (boss.trails.length > 8) boss.trails.shift();

        boss.telegraph = {
          type: 'hop_arc',
          fromX: boss._hopFromX,
          fromY: C.GROUND_Y,
          toX: boss._hopToX,
          peakY: boss._hopPeakY,
          progress: u
        };

        if (u >= 1) {
          boss.y = C.GROUND_Y;
          boss.angle = 0;
          boss.telegraph = null;
          boss.scaleX = 1.20;
          boss.scaleY = 0.82;
          boss.state = 'SMASH';
          boss.stateTimer = 0;
          boss.anim = 'smash';
          boss.animTime = 0;
          playSfx(cb, 'slam');
          callShake(cb, 13, 0.24);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.cream, 16, 290, 0.6);
          callSmoke(cb, boss.x, C.GROUND_Y - 12, 5);
          callComicBurst(cb, boss.x, C.GROUND_Y - 165, 'WHAM!', C.PALETTE.gold);
          addFloorDecal(state, 'crack', boss.x, C.GROUND_Y, 136, 4.2, 0);
        }
      } else if (boss.state === 'SMASH') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 10);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 10);
        if (boss.stateTimer >= 0.28 / speed) {
          if (boss.bounces > 0) {
            // Phase 3 second ricochet leg: immediately roll back toward the opposite wall!
            boss.dir = boss.x > C.CANVAS_W * 0.5 ? -1 : 1;
            boss.facing = boss.dir;
            boss.state = 'ROLLING';
            boss.stateTimer = 0;
            boss.anim = 'roll';
            boss.vx = boss.dir * (rollSpeed * 1.04);
            boss._rollStarsSpawned = 0;
            boss._rollStarTimer = 0.26 / speed;
            playSfx(cb, 'smokeDash');
          } else {
            boss.trails = [];
            enterStun(boss, 0, boss.phase >= 2 ? 2 : 1, 1);
          }
        }
      } else if (boss.state === 'STUN') {
        updateCommonStun(boss, dt, player, state);
      }
    }
  };

  // ===========================================================================
  // Skill 3: PRISM_GLASSES_BEAM (眼镜棱镜死光 · 复合扫射)
  // ===========================================================================
  var PRISM_GLASSES_BEAM = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'PRISM_GLASSES_BEAM';
      boss.state = 'MOVE_SIDE';
      boss.stateTimer = 0;
      boss.anim = 'charge';
      boss.animTime = 0;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss._laserObj = null;
      boss._laserSparkSpawned = false;
      boss._laserFloorSparksSent = 0;
      boss._laserShardFired = false;

      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
      boss.targetX = px > C.CANVAS_W * 0.5 ? 185 : (C.CANVAS_W - 185);
      boss.facing = boss.targetX < C.CANVAS_W * 0.5 ? 1 : -1;

      if (boss.phase >= 3) {
        boss._laserMode = 'low_jump';
        boss._laserFollowup = true;
        callToast(cb, '眼镜棱镜死光 · 高低连扫');
      } else if (boss.phase === 2) {
        boss._laserMode = 'high_duck';
        boss._laserFollowup = false;
        callToast(cb, '棱镜死光 · 下蹲躲光跳火花');
      } else {
        boss._laserMode = 'low_jump';
        boss._laserFollowup = false;
        callToast(cb, '眼镜棱镜死光 · 起跳闪避');
      }

      boss.telegraph = {
        type: 'prism',
        x: boss.x + boss.facing * 24,
        y: boss.y - boss.size * 0.74,
        facing: boss.facing,
        pulse: 0.6,
        mode: boss._laserMode
      };
      playSfx(cb, 'glint');
    },

    spawnBeam: function (boss, state) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var fromLeft = boss.x < C.CANVAS_W * 0.5;
      var mode = boss._laserMode;
      var startAngle, endAngle, ox, oy, warnDur, fireDur;

      if (mode === 'high_duck') {
        // Horizontal head-height beam around y ~ 556..560 across entire arena:
        // Standing Cuphead center (584, r=15, hit <= 30): perp 24..28 -> 100% HITS
        // Crouching Cuphead center (599, r=12, hit <= 27): perp 39..43 -> 100% SAFE + GRAZE!
        ox = boss.x + (fromLeft ? 30 : -30);
        oy = 558;
        startAngle = fromLeft ? 0.002 : (Math.PI - 0.002);
        endAngle = fromLeft ? -0.002 : (Math.PI + 0.002);
        warnDur = (boss.phase >= 3 ? 0.48 : 0.56) / speed;
        fireDur = (boss.phase >= 3 ? 0.78 : 0.92) / speed;
      } else {
        ox = boss.x + (fromLeft ? 22 : -22);
        oy = boss.y - boss.size * 0.72;
        startAngle = fromLeft ? 0.58 : (Math.PI - 0.58);
        endAngle = fromLeft ? 0.22 : (Math.PI - 0.22);
        warnDur = (boss.phase >= 3 ? 0.48 : 0.60) / speed;
        fireDur = (boss.phase >= 3 ? 0.84 : 1.08) / speed;
      }

      boss._laserWarnDur = warnDur;
      boss._laserFireDur = fireDur;
      boss._laserSparkSpawned = false;
      boss._laserFloorSparksSent = 0;
      boss._laserShardFired = false;

      var laserObj = {
        ox: ox,
        oy: oy,
        angle: startAngle,
        endAngle: endAngle,
        curAngle: startAngle,
        timer: 0,
        warnDur: warnDur,
        fireDur: fireDur,
        fired: false,
        sweepMode: mode,
        _scorchTimer: 0,
        _scorchSfxDone: false
      };
      boss._laserObj = laserObj;
      state.lasers.push(laserObj);
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var fromLeft = boss.targetX < C.CANVAS_W * 0.5;
      var dir = fromLeft ? 1 : -1;

      if (boss.state === 'MOVE_SIDE') {
        var targetY = boss._laserMode === 'high_duck' ? C.GROUND_Y : 535;
        boss.x = lerp(boss.x, boss.targetX, dt * 7.2);
        boss.y = lerp(boss.y, targetY, dt * 7.2);
        boss.facing = dir;

        if (boss._laserMode === 'high_duck') {
          boss.scaleX = lerp(boss.scaleX, 1.12, dt * 8);
          boss.scaleY = lerp(boss.scaleY, 0.86, dt * 8);
        } else {
          boss.scaleX = lerp(boss.scaleX, 1.0, dt * 8);
          boss.scaleY = lerp(boss.scaleY, 1.0, dt * 8);
        }

        boss.telegraph = {
          type: 'prism',
          x: boss.x + dir * 24,
          y: boss._laserMode === 'high_duck' ? 558 : (boss.y - boss.size * 0.72),
          facing: dir,
          pulse: 0.55 + 0.45 * Math.abs(Math.sin(boss.stateTimer * 20)),
          mode: boss._laserMode
        };

        var moveDur = (boss.phase >= 3 ? 0.48 : (boss.phase === 2 ? 0.56 : 0.62)) / speed;
        if (boss.stateTimer >= moveDur) {
          boss.x = boss.targetX;
          boss.y = targetY;
          boss.state = 'AIM';
          boss.stateTimer = 0;
          PRISM_GLASSES_BEAM.spawnBeam(boss, state);
        }
      } else if (boss.state === 'AIM') {
        // Keep prism lens glint alive during warning phase, clear once beam fires
        if (boss.stateTimer < boss._laserWarnDur) {
          boss.telegraph = {
            type: 'prism',
            x: boss._laserObj ? boss._laserObj.ox : (boss.x + dir * 24),
            y: boss._laserObj ? boss._laserObj.oy : (boss.y - boss.size * 0.72),
            facing: dir,
            pulse: 0.7 + 0.3 * Math.abs(Math.sin(boss.stateTimer * 28)),
            mode: boss._laserMode
          };
        } else {
          boss.telegraph = null;
        }

        // Drifting PINK parry prism mid-arena during low_jump sweep
        if (boss._laserMode === 'low_jump' && boss.stateTimer >= boss._laserWarnDur && !boss._laserSparkSpawned) {
          boss._laserSparkSpawned = true;
          spawnParryObject(state, {
            x: fromLeft ? 680 : 600,
            y: C.GROUND_Y - 148,
            vx: -dir * 52,
            vy: 0,
            r: 22,
            life: 3.9,
            harmless: true,
            kind: 'pink_orb',
            gravity: 0
          });
        }

        // Phase 2 high_duck combo: 3 spaced floor-skimming spark orbs (1 guaranteed PINK!)
        // Staggered so sparks sweep across mid-arena right as the high beam ends (or smoke-dashable early!)
        if (boss.phase === 2 && boss._laserMode === 'high_duck' && boss._laserFloorSparksSent < 3) {
          var sparkStart = boss._laserWarnDur + boss._laserFireDur * 0.42;
          var sparkInterval = 0.46 / speed;
          if (boss.stateTimer >= sparkStart + boss._laserFloorSparksSent * sparkInterval) {
            var sIdx = boss._laserFloorSparksSent;
            var isPinkSpark = (sIdx === 1); // middle floor spark is guaranteed PINK!
            state.projectiles.push({
              x: boss.x + dir * 56,
              y: C.GROUND_Y - 18,
              vx: dir * (350 * speed),
              vy: 0,
              r: isPinkSpark ? 22 : 19,
              rot: 0,
              life: 4.0,
              maxLife: 4.0,
              parryable: isPinkSpark,
              parried: false,
              kind: 'floor_spark',
              warnTime: 0,
              cause: 'laser'
            });
            boss._laserFloorSparksSent += 1;
            callParticles(cb, boss.x + dir * 56, C.GROUND_Y - 18, isPinkSpark ? C.PALETTE.parryPink : C.PALETTE.gold, 6, 180, 0.4);
          }
        }

        // Phase 3 follow-up high_duck finale: release a 3-way prism_shard burst (1 PINK) right at beam climax
        if (boss.phase >= 3 && boss._laserMode === 'high_duck' && !boss._laserShardFired &&
            boss.stateTimer >= boss._laserWarnDur + boss._laserFireDur * 0.78) {
          boss._laserShardFired = true;
          var shardAngles = fromLeft ? [-0.36, -0.14, 0.08] : [Math.PI + 0.36, Math.PI + 0.14, Math.PI - 0.08];
          var ox = boss.x + dir * 32;
          var oy = 540;
          for (var si = 0; si < shardAngles.length; si++) {
            var sa = shardAngles[si];
            var isPinkShard = (si === 1);
            var spd = 430 * speed;
            state.projectiles.push({
              x: ox,
              y: oy,
              vx: Math.cos(sa) * spd,
              vy: Math.sin(sa) * spd,
              r: isPinkShard ? 21 : 18,
              rot: sa,
              life: 3.4,
              maxLife: 3.4,
              parryable: isPinkShard,
              parried: false,
              kind: 'prism_shard',
              warnTime: 0,
              cause: 'laser'
            });
          }
          playSfx(cb, 'ringBurst', 'glint');
          callComicBurst(cb, ox + dir * 40, oy - 55, 'ZAP!', C.PALETTE.cyan);
        }

        var extraWait = (boss.phase === 2 && boss._laserMode === 'high_duck') ? (0.45 / speed) : 0.10;
        var totalAimDur = boss._laserWarnDur + boss._laserFireDur + extraWait;
        if (boss.stateTimer >= totalAimDur) {
          boss._laserObj = null;
          boss.telegraph = null;
          if (boss._laserFollowup) {
            boss._laserFollowup = false;
            boss._laserMode = 'high_duck';
            boss.state = 'MOVE_SIDE';
            boss.stateTimer = 0.22 / speed;
            callToast(cb, '高光束 · 快下蹲！');
            playSfx(cb, 'glint');
          } else if (boss.y < C.GROUND_Y - 4) {
            boss.state = 'LAND';
            boss.stateTimer = 0;
            boss.anim = 'air_drop';
            boss.animTime = 0;
          } else {
            boss.y = C.GROUND_Y;
            boss.scaleX = 1;
            boss.scaleY = 1;
            spawnCounterOrbs(state, C.CANVAS_W * 0.5, C.GROUND_Y, 1, player);
            finishSkillToIdle(boss);
          }
        }
      } else if (boss.state === 'LAND') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 10);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 10);
        boss.y += 920 * speed * dt;
        if (boss.y >= C.GROUND_Y) {
          boss.y = C.GROUND_Y;
          boss.scaleX = 1.14;
          boss.scaleY = 0.88;
          playSfx(cb, 'slam');
          callShake(cb, 7, 0.18);
          callSmoke(cb, boss.x, C.GROUND_Y - 10, 4);
          spawnCounterOrbs(state, C.CANVAS_W * 0.5, C.GROUND_Y, 1, player);
          finishSkillToIdle(boss);
        }
      }
    }
  };

  // ===========================================================================
  // Skill 4: GRAVITY_METEOR_SHOWER (招牌摊手 · 变奏流星雨, y = 395 HUD/toast-safe)
  // ===========================================================================
  var GRAVITY_METEOR_SHOWER = {
    start: function (boss, player, state, cb) {
      boss.skillName = 'GRAVITY_METEOR_SHOWER';
      boss.state = 'RISE';
      boss.stateTimer = 0;
      boss.anim = 'idle';
      boss.animTime = 0;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss.waveCount = 0;
      boss.telegraph = null;
      boss._barrageSafeCol = -1;

      var toastText = boss.phase >= 3
        ? '招牌摊手 · 狂暴变奏流星雨'
        : (boss.phase === 2 ? '招牌摊手 · 三重变奏流星雨' : '招牌摊手 · 变奏流星雨');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    spawnWavePattern: function (boss, state, patternCode, speed) {
      var C = getConst();
      var cols = 6;
      var colW = (C.CANVAS_W - 140) / cols;

      // Pick a moving safe gap reachable on mobile
      var candidates = [];
      for (var i = 0; i < cols; i++) {
        if (i === boss._barrageSafeCol) continue;
        if (boss._barrageSafeCol >= 0 && Math.abs(i - boss._barrageSafeCol) > 3) continue;
        candidates.push(i);
      }
      var safeCol = candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : Math.floor(Math.random() * cols);
      boss._barrageSafeCol = safeCol;

      if (patternCode === 0) {
        // Pattern A: Diagonal Rain with 2 PINK parryable stars forming a parry chain
        var slantDir = (boss.waveCount % 2 === 1) ? 1 : -1;
        var diagVy = (boss.phase >= 3 ? 650 : (boss.phase === 2 ? 600 : 560)) * speed;
        var pinkA = (safeCol + 1 < cols) ? (safeCol + 1) : (safeCol - 1);
        var pinkB = (safeCol - 1 >= 0 && safeCol - 1 !== pinkA) ? (safeCol - 1) : ((pinkA + 2) % cols);
        if (pinkB === safeCol) pinkB = (safeCol + 2) % cols;

        for (var cA = 0; cA < cols; cA++) {
          if (cA === safeCol) continue;
          var isPinkA = (cA === pinkA || cA === pinkB);
          var pxA = clamp(70 + colW * (cA + 0.5) - slantDir * 55, 95, C.CANVAS_W - 95);
          state.projectiles.push({
            x: pxA,
            y: 112,
            vx: slantDir * 150,
            vy: isPinkA ? diagVy * 0.90 : diagVy,
            r: isPinkA ? 29 : 31,
            rot: Math.random() * Math.PI * 2,
            life: 5.5,
            maxLife: 5.5,
            parryable: isPinkA,
            parried: false,
            kind: isPinkA ? 'star' : 'ball',
            warnTime: 0.44,
            cause: 'barrage'
          });
        }
      } else if (patternCode === 1) {
        // Pattern B: Pendulum Wave Curtain (sine-oscillating orbs + moving safe gap + PINK star)
        var pendVy = (boss.phase >= 3 ? 540 : (boss.phase === 2 ? 495 : 460)) * speed;
        var pinkP = (safeCol - 1 >= 0) ? (safeCol - 1) : (safeCol + 1);

        for (var cB = 0; cB < cols; cB++) {
          if (cB === safeCol) continue;
          var isPinkB = (cB === pinkP);
          var bx = 70 + colW * (cB + 0.5);
          state.projectiles.push({
            x: bx,
            baseX: bx,
            y: 112,
            vx: 0,
            vy: isPinkB ? pendVy * 0.92 : pendVy,
            r: isPinkB ? 29 : 30,
            rot: Math.random() * Math.PI * 2,
            life: 6.0,
            maxLife: 6.0,
            parryable: isPinkB,
            parried: false,
            kind: isPinkB ? 'star' : 'ring_orb',
            warnTime: 0.42,
            waveAmp: 62,
            waveFreq: 4.5,
            wavePhase: cB * 0.55,
            age: 0,
            cause: 'barrage'
          });
        }
      } else {
        // Pattern C: Pincer V-Drop (outer columns drop first -> inner columns follow + 2 PINK stars)
        var vVy = (boss.phase >= 3 ? 670 : (boss.phase === 2 ? 610 : 550)) * speed;
        var pinkC1 = 1;
        var pinkC2 = 4;
        if (safeCol === 1) pinkC1 = 2;
        if (safeCol === 4) pinkC2 = 3;

        for (var cC = 0; cC < cols; cC++) {
          if (cC === safeCol) continue;
          var distFromEdge = Math.min(cC, cols - 1 - cC); // 0 outer, 1 mid, 2 inner
          var isPinkC = (cC === pinkC1 || cC === pinkC2);
          var pxC = 70 + colW * (cC + 0.5);
          state.projectiles.push({
            x: pxC,
            y: 112,
            vx: 0,
            vy: isPinkC ? vVy * 0.90 : vVy,
            r: isPinkC ? 29 : 32,
            rot: Math.random() * Math.PI * 2,
            life: 5.5,
            maxLife: 5.5,
            parryable: isPinkC,
            parried: false,
            kind: isPinkC ? 'star' : 'ball',
            warnTime: 0.36 + distFromEdge * 0.20,
            cause: 'barrage'
          });
        }
      }
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;

      if (boss.state === 'RISE') {
        // Hover at y = 395 so top edge (145px) stays cleanly BELOW top HUD & #skillToast
        boss.x = lerp(boss.x, C.CANVAS_W * 0.5, dt * 6.0);
        boss.y = lerp(boss.y, 395, dt * 6.0);
        boss.scaleX = lerp(boss.scaleX, 1.03, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 0.97, dt * 8);

        if (boss.stateTimer >= 0.52 / speed) {
          boss.x = C.CANVAS_W * 0.5;
          boss.y = 395;
          boss.state = 'DROP';
          boss.stateTimer = 0;
          boss.waveCount = 0;
        }
      } else if (boss.state === 'DROP') {
        boss.y = 395 + Math.sin(boss.stateTimer * 6.5) * 6;
        boss.scaleX = 1 + Math.sin(boss.stateTimer * 6.5) * 0.03;
        boss.scaleY = 1 - Math.sin(boss.stateTimer * 6.5) * 0.03;

        var totalWaves = boss.phase >= 3 ? 4 : (boss.phase === 2 ? 3 : 2);
        var interval = (boss.phase >= 3 ? 0.82 : (boss.phase === 2 ? 0.94 : 1.08)) / speed;

        if (boss.waveCount < totalWaves && boss.stateTimer >= boss.waveCount * interval) {
          var patternCode = boss._showerPatternIdx % 3;
          boss._showerPatternIdx += 1;
          boss.waveCount += 1;

          GRAVITY_METEOR_SHOWER.spawnWavePattern(boss, state, patternCode, speed);
          playSfx(cb, 'feintWhoosh', 'smokeDash');
          callSmoke(cb, boss.x - 86, boss.y - 125, 2);
          callSmoke(cb, boss.x + 86, boss.y - 125, 2);
        }

        if (boss.stateTimer >= totalWaves * interval + 0.65 / speed) {
          boss.state = 'LAND';
          boss.stateTimer = 0;
          boss.anim = 'air_drop';
          boss.animTime = 0;
        }
      } else if (boss.state === 'LAND') {
        boss.scaleX = lerp(boss.scaleX, 0.94, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 1.06, dt * 8);
        boss.y += 940 * speed * dt;

        if (boss.y >= C.GROUND_Y) {
          boss.y = C.GROUND_Y;
          boss.scaleX = 1.16;
          boss.scaleY = 0.86;
          playSfx(cb, 'slam');
          callShake(cb, 8, 0.20);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.cream, 14, 240, 0.5);
          callSmoke(cb, boss.x, C.GROUND_Y - 12, 5);
          addFloorDecal(state, 'crack', boss.x, C.GROUND_Y, 118, 3.6, 0);
          spawnCounterOrbs(state, boss.x, C.GROUND_Y, 1, player);
          finishSkillToIdle(boss);
        }
      }
    }
  };

  // ===========================================================================
  // Skill 5: GRAVITY_WELL_RING (NEW! 黑洞引力漩涡 · 环形星爆)
  // ===========================================================================
  var GRAVITY_WELL_RING = {
    start: function (boss, player, state, cb) {
      boss.skillName = 'GRAVITY_WELL_RING';
      boss.state = 'RISE';
      boss.stateTimer = 0;
      boss.anim = 'charge';
      boss.animTime = 0;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss.telegraph = null;
      boss._vortexRingCount = 0;
      boss._vortexAngleOffset = Math.random() * 0.4;

      callToast(cb, boss.phase >= 2 ? '黑洞引力漩涡 · 双环星爆' : '黑洞引力漩涡 · 环形星爆');
      playSfx(cb, 'vortexCharge', 'glint');
    },

    fireRing: function (boss, state, cb, angleOffset, speedScale) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var count = boss.phase >= 3 ? 12 : (boss.phase === 2 ? 10 : 8);
      var orbSpeed = (boss.phase >= 3 ? 345 : (boss.phase === 2 ? 318 : 290)) * speed * (speedScale || 1);
      var cx = C.CANVAS_W * 0.5;
      var cy = 365;

      for (var k = 0; k < count; k++) {
        var ang = angleOffset + (k * Math.PI * 2) / count;
        var isPink = (k % 3 === 0);
        state.projectiles.push({
          x: cx + Math.cos(ang) * 26,
          y: cy + Math.sin(ang) * 26,
          vx: Math.cos(ang) * orbSpeed,
          vy: Math.sin(ang) * orbSpeed,
          r: isPink ? 23 : 21,
          rot: ang,
          life: 4.2,
          maxLife: 4.2,
          parryable: isPink,
          parried: false,
          kind: 'ring_orb',
          warnTime: 0,
          cause: 'vortex'
        });
      }

      playSfx(cb, 'ringBurst', 'slam');
      callShake(cb, 11, 0.24);
      callParticles(cb, cx, cy, C.PALETTE.gold, 22, 360, 0.1);
      callParticles(cb, cx, cy, C.PALETTE.parryPink, 10, 300, 0.1);
      callSmoke(cb, cx, cy, 6);
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;

      if (boss.state === 'RISE') {
        boss.x = lerp(boss.x, C.CANVAS_W * 0.5, dt * 6.5);
        boss.y = lerp(boss.y, 450, dt * 6.5);
        boss.scaleX = lerp(boss.scaleX, 1.04, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 0.96, dt * 8);

        if (boss.stateTimer >= 0.48 / speed) {
          boss.x = C.CANVAS_W * 0.5;
          boss.y = 450;
          boss.state = 'VORTEX_CHARGE';
          boss.stateTimer = 0;
          var dur = 1.05 / Math.sqrt(speed);
          state.vortex = {
            active: true,
            x: C.CANVAS_W * 0.5,
            y: 365,
            radius: 190,
            pullStrength: 175,
            timer: 0,
            duration: dur,
            intensity: 0
          };
          playSfx(cb, 'vortexCharge', 'glint');
        }
      } else if (boss.state === 'VORTEX_CHARGE') {
        var v = state.vortex;
        var chargeDur = v ? v.duration : (1.05 / Math.sqrt(speed));
        boss.scaleX = 1 + Math.sin(boss.stateTimer * 24) * 0.05;
        boss.scaleY = 1 - Math.sin(boss.stateTimer * 24) * 0.05;

        if (boss.stateTimer >= chargeDur) {
          state.vortex = null;
          boss._vortexRingCount = 1;
          callComicBurst(cb, boss.x, 260, 'BOOM!', C.PALETTE.gold);
          GRAVITY_WELL_RING.fireRing(boss, state, cb, boss._vortexAngleOffset, 1.0);

          if (boss.phase >= 2) {
            boss.state = 'RING_FOLLOWUP';
            boss.stateTimer = 0;
          } else {
            boss.state = 'LAND';
            boss.stateTimer = 0;
            boss.anim = 'air_drop';
            boss.animTime = 0;
          }
        }
      } else if (boss.state === 'RING_FOLLOWUP') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 8);
        if (boss._vortexRingCount < 2 && boss.stateTimer >= 0.56 / speed) {
          boss._vortexRingCount = 2;
          var count = boss.phase >= 3 ? 12 : 10;
          var staggerOffset = boss._vortexAngleOffset + Math.PI / count;
          GRAVITY_WELL_RING.fireRing(boss, state, cb, staggerOffset, 0.94);
        }
        if (boss.stateTimer >= 0.92 / speed) {
          boss.state = 'LAND';
          boss.stateTimer = 0;
          boss.anim = 'air_drop';
          boss.animTime = 0;
        }
      } else if (boss.state === 'LAND') {
        boss.scaleX = lerp(boss.scaleX, 0.95, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 1.05, dt * 8);
        boss.y += 880 * speed * dt;

        if (boss.y >= C.GROUND_Y) {
          boss.y = C.GROUND_Y;
          boss.scaleX = 1.14;
          boss.scaleY = 0.88;
          playSfx(cb, 'slam');
          callShake(cb, 7, 0.16);
          callSmoke(cb, boss.x, C.GROUND_Y - 10, 4);
          enterStun(boss, 1.15 / Math.sqrt(speed), 1, 1);
        }
      } else if (boss.state === 'STUN') {
        updateCommonStun(boss, dt, player, state);
      }
    }
  };

  // ===========================================================================
  // Skill 6: BELLY_BOUNCE_BLITZ (NEW! 弹性连环大跳 · 史莱姆式连压)
  // ===========================================================================
  var BELLY_BOUNCE_BLITZ = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'BELLY_BOUNCE_BLITZ';
      boss.y = C.GROUND_Y;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss._hopsLeft = boss.phase >= 3 ? 4 : (boss.phase === 2 ? 3 : 2);
      BELLY_BOUNCE_BLITZ.prepareNextHop(boss, player);

      var toastText = boss.phase >= 3
        ? '弹性连环大跳 · 四连弹压'
        : (boss.phase === 2 ? '弹性连环大跳 · 三连弹压' : '弹性连环大跳');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    prepareNextHop: function (boss, player) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;

      var delta = px - boss.x;
      var dir = delta >= 0 ? 1 : -1;
      if (Math.abs(delta) < 120) {
        dir = boss.x > C.CANVAS_W * 0.5 ? -1 : 1;
      }
      var hopDist = clamp(Math.abs(delta) + 70, 240, 540);
      var targetX = clamp(boss.x + dir * hopDist, 150, C.CANVAS_W - 150);
      if (Math.abs(targetX - boss.x) < 160) {
        targetX = clamp(boss.x - dir * 320, 150, C.CANVAS_W - 150);
      }

      boss.facing = targetX >= boss.x ? 1 : -1;
      boss._hopFromX = boss.x;
      boss._hopToX = targetX;
      // Peak at y=348 keeps feet 268px above floor (huge run-under space) and head below HUD
      boss._hopPeakY = 348;
      boss._hopDur = (boss.phase >= 3 ? 0.58 : (boss.phase === 2 ? 0.66 : 0.76)) / speed;

      boss.state = 'HOP_PREP';
      boss.stateTimer = 0;
      boss.anim = 'charge';
      boss.animTime = 0;
      boss.telegraph = {
        type: 'hop_arc',
        fromX: boss._hopFromX,
        fromY: C.GROUND_Y,
        toX: boss._hopToX,
        peakY: boss._hopPeakY,
        progress: 0
      };
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;

      if (boss.state === 'HOP_PREP') {
        boss.scaleX = lerp(boss.scaleX, 1.16, dt * 12);
        boss.scaleY = lerp(boss.scaleY, 0.84, dt * 12);
        var prepDur = (boss.phase >= 3 ? 0.30 : 0.35) / speed;

        if (boss.stateTimer >= prepDur) {
          boss.state = 'HOP_AIR';
          boss.stateTimer = 0;
          boss.anim = 'air_drop';
          boss.animTime = 0;
          boss.scaleX = 0.86;
          boss.scaleY = 1.16;
          playSfx(cb, 'boingHop', 'bounce');
          callSmoke(cb, boss.x, C.GROUND_Y - 10, 5);
        }
      } else if (boss.state === 'HOP_AIR') {
        var u = clamp(boss.stateTimer / Math.max(0.1, boss._hopDur), 0, 1);
        boss.x = lerp(boss._hopFromX, boss._hopToX, u);
        boss.y = C.GROUND_Y - 4 * u * (1 - u) * (C.GROUND_Y - boss._hopPeakY);

        // Rubber-hose squash/stretch through parabola apex
        var apexFactor = 4 * u * (1 - u);
        boss.scaleX = lerp(0.88, 1.06, apexFactor);
        boss.scaleY = lerp(1.14, 0.94, apexFactor);
        boss.telegraph = {
          type: 'hop_arc',
          fromX: boss._hopFromX,
          fromY: C.GROUND_Y,
          toX: boss._hopToX,
          peakY: boss._hopPeakY,
          progress: u
        };

        if (u >= 1) {
          boss.y = C.GROUND_Y;
          boss.telegraph = null;
          boss.scaleX = 1.22;
          boss.scaleY = 0.80;
          boss.state = 'SMASH';
          boss.stateTimer = 0;
          boss.anim = 'smash';
          boss.animTime = 0;

          playSfx(cb, 'slam');
          callShake(cb, 11, 0.22);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.cream, 16, 280, 0.6);
          callSmoke(cb, boss.x, C.GROUND_Y - 10, 5);
          callComicBurst(cb, boss.x, C.GROUND_Y - 165, 'BOING!', C.PALETTE.gold);
          addFloorDecal(state, 'crack', boss.x, C.GROUND_Y, 130, 4.0, 0);

          // Short shock-ripple on landing
          var rippleSpd = (360 + boss.phase * 40) * speed;
          state.shockwaves.push({
            x: boss.x - 36,
            y: C.GROUND_Y,
            vx: -rippleSpd,
            w: 32,
            h: 36,
            life: 0.75,
            maxLife: 0.75,
            parryable: false,
            parried: false
          });
          state.shockwaves.push({
            x: boss.x + 36,
            y: C.GROUND_Y,
            vx: rippleSpd,
            w: 32,
            h: 36,
            life: 0.75,
            maxLife: 0.75,
            parryable: false,
            parried: false
          });

          // Pop out 1-2 bouncy PINK parry stars along the floor!
          var starCount = boss.phase >= 2 ? 2 : 1;
          for (var si = 0; si < starCount; si++) {
            var sDir = starCount === 1
              ? ((player && player.x >= boss.x) ? 1 : -1)
              : (si === 0 ? -1 : 1);
            spawnParryObject(state, {
              x: boss.x + sDir * 44,
              y: C.GROUND_Y - 90,
              vx: sDir * (165 + Math.random() * 55),
              vy: -430 - Math.random() * 60,
              r: 22,
              life: 4.2,
              harmless: true,
              kind: 'pink_star',
              gravity: 820
            });
          }
        }
      } else if (boss.state === 'SMASH') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 11);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 11);
        if (boss.stateTimer >= 0.24 / speed) {
          boss._hopsLeft -= 1;
          if (boss._hopsLeft > 0) {
            BELLY_BOUNCE_BLITZ.prepareNextHop(boss, player);
          } else {
            enterStun(boss, 0, 1, 0);
          }
        }
      } else if (boss.state === 'STUN') {
        updateCommonStun(boss, dt, player, state);
      }
    }
  };

  // ===========================================================================
  // Skill 7: GRAVITY_PRESSURE_COMBO (NEW! Phase 3 Climax — 引力过载终极连招)
  // ===========================================================================
  var GRAVITY_PRESSURE_COMBO = {
    start: function (boss, player, state, cb) {
      boss.skillName = 'GRAVITY_PRESSURE_COMBO';
      boss.state = 'RISE';
      boss.stateTimer = 0;
      boss.anim = 'charge';
      boss.animTime = 0;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss.telegraph = null;
      boss._comboGeysersSent = 0;
      boss._comboVolleysSent = 0;
      boss._comboSweepDir = Math.random() < 0.5 ? 1 : -1;

      callToast(cb, '引力过载 · 终极压境连招！');
      playSfx(cb, 'vortexCharge', 'glint');
    },

    fireFanVolley: function (boss, state, cb, speed, volleyIdx) {
      var C = getConst();
      var ox = boss.x;
      var oy = boss.y - boss.size * 0.48;
      var angles = [0.68, 1.12, 1.57, 2.02, 2.46]; // 5-way downward radial fan
      var pinkA = volleyIdx % 2 === 0 ? 1 : 0;
      var pinkB = volleyIdx % 2 === 0 ? 3 : 4;
      var spd = 370 * speed;

      for (var i = 0; i < angles.length; i++) {
        var ang = angles[i];
        var isPink = (i === pinkA || i === pinkB);
        state.projectiles.push({
          x: ox + Math.cos(ang) * 32,
          y: oy + Math.sin(ang) * 32,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: isPink ? 23 : 20,
          rot: ang,
          life: 4.0,
          maxLife: 4.0,
          parryable: isPink,
          parried: false,
          kind: isPink ? 'star' : 'prism_shard',
          warnTime: 0,
          cause: 'finale'
        });
      }
      playSfx(cb, 'ringBurst', 'glint');
      callParticles(cb, ox, oy, C.PALETTE.gold, 14, 280, 0.2);
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;

      if (boss.state === 'RISE') {
        boss.x = lerp(boss.x, C.CANVAS_W * 0.5, dt * 6.5);
        boss.y = lerp(boss.y, 395, dt * 6.5);
        boss.scaleX = lerp(boss.scaleX, 1.05, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 0.95, dt * 8);

        if (boss.stateTimer >= 0.48 / speed) {
          boss.x = C.CANVAS_W * 0.5;
          boss.y = 395;
          boss.state = 'COMBO_HOVER';
          boss.stateTimer = 0;
          boss.anim = 'idle';
        }
      } else if (boss.state === 'COMBO_HOVER') {
        boss.y = 395 + Math.sin(boss.stateTimer * 8) * 6;
        boss.facing = px >= boss.x ? 1 : -1;

        // 3 alternating floor geysers sweeping across the arena
        var geyserInterval = 0.58 / speed;
        if (boss._comboGeysersSent < 3 && boss.stateTimer >= 0.15 + boss._comboGeysersSent * geyserInterval) {
          var gXs = boss._comboSweepDir > 0 ? [270, 640, 1010] : [1010, 640, 270];
          var gx = gXs[boss._comboGeysersSent];
          addGeyser(state, gx, {
            w: 66,
            maxH: 275,
            warnDur: 0.60 / Math.sqrt(speed),
            activeDur: 0.52,
            fadeDur: 0.25,
            color: '#dc2626',
            cause: 'finale'
          });
          boss._comboGeysersSent += 1;
        }

        // 2 twin arcing radial fan volleys with 2 PINK parryable stars each
        var volleyTimes = [0.38 / speed, 1.32 / speed];
        if (boss._comboVolleysSent < 2 && boss.stateTimer >= volleyTimes[boss._comboVolleysSent]) {
          GRAVITY_PRESSURE_COMBO.fireFanVolley(boss, state, cb, speed, boss._comboVolleysSent);
          boss._comboVolleysSent += 1;
        }

        if (boss.stateTimer >= 2.25 / speed) {
          boss.state = 'TELEGRAPH_SLAM';
          boss.stateTimer = 0;
          boss.anim = 'charge';
          boss.targetX = clamp(px, 160, C.CANVAS_W - 160);
          boss.telegraph = { type: 'slam', x: boss.targetX, pulse: 0.7 };
          playSfx(cb, 'feintWhoosh', 'glint');
        }
      } else if (boss.state === 'TELEGRAPH_SLAM') {
        boss.targetX = clamp(lerp(boss.targetX, px, dt * 6.5), 160, C.CANVAS_W - 160);
        boss.x = lerp(boss.x, boss.targetX, dt * 8.5);
        boss.y = lerp(boss.y, 290, dt * 5.0);
        boss.telegraph = {
          type: 'slam',
          x: boss.x,
          pulse: 0.65 + 0.35 * Math.abs(Math.sin(boss.stateTimer * 24))
        };

        if (boss.stateTimer >= 0.46 / speed) {
          boss.state = 'FALLING';
          boss.stateTimer = 0;
          boss.anim = 'air_drop';
          boss.vy = 1920 * speed;
        }
      } else if (boss.state === 'FALLING') {
        boss.y += boss.vy * dt;
        boss.scaleX = 0.88;
        boss.scaleY = 1.14;
        boss.telegraph = { type: 'slam', x: boss.x, pulse: 1.0 };

        if (boss.y >= C.GROUND_Y) {
          boss.y = C.GROUND_Y;
          boss.vy = 0;
          boss.telegraph = null;
          boss.scaleX = 1.22;
          boss.scaleY = 0.80;
          boss.state = 'SMASH';
          boss.stateTimer = 0;
          boss.anim = 'smash';
          boss.animTime = 0;

          playSfx(cb, 'slam');
          callShake(cb, 19, 0.34);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.gold, 26, 360, 0.65);
          callSmoke(cb, boss.x, C.GROUND_Y - 12, 7);
          callComicBurst(cb, boss.x, C.GROUND_Y - 165, 'KABOOM!', C.PALETTE.crimson);
          addFloorDecal(state, 'crack', boss.x, C.GROUND_Y, 166, 5.0, 0);

          var spd = 550 * speed;
          var leftPink = px <= boss.x;
          state.shockwaves.push({
            x: boss.x - 44, y: C.GROUND_Y, vx: -spd, w: 40, h: 48,
            life: 2.5, maxLife: 2.5, parryable: leftPink, parried: false
          });
          state.shockwaves.push({
            x: boss.x + 44, y: C.GROUND_Y, vx: spd, w: 40, h: 48,
            life: 2.5, maxLife: 2.5, parryable: !leftPink, parried: false
          });
        }
      } else if (boss.state === 'SMASH') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 10);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 10);
        if (boss.stateTimer >= 0.34 / speed) {
          // Generous 1.6s reward STUN showering 2 golden orbs + 2 pink parry stars!
          enterStun(boss, 1.60, 2, 2);
        }
      } else if (boss.state === 'STUN') {
        updateCommonStun(boss, dt, player, state);
      }
    }
  };

  var SKILLS = {
    METEOR_SLAM: METEOR_SLAM,
    PINBALL_RICOCHET: PINBALL_RICOCHET,
    PRISM_GLASSES_BEAM: PRISM_GLASSES_BEAM,
    GRAVITY_METEOR_SHOWER: GRAVITY_METEOR_SHOWER,
    GRAVITY_WELL_RING: GRAVITY_WELL_RING,
    BELLY_BOUNCE_BLITZ: BELLY_BOUNCE_BLITZ,
    GRAVITY_PRESSURE_COMBO: GRAVITY_PRESSURE_COMBO
  };

  function pickNextSkill(boss, player, state, cb) {
    var choice = '';

    if (boss._nextForcedSkill && SKILLS[boss._nextForcedSkill]) {
      choice = boss._nextForcedSkill;
      boss._nextForcedSkill = '';
    } else if (!boss._firstSkillDone) {
      boss._firstSkillDone = true;
      choice = 'METEOR_SLAM';
    } else {
      if (!Array.isArray(boss._skillBag) || boss._skillBag.length === 0) {
        boss._skillBag = createShuffledBag(boss.phase, boss.lastSkill);
      }
      choice = boss._skillBag.shift();
      if (choice === 'GRAVITY_PRESSURE_COMBO' && boss.phase < 3) {
        choice = 'GRAVITY_WELL_RING';
      }
      if (choice === boss.lastSkill && boss._skillBag.length > 0) {
        var nextChoice = boss._skillBag.shift();
        boss._skillBag.push(choice);
        choice = nextChoice;
      }
    }

    boss.lastSkill = choice;
    boss.skillName = choice;
    SKILLS[choice].start(boss, player, state, cb);
  }

  function resolveUpdateArgs(args) {
    var state = null;
    var boss = null;
    var player = null;
    var dt = 0;
    var cb = null;

    if (args.length >= 4 && typeof args[3] === 'number') {
      boss = args[0];
      player = args[1];
      state = args[2];
      dt = args[3];
    } else if (typeof args[0] === 'number' && args[1] && typeof args[1] === 'object') {
      dt = args[0];
      state = args[1];
    } else if (args[0] && typeof args[0] === 'object' && typeof args[1] === 'number') {
      if (args[2] && typeof args[2] === 'object' && args[2].boss) {
        boss = args[0];
        dt = args[1];
        state = args[2];
      } else {
        state = args[0];
        dt = args[1];
        cb = args[2] || null;
      }
    }

    if (state) {
      if (!boss) boss = state.boss;
      if (!player) player = state.player;
      if (!cb) cb = state.callbacks || null;
    }

    return { state: state, boss: boss, player: player, dt: dt, cb: cb };
  }

  function updateHazards(state, dt, cb) {
    if (!state) return;
    ensureStateCollections(state);
    var C = getConst();
    var i;

    // 1. Shockwaves
    for (i = state.shockwaves.length - 1; i >= 0; i--) {
      var sw = state.shockwaves[i];
      if (!sw || sw.parried) {
        state.shockwaves.splice(i, 1);
        continue;
      }
      sw.x += (sw.vx || 0) * dt;
      sw.life -= dt;
      if (sw.life <= 0 || sw.x < -100 || sw.x > C.CANVAS_W + 100) {
        state.shockwaves.splice(i, 1);
      }
    }

    // 2. Unified Projectiles (ball, star, ring_orb, debris, floor_spark, prism_shard)
    for (i = state.projectiles.length - 1; i >= 0; i--) {
      var pr = state.projectiles[i];
      if (!pr || pr.parried) {
        state.projectiles.splice(i, 1);
        continue;
      }
      if ((pr.warnTime || 0) > 0) {
        pr.warnTime = Math.max(0, pr.warnTime - dt);
        pr.rot = (pr.rot || 0) + dt * 4.0;
        continue;
      }

      pr.age = (pr.age || 0) + dt;
      pr.life -= dt;

      if ((pr.gravity || 0) !== 0) {
        pr.vy = (pr.vy || 0) + pr.gravity * dt;
      }

      if ((pr.waveAmp || 0) > 0) {
        pr.baseX = (typeof pr.baseX === 'number' ? pr.baseX : pr.x) + (pr.vx || 0) * dt;
        pr.x = pr.baseX + Math.sin(pr.age * (pr.waveFreq || 4.5) + (pr.wavePhase || 0)) * pr.waveAmp;
        pr.y += (pr.vy || 0) * dt;
      } else {
        pr.x += (pr.vx || 0) * dt;
        pr.y += (pr.vy || 0) * dt;
      }

      if (pr.kind === 'prism_shard') {
        pr.rot = Math.atan2(pr.vy || 0, pr.vx || 1);
      } else {
        pr.rot = (pr.rot || 0) + dt * 7.5;
      }

      if (pr.kind === 'floor_spark') {
        pr.y = C.GROUND_Y - 18;
      } else if (pr.y >= C.GROUND_Y - 12 && (pr.vy || 0) > 0) {
        if ((pr.bouncesLeft || 0) > 0) {
          pr.bouncesLeft -= 1;
          pr.y = C.GROUND_Y - (pr.r || 18) - 2;
          pr.vy = -Math.max(290, Math.abs(pr.vy) * 0.65);
          callParticles(
            cb,
            pr.x,
            C.GROUND_Y - 4,
            pr.parryable ? C.PALETTE.parryPink : C.PALETTE.gold,
            6,
            175,
            0.45
          );
        } else {
          callParticles(
            cb,
            pr.x,
            C.GROUND_Y - 4,
            pr.parryable ? C.PALETTE.parryPink : C.PALETTE.amber,
            7,
            180,
            0.45
          );
          state.projectiles.splice(i, 1);
          continue;
        }
      }

      if (pr.life <= 0 || pr.x < -115 || pr.x > C.CANVAS_W + 115 || pr.y < -150 || pr.y > C.CANVAS_H + 95) {
        state.projectiles.splice(i, 1);
      }
    }

    // 3. Glasses Lasers + Floor Scorch Decals
    for (i = state.lasers.length - 1; i >= 0; i--) {
      var ls = state.lasers[i];
      if (!ls) {
        state.lasers.splice(i, 1);
        continue;
      }
      ls.timer += dt;
      if (ls.timer >= ls.warnDur) {
        if (!ls.fired) {
          ls.fired = true;
          playSfx(cb, 'laser');
          callShake(cb, 6, Math.min(0.8, ls.fireDur || 0.8));
        }
        var fireProg = clamp((ls.timer - ls.warnDur) / Math.max(0.01, ls.fireDur || 0.01), 0, 1);
        ls.curAngle = ls.angle + (ls.endAngle - ls.angle) * fireProg;

        // Stamp glowing scorch floor decals where downward beam intersects GROUND_Y
        var sinA = Math.sin(ls.curAngle);
        if (sinA > 0.08 && ls.timer <= ls.warnDur + ls.fireDur) {
          var tHit = (C.GROUND_Y - ls.oy) / sinA;
          var gx = ls.ox + Math.cos(ls.curAngle) * tHit;
          if (tHit > 40 && gx >= 55 && gx <= C.CANVAS_W - 55) {
            ls._scorchTimer = (ls._scorchTimer || 0) + dt;
            if (ls._scorchTimer >= 0.13) {
              ls._scorchTimer = 0;
              addFloorDecal(state, 'scorch', gx, C.GROUND_Y, 72, 2.8, 0);
              callParticles(cb, gx, C.GROUND_Y - 4, C.PALETTE.gold, 4, 210, 0.75);
              playSfx(cb, 'laserScorch');
            }
          }
        }
      } else {
        ls.curAngle = ls.angle;
      }
      if (ls.timer > ls.warnDur + ls.fireDur) {
        state.lasers.splice(i, 1);
      }
    }

    // 4. Floor Geysers (warnDur -> activeDur -> fadeDur)
    for (i = state.geysers.length - 1; i >= 0; i--) {
      var g = state.geysers[i];
      if (!g) {
        state.geysers.splice(i, 1);
        continue;
      }
      g.timer += dt;
      var activeEnd = g.warnDur + g.activeDur;
      var totalEnd = activeEnd + g.fadeDur;

      if (g.timer < g.warnDur) {
        g.curH = 0;
      } else if (g.timer < activeEnd) {
        if (!g.erupted) {
          g.erupted = true;
          playSfx(cb, 'geyser', 'slam');
          callShake(cb, 6, 0.16);
          callParticles(cb, g.x, C.GROUND_Y - 10, C.PALETTE.gold, 12, 300, 0.85);
          callSmoke(cb, g.x, C.GROUND_Y - 12, 4);
        }
        var actT = g.timer - g.warnDur;
        var punch = clamp(actT / 0.085, 0, 1);
        var wobble = Math.sin(g.timer * 38) * 10;
        g.curH = g.maxH * (punch < 1 ? (punch * 1.05) : 1.0) + wobble * punch;
      } else if (g.timer < totalEnd) {
        var fadeProg = clamp((g.timer - activeEnd) / Math.max(0.01, g.fadeDur), 0, 1);
        g.curH = g.maxH * (1 - fadeProg);
      } else {
        state.geysers.splice(i, 1);
      }
    }

    // 5. Gravity Vortex state
    if (state.vortex && state.vortex.active) {
      state.vortex.timer += dt;
      state.vortex.intensity = clamp(
        state.vortex.timer / Math.max(0.01, state.vortex.duration || 1.0),
        0,
        1
      );
    }

    // 6. Stage Floor & Wall Decals
    for (i = state.floorDecals.length - 1; i >= 0; i--) {
      var dc = state.floorDecals[i];
      if (!dc) {
        state.floorDecals.splice(i, 1);
        continue;
      }
      dc.life -= dt;
      if (dc.life <= 0) {
        state.floorDecals.splice(i, 1);
      }
    }

    // 7. Interactive Pink Parry Objects (floating & bouncing pink stars/orbs)
    for (i = state.parryObjects.length - 1; i >= 0; i--) {
      var po = state.parryObjects[i];
      if (!po || po.parried) {
        state.parryObjects.splice(i, 1);
        continue;
      }
      po.life -= dt;
      po.rot = (po.rot || 0) + dt * 5.0;
      var grav = po.gravity || 0;
      if (grav > 0) {
        po.vy = (po.vy || 0) + grav * dt;
        po.x += (po.vx || 0) * dt;
        po.y += po.vy * dt;
        var floorY = C.GROUND_Y - (po.r || 22) - 8;
        if (po.y > floorY) {
          po.y = floorY;
          po.vy = -Math.max(280, Math.abs(po.vy) * 0.78);
        }
        if (po.x < 75 || po.x > C.CANVAS_W - 75) {
          po.vx = -(po.vx || 0) * 0.85;
          po.x = clamp(po.x, 75, C.CANVAS_W - 75);
        }
      } else {
        po.x += (po.vx || 0) * dt;
        var age = (po.maxLife || 5) - po.life;
        po.y += (po.vy || 0) * dt + Math.sin(age * 4.2) * 20 * dt;
        if (po.x < 95 || po.x > C.CANVAS_W - 95) {
          po.vx = -(po.vx || 0);
          po.x = clamp(po.x, 95, C.CANVAS_W - 95);
        }
      }
      if (po.life <= 0) {
        state.parryObjects.splice(i, 1);
      }
    }

    // 8. Golden Counter Orbs
    for (i = state.orbs.length - 1; i >= 0; i--) {
      var o = state.orbs[i];
      if (!o) {
        state.orbs.splice(i, 1);
        continue;
      }
      o.life -= dt;
      o.vy = (o.vy || 0) + 900 * dt;
      o.x += (o.vx || 0) * dt;
      o.y += o.vy * dt;
      var orbFloor = C.GROUND_Y - (o.r || 15) - 4;
      if (o.y > orbFloor) {
        o.y = orbFloor;
        o.vy *= -0.52;
        o.vx *= 0.82;
      }
      o.x = clamp(o.x, 60, C.CANVAS_W - 60);
      if (o.life <= 0) {
        state.orbs.splice(i, 1);
      }
    }
  }

  function updateBoss(stateArg, dtArg) {
    var resolved = resolveUpdateArgs(arguments);
    var state = resolved.state;
    var boss = resolved.boss;
    var player = resolved.player;
    var cb = resolved.cb;
    var dt = clamp(resolved.dt || 0, 0, 0.05);

    if (!boss || dt <= 0) return;
    ensureStateCollections(state);

    var C = getConst();

    boss.animTime += dt;
    boss.stateTimer += dt;

    // Fade roll afterimage trails smoothly outside rolling states
    if (boss.state !== 'ROLLING' && boss.state !== 'RICOCHET_AIR' &&
        Array.isArray(boss.trails) && boss.trails.length > 0) {
      for (var t = boss.trails.length - 1; t >= 0; t--) {
        boss.trails[t].alpha -= dt * 3.4;
        if (boss.trails[t].alpha <= 0) {
          boss.trails.splice(t, 1);
        }
      }
    }

    // Ensure vortex never lingers outside GRAVITY_WELL_RING charge
    if (state && state.vortex && (boss.skillName !== 'GRAVITY_WELL_RING' || boss.state !== 'VORTEX_CHARGE')) {
      state.vortex = null;
    }

    if (boss.state === 'IDLE') {
      boss.telegraph = null;
      boss.y = lerp(boss.y, C.GROUND_Y, dt * 8);
      boss.x = clamp(boss.x, 140, C.CANVAS_W - 140);
      boss.angle = lerp(boss.angle, 0, dt * 10);
      boss.vx = 0;
      boss.vy = 0;

      if (player && typeof player.x === 'number') {
        boss.facing = player.x >= boss.x ? 1 : -1;
      }

      var breathe = Math.sin(boss.stateTimer * (4.5 + boss.phase * 0.8)) * 0.028;
      boss.scaleX = lerp(boss.scaleX, 1 + breathe, dt * 10);
      boss.scaleY = lerp(boss.scaleY, 1 - breathe, dt * 10);

      if (boss.stateTimer >= boss.cooldown) {
        pickNextSkill(boss, player, state, cb);
      }
    } else {
      var activeSkill = SKILLS[boss.skillName];
      if (activeSkill) {
        activeSkill.update(boss, dt, player, state, cb);
      } else {
        finishSkillToIdle(boss);
      }
    }

    // Advance ALL active boss hazards, geysers, vortex, and stage decals
    updateHazards(state, dt, cb);
  }

  function resolvePhaseArgs(args) {
    var boss = null;
    var state = null;
    var newPhase = 2;

    if (args[0] && typeof args[0] === 'object' && args[0].boss) {
      state = args[0];
      boss = state.boss;
      newPhase = typeof args[1] === 'number' ? args[1] : boss.phase;
    } else if (args[0] && typeof args[0] === 'object') {
      boss = args[0];
      if (typeof args[1] === 'number') {
        newPhase = args[1];
        state = args[2] || null;
      } else if (args[1] && typeof args[1] === 'object') {
        state = args[1];
        newPhase = typeof args[2] === 'number' ? args[2] : boss.phase;
      } else {
        newPhase = boss.phase;
      }
    }

    return { boss: boss, newPhase: newPhase, state: state };
  }

  function onPhaseChange(stateArg, newPhaseArg) {
    var resolved = resolvePhaseArgs(arguments);
    var boss = resolved.boss;
    var newPhase = resolved.newPhase;
    var state = resolved.state;
    if (!boss) return;

    var C = getConst();
    var cb = (state && state.callbacks) || null;
    ensureStateCollections(state);

    boss.phase = newPhase;
    boss.telegraph = null;
    boss.trails = [];
    boss.vx = 0;
    boss.vy = 0;
    boss.angle = 0;
    boss.scaleX = 1.12;
    boss.scaleY = 0.90;
    boss._laserObj = null;
    boss._laserFollowup = false;

    // Safe recovery so cut-in never leaves boss off-screen or cheap-shotting
    boss.x = clamp(boss.x, 180, C.CANVAS_W - 180);
    if (boss.y < 160) {
      boss.y = C.GROUND_Y;
    }
    if (state) {
      state.lasers.length = 0;
      state.vortex = null;
    }

    boss.state = 'IDLE';
    boss.stateTimer = 0;
    boss.anim = 'charge';
    boss.animTime = 0;
    boss.skillName = '';
    boss.cooldown = 0.48 / (boss.speedMul || 1.0);

    // Signature upgraded opener for each phase!
    boss._nextForcedSkill = newPhase >= 3 ? 'GRAVITY_PRESSURE_COMBO' : 'PINBALL_RICOCHET';
    boss._skillBag = createShuffledBag(newPhase, boss._nextForcedSkill);

    callShake(cb, 11, 0.35);
    callSmoke(cb, boss.x, Math.min(boss.y, C.GROUND_Y) - 60, 8);
    callParticles(
      cb,
      boss.x,
      Math.min(boss.y, C.GROUND_Y) - 100,
      newPhase >= 3 ? C.PALETTE.crimson : C.PALETTE.gold,
      24,
      340,
      0.55
    );
    callComicBurst(
      cb,
      boss.x,
      Math.min(boss.y, C.GROUND_Y) - 185,
      newPhase >= 3 ? 'PHASE III!' : 'PHASE II!',
      newPhase >= 3 ? C.PALETTE.crimson : C.PALETTE.gold
    );
  }

  SGB.BossSystem = {
    createBoss: createBoss,
    updateBoss: updateBoss,
    onPhaseChange: onPhaseChange,
    getBossHurtbox: getBossHurtbox,
    isBossBodyDangerous: isBossBodyDangerous
  };
})(window);
