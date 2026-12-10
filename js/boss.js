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

  function playSfx(cb, name) {
    var audio = (cb && cb.audio) || SGB.Audio;
    if (audio && typeof audio[name] === 'function') {
      audio[name]();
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
    if (boss.phase >= 3) return 0.55 / speed;
    if (boss.phase === 2) return 0.72 / speed;
    return 0.95 / speed;
  }

  function getStunDuration(boss) {
    var speed = boss.speedMul || 1.0;
    var base = boss.phase >= 3 ? 1.12 : (boss.phase === 2 ? 1.24 : 1.35);
    return base / Math.sqrt(speed);
  }

  function spawnCounterOrbs(state, originX, originY, count, player) {
    if (!state || !Array.isArray(state.orbs)) return;
    var C = getConst();
    var total = count || 1;
    var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;

    for (var i = 0; i < total; i++) {
      var biasDir = originX < 240 ? 1 : (originX > C.CANVAS_W - 240 ? -1 : (px >= originX ? 1 : -1));
      var spread = total > 1 ? (i === 0 ? -1 : 1) * 85 : 0;
      var ox = clamp(originX + biasDir * (75 + i * 35) + spread + (Math.random() - 0.5) * 60, 120, C.CANVAS_W - 120);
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
    if (!state || !Array.isArray(state.parryObjects)) return;
    var C = getConst();
    var life = opts.life || 5.0;
    state.parryObjects.push({
      x: clamp(opts.x, 110, C.CANVAS_W - 110),
      y: clamp(opts.y, 160, C.GROUND_Y - 68),
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      r: opts.r || 22,
      rot: opts.rot || (Math.random() * Math.PI * 2),
      life: life,
      maxLife: life,
      parryable: true,
      parried: false,
      harmless: opts.harmless !== false,
      kind: opts.kind || 'pink_star',
      gravity: typeof opts.gravity === 'number' ? opts.gravity : 0
    });
  }

  function spawnStunPinkStar(state, boss, player) {
    var C = getConst();
    var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
    var dir = boss.x < 260 ? 1 : (boss.x > C.CANVAS_W - 260 ? -1 : (px >= boss.x ? 1 : -1));
    spawnParryObject(state, {
      x: clamp(boss.x + dir * 155, 160, C.CANVAS_W - 160),
      y: C.GROUND_Y - 122,
      vx: dir * 34,
      vy: 0,
      r: 22,
      life: 4.8,
      harmless: true,
      kind: 'pink_star',
      gravity: 0
    });
  }

  function createShuffledBag(excludeFirst) {
    var bag = ['SKY_SLAM', 'ROLL_BALL', 'GLASSES_LASER', 'SPREAD_BARRAGE'];
    for (var i = bag.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = bag[i];
      bag[i] = bag[j];
      bag[j] = tmp;
    }
    if (excludeFirst && bag[0] === excludeFirst) {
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

      // Internal AI bookkeeping
      _skillBag: ['ROLL_BALL', 'GLASSES_LASER', 'SPREAD_BARRAGE'],
      _firstSkillDone: false,
      _nextForcedSkill: '',
      _slamIndex: 0,
      _rollStarTimer: 0,
      _rollStarsSpawned: 0,
      _rollSmokeTimer: 0,
      _laserMode: 'low_jump',
      _lastLaserMode: '',
      _laserFollowup: false,
      _laserWarnDur: 0.6,
      _laserFireDur: 1.0,
      _laserSparkSpawned: false,
      _laserObj: null,
      _barrageSafeCol: -1
    };
  }

  function getBossHurtbox(boss) {
    if (!boss) return { cx: 960, cy: 500, r: 85 };
    var size = boss.size || 250;

    if (boss.state === 'SMASH' || boss.anim === 'smash') {
      return {
        cx: boss.x,
        cy: boss.y - size * 0.38,
        r: size * 0.37
      };
    }

    if (boss.state === 'ROLLING' || boss.state === 'CHARGE' || boss.anim === 'roll') {
      return {
        cx: boss.x,
        cy: boss.y - size * 0.45,
        r: size * 0.33
      };
    }

    if (boss.state === 'STUN' || boss.anim === 'stun') {
      return {
        cx: boss.x,
        cy: boss.y - size * 0.44,
        r: size * 0.35
      };
    }

    if (boss.skillName === 'GLASSES_LASER' && boss._laserMode === 'high_duck' &&
        (boss.state === 'AIM' || boss.state === 'MOVE_SIDE')) {
      return {
        cx: boss.x,
        cy: boss.y - size * 0.42,
        r: size * 0.34
      };
    }

    return {
      cx: boss.x,
      cy: boss.y - size * 0.46,
      r: size * 0.35
    };
  }

  function isBossBodyDangerous(boss) {
    if (!boss || boss.hp <= 0) return false;
    var st = boss.state;
    return st === 'FALLING' || st === 'SMASH' || st === 'ROLLING' || st === 'LAND';
  }

  // ---------------------------------------------------------------------------
  // Skill 1: SKY_SLAM
  // ---------------------------------------------------------------------------
  var SKY_SLAM = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'SKY_SLAM';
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
      boss.targetX = clamp(px, 130, C.CANVAS_W - 130);
      boss.facing = px >= boss.x ? 1 : -1;
      boss.slamsLeft = boss.phase >= 3 ? 3 : (boss.phase === 2 ? 2 : 1);
      boss.telegraph = { type: 'slam', x: boss.targetX, pulse: 0.6 };

      var toastText = boss.phase >= 3
        ? '三连狂暴压顶'
        : (boss.phase === 2 ? '二连泰山压顶' : '泰山压顶');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;

      if (boss.state === 'TELEGRAPH') {
        boss.targetX = clamp(lerp(boss.targetX, px, dt * 6.0), 130, C.CANVAS_W - 130);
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
          boss.vy = -(boss.phase >= 3 ? 1820 : (boss.phase === 2 ? 1680 : 1540)) * Math.sqrt(speed);
          boss.scaleX = 0.88;
          boss.scaleY = 1.14;
          callSmoke(cb, boss.x, C.GROUND_Y - 12, 4);
        }
      } else if (boss.state === 'ASCEND') {
        boss.y += boss.vy * dt;
        boss.targetX = clamp(lerp(boss.targetX, px, dt * 5.0), 130, C.CANVAS_W - 130);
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
          boss.scaleX = 1.18;
          boss.scaleY = 0.84;
          boss.telegraph = null;
          boss.state = 'SMASH';
          boss.stateTimer = 0;
          boss.anim = 'smash';
          boss.animTime = 0;

          playSfx(cb, 'slam');
          callShake(cb, boss.phase >= 3 ? 18 : 15, 0.30);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.cream, 20, 330, 0.65);
          callParticles(cb, boss.x, C.GROUND_Y, C.PALETTE.amber, 10, 260, 0.55);
          callSmoke(cb, boss.x, C.GROUND_Y - 10, 6);
          callComicBurst(
            cb,
            boss.x,
            C.GROUND_Y - 155,
            boss.slamsLeft === 1 && boss.phase >= 3 ? 'KABOOM!' : 'WHAM!',
            C.PALETTE.gold
          );

          if (state && Array.isArray(state.shockwaves)) {
            var waveSpd = (boss.phase >= 3 ? 560 : (boss.phase === 2 ? 495 : 420)) * speed;
            // On even slam index (0, 2), send the PINK parryable shockwave toward the player;
            // on odd slam index (1), flip sides so both directions offer Cuphead parry variety.
            var playerOnLeft = px <= boss.x;
            var leftParry = (boss._slamIndex % 2 === 0) ? playerOnLeft : !playerOnLeft;
            var rightParry = !leftParry;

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
              parryable: rightParry,
              parried: false
            });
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
            boss.targetX = clamp(px, 130, C.CANVAS_W - 130);
            callSmoke(cb, boss.x, C.GROUND_Y - 12, 4);
          } else {
            boss.state = 'STUN';
            boss.stateTimer = 0;
            boss.anim = 'stun';
            boss.animTime = 0;
            boss.stunSpawnsDone = false;
          }
        }
      } else if (boss.state === 'STUN') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 8);
        if (!boss.stunSpawnsDone) {
          boss.stunSpawnsDone = true;
          spawnCounterOrbs(state, boss.x, C.GROUND_Y, 1, player);
          spawnStunPinkStar(state, boss, player);
        }
        if (boss.stateTimer >= getStunDuration(boss)) {
          boss.state = 'IDLE';
          boss.stateTimer = 0;
          boss.anim = 'idle';
          boss.animTime = 0;
          boss.skillName = '';
          boss.cooldown = getIdleCooldown(boss);
        }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Skill 2: ROLL_BALL
  // ---------------------------------------------------------------------------
  var ROLL_BALL = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'ROLL_BALL';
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
      // Avoid rolling straight into the wall we are already pressed against
      if (boss.x < 180) boss.dir = 1;
      if (boss.x > C.CANVAS_W - 180) boss.dir = -1;
      boss.facing = boss.dir;

      boss.bounces = boss.phase >= 3 ? 2 : (boss.phase === 2 ? 1 : 0);
      boss._rollSmokeTimer = 0;
      boss._rollStarTimer = 0;
      boss._rollStarsSpawned = 0;
      boss.telegraph = { type: 'roll', dir: boss.dir, y: C.GROUND_Y, x: boss.x, pulse: 0.6 };

      var toastText = boss.phase >= 3
        ? '球形滚压 · 三连反弹'
        : (boss.phase === 2 ? '球形滚压 · 撞墙反弹' : '球形滚压');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var rollSpeed = (boss.phase >= 3 ? 840 : (boss.phase === 2 ? 750 : 660)) * speed;

      if (boss.state === 'CHARGE') {
        boss.angle += boss.dir * dt * 15;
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
        if (boss._rollSmokeTimer >= 0.14) {
          boss._rollSmokeTimer = 0;
          callSmoke(cb, boss.x - boss.dir * 52, C.GROUND_Y - 16, 2);
          callParticles(cb, boss.x - boss.dir * 45, C.GROUND_Y - 8, C.PALETTE.cream, 3, 140, 0.35);
        }

        var chargeDur = (boss.phase >= 3 ? 0.56 : (boss.phase === 2 ? 0.60 : 0.65)) / speed;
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
          callSmoke(cb, boss.x - boss.dir * 55, C.GROUND_Y - 22, 5);
        }
      } else if (boss.state === 'ROLLING') {
        boss.x += boss.vx * dt;
        boss.angle += boss.dir * dt * (11.5 + boss.phase * 1.6);

        boss.trails.push({ x: boss.x, y: boss.y, angle: boss.angle, alpha: 0.46 });
        if (boss.trails.length > 7) boss.trails.shift();

        // Emit 1-2 bouncing PINK parryable stars behind/above mid-roll for Cuphead jump-parry plays
        var maxStarsPerLeg = boss.phase >= 2 ? 2 : 1;
        boss._rollStarTimer -= dt;
        if (boss._rollStarsSpawned < maxStarsPerLeg && boss._rollStarTimer <= 0 &&
            boss.x > 210 && boss.x < C.CANVAS_W - 210) {
          boss._rollStarsSpawned += 1;
          boss._rollStarTimer = (boss.phase >= 3 ? 0.44 : 0.52) / speed;
          spawnParryObject(state, {
            x: boss.x - boss.dir * 38,
            y: C.GROUND_Y - 118,
            vx: -boss.dir * (115 + Math.random() * 45),
            vy: -310,
            r: 22,
            life: 4.4,
            harmless: true,
            kind: 'pink_star',
            gravity: 500
          });
        }

        var hitRight = boss.dir > 0 && boss.x >= C.CANVAS_W - 115;
        var hitLeft = boss.dir < 0 && boss.x <= 115;

        if (hitRight || hitLeft) {
          boss.x = hitRight ? (C.CANVAS_W - 115) : 115;
          playSfx(cb, 'bounce');
          callShake(cb, 12, 0.24);
          callParticles(cb, boss.x + boss.dir * 45, C.GROUND_Y - 95, C.PALETTE.cream, 16, 280, 0.35);
          callSmoke(cb, boss.x + boss.dir * 35, C.GROUND_Y - 82, 5);
          callComicBurst(cb, boss.x - boss.dir * 42, C.GROUND_Y - 175, 'BAM!', C.PALETTE.crimson);

          if (boss.bounces > 0) {
            boss.bounces -= 1;
            boss.dir *= -1;
            boss.facing = boss.dir;
            boss.vx = boss.dir * (rollSpeed * 1.04);
            boss._rollStarsSpawned = 0;
            boss._rollStarTimer = 0.34 / speed;
          } else {
            boss.vx = 0;
            boss.angle = 0;
            boss.trails = [];
            boss.state = 'STUN';
            boss.stateTimer = 0;
            boss.anim = 'stun';
            boss.animTime = 0;
            boss.stunSpawnsDone = false;
          }
        }
      } else if (boss.state === 'STUN') {
        boss.scaleX = lerp(boss.scaleX, 1, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 1, dt * 8);
        if (!boss.stunSpawnsDone) {
          boss.stunSpawnsDone = true;
          spawnCounterOrbs(state, boss.x, C.GROUND_Y, boss.phase >= 2 ? 2 : 1, player);
          spawnStunPinkStar(state, boss, player);
        }
        if (boss.stateTimer >= getStunDuration(boss)) {
          boss.state = 'IDLE';
          boss.stateTimer = 0;
          boss.anim = 'idle';
          boss.animTime = 0;
          boss.skillName = '';
          boss.cooldown = getIdleCooldown(boss);
        }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Skill 3: GLASSES_LASER (low_jump + high_duck + Phase 3 combo)
  // ---------------------------------------------------------------------------
  var GLASSES_LASER = {
    start: function (boss, player, state, cb) {
      var C = getConst();
      boss.skillName = 'GLASSES_LASER';
      boss.state = 'MOVE_SIDE';
      boss.stateTimer = 0;
      boss.anim = 'charge';
      boss.animTime = 0;
      boss.angle = 0;
      boss.vx = 0;
      boss.vy = 0;
      boss.telegraph = null;
      boss._laserObj = null;
      boss._laserSparkSpawned = false;

      var px = player && typeof player.x === 'number' ? player.x : C.CANVAS_W * 0.5;
      boss.targetX = px > C.CANVAS_W * 0.5 ? 180 : (C.CANVAS_W - 180);
      boss.facing = boss.targetX < C.CANVAS_W * 0.5 ? 1 : -1;

      if (boss.phase >= 3) {
        // Phase 3 finale: fast low_jump sweep followed immediately by crouching high_duck sweep
        boss._laserMode = 'low_jump';
        boss._laserFollowup = true;
        callToast(cb, '眼镜死光 · 高低连扫');
      } else if (boss.phase === 2) {
        boss._laserMode = boss._lastLaserMode === 'high_duck' ? 'low_jump' : 'high_duck';
        boss._laserFollowup = false;
        callToast(cb, boss._laserMode === 'high_duck' ? '眼镜死光 · 下蹲躲避' : '眼镜死光 · 起跳闪避');
      } else {
        boss._laserMode = boss._lastLaserMode === 'low_jump' ? 'high_duck' : 'low_jump';
        boss._laserFollowup = false;
        callToast(cb, boss._laserMode === 'high_duck' ? '眼镜死光 · 下蹲躲避' : '眼镜死光 · 起跳闪避');
      }
      boss._lastLaserMode = boss._laserMode;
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
        // Standing Cuphead center (GROUND_Y - 32 = 584, hit <= 30): perp 24..28 -> ALWAYS HITS
        // Crouching Cuphead center (GROUND_Y - 17 = 599, hit <= 27): perp 39..43 -> ALWAYS SAFE + GRAZE!
        ox = boss.x + (fromLeft ? 30 : -30);
        oy = 558;
        startAngle = fromLeft ? 0.002 : (Math.PI - 0.002);
        endAngle = fromLeft ? -0.002 : (Math.PI + 0.002);
        warnDur = (boss.phase >= 3 ? 0.48 : (boss.phase === 2 ? 0.56 : 0.64)) / speed;
        fireDur = (boss.phase >= 3 ? 0.78 : (boss.phase === 2 ? 0.92 : 1.04)) / speed;
      } else {
        // Low downward sweep crossing standing height across mid/far arena:
        // Player jumps, parries the pink spark, or smoke-dashes through!
        ox = boss.x + (fromLeft ? 22 : -22);
        oy = boss.y - boss.size * 0.72;
        startAngle = fromLeft ? 0.58 : (Math.PI - 0.58);
        endAngle = fromLeft ? 0.22 : (Math.PI - 0.22);
        warnDur = (boss.phase >= 3 ? 0.48 : (boss.phase === 2 ? 0.54 : 0.62)) / speed;
        fireDur = (boss.phase >= 3 ? 0.84 : (boss.phase === 2 ? 0.96 : 1.10)) / speed;
      }

      boss._laserWarnDur = warnDur;
      boss._laserFireDur = fireDur;
      boss._laserSparkSpawned = false;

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
        sweepMode: mode
      };
      boss._laserObj = laserObj;

      if (state && Array.isArray(state.lasers)) {
        state.lasers.push(laserObj);
      }
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;
      var fromLeft = boss.targetX < C.CANVAS_W * 0.5;

      if (boss.state === 'MOVE_SIDE') {
        var targetY = boss._laserMode === 'high_duck' ? C.GROUND_Y : 535;
        boss.x = lerp(boss.x, boss.targetX, dt * 7.0);
        boss.y = lerp(boss.y, targetY, dt * 7.0);
        boss.facing = fromLeft ? 1 : -1;

        if (boss._laserMode === 'high_duck') {
          boss.scaleX = lerp(boss.scaleX, 1.12, dt * 8);
          boss.scaleY = lerp(boss.scaleY, 0.86, dt * 8);
        } else {
          boss.scaleX = lerp(boss.scaleX, 1.0, dt * 8);
          boss.scaleY = lerp(boss.scaleY, 1.0, dt * 8);
        }

        var moveDur = (boss.phase >= 3 ? 0.48 : (boss.phase === 2 ? 0.56 : 0.62)) / speed;
        if (boss.stateTimer >= moveDur) {
          boss.x = boss.targetX;
          boss.y = targetY;
          boss.state = 'AIM';
          boss.stateTimer = 0;
          GLASSES_LASER.spawnBeam(boss, state);
        }
      } else if (boss.state === 'AIM') {
        if (boss.stateTimer >= boss._laserWarnDur && !boss._laserSparkSpawned) {
          boss._laserSparkSpawned = true;
          var midX = fromLeft ? 680 : 600;
          var sparkY = boss._laserMode === 'high_duck' ? (C.GROUND_Y - 156) : (C.GROUND_Y - 146);
          spawnParryObject(state, {
            x: midX,
            y: sparkY,
            vx: (fromLeft ? -1 : 1) * 52,
            vy: 0,
            r: 21,
            life: 3.8,
            harmless: true,
            kind: 'pink_orb',
            gravity: 0
          });
        }

        var totalAimDur = boss._laserWarnDur + boss._laserFireDur + 0.08;
        if (boss.stateTimer >= totalAimDur) {
          boss._laserObj = null;
          if (boss._laserFollowup) {
            boss._laserFollowup = false;
            boss._laserMode = 'high_duck';
            boss.state = 'MOVE_SIDE';
            // Short crouch transition before follow-up beam
            boss.stateTimer = (boss.phase >= 3 ? 0.22 : 0.28) / speed;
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
            boss.state = 'IDLE';
            boss.stateTimer = 0;
            boss.anim = 'idle';
            boss.animTime = 0;
            boss.skillName = '';
            boss.cooldown = getIdleCooldown(boss);
            spawnCounterOrbs(state, C.CANVAS_W * 0.5, C.GROUND_Y, 1, player);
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
          boss.state = 'IDLE';
          boss.stateTimer = 0;
          boss.anim = 'idle';
          boss.animTime = 0;
          boss.skillName = '';
          boss.cooldown = getIdleCooldown(boss);
          spawnCounterOrbs(state, C.CANVAS_W * 0.5, C.GROUND_Y, 1, player);
        }
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Skill 4: SPREAD_BARRAGE (y=395 HUD & skillToast-safe hover + warnTime telegraphs + pink balls)
  // ---------------------------------------------------------------------------
  var SPREAD_BARRAGE = {
    start: function (boss, player, state, cb) {
      boss.skillName = 'SPREAD_BARRAGE';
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
        ? '四波狂暴空投'
        : (boss.phase === 2 ? '三波连环空投' : '摊手连环空投');
      callToast(cb, toastText);
      playSfx(cb, 'glint');
    },

    update: function (boss, dt, player, state, cb) {
      var C = getConst();
      var speed = boss.speedMul || 1.0;

      if (boss.state === 'RISE') {
        // Hover at y = 395 so boss top edge (y - 250 = 145px) stays cleanly BELOW top HUD & #skillToast!
        boss.x = lerp(boss.x, C.CANVAS_W * 0.5, dt * 6.0);
        boss.y = lerp(boss.y, 395, dt * 6.0);
        boss.scaleX = lerp(boss.scaleX, 1.03, dt * 8);
        boss.scaleY = lerp(boss.scaleY, 0.97, dt * 8);

        if (boss.stateTimer >= 0.54 / speed) {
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
        var interval = (boss.phase >= 3 ? 0.76 : (boss.phase === 2 ? 0.88 : 1.02)) / speed;

        if (boss.waveCount < totalWaves && boss.stateTimer >= boss.waveCount * interval) {
          boss.waveCount += 1;

          var cols = 6;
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

          // Guarantee 1 (P1) or 2 (P2/P3) parryable PINK projectiles per wave,
          // placing at least one right beside the safe lane for fair Cuphead parry plays.
          var pinkTarget = boss.phase >= 2 ? 2 : 1;
          var pinkCols = {};
          var adjacent = [];
          if (safeCol - 1 >= 0) adjacent.push(safeCol - 1);
          if (safeCol + 1 < cols) adjacent.push(safeCol + 1);
          if (adjacent.length > 0) {
            var firstPink = adjacent[Math.floor(Math.random() * adjacent.length)];
            pinkCols[firstPink] = true;
          }

          var remaining = [];
          for (var rIdx = 0; rIdx < cols; rIdx++) {
            if (rIdx !== safeCol && !pinkCols[rIdx]) remaining.push(rIdx);
          }
          while (Object.keys(pinkCols).length < pinkTarget && remaining.length > 0) {
            var pick = Math.floor(Math.random() * remaining.length);
            pinkCols[remaining[pick]] = true;
            remaining.splice(pick, 1);
          }

          var colW = (C.CANVAS_W - 140) / cols;
          var fallSpeed = (boss.phase >= 3 ? 690 : (boss.phase === 2 ? 605 : 520)) * speed;

          if (state && Array.isArray(state.projectiles)) {
            for (var c = 0; c < cols; c++) {
              if (c === safeCol) continue;
              var isPink = !!pinkCols[c];
              var px = 70 + colW * (c + 0.5) + (Math.random() - 0.5) * 22;
              state.projectiles.push({
                x: px,
                y: 108,
                vx: 0,
                vy: isPink ? fallSpeed * 0.90 : fallSpeed,
                r: isPink ? 30 : 34,
                rot: Math.random() * Math.PI * 2,
                life: 5.5,
                parryable: isPink,
                parried: false,
                kind: isPink ? 'star' : 'ball',
                warnTime: 0.42
              });
            }
          }

          playSfx(cb, 'smokeDash');
          callSmoke(cb, boss.x - 86, boss.y - 125, 2);
          callSmoke(cb, boss.x + 86, boss.y - 125, 2);
        }

        if (boss.stateTimer >= totalWaves * interval + 0.62 / speed) {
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
          boss.state = 'IDLE';
          boss.stateTimer = 0;
          boss.anim = 'idle';
          boss.animTime = 0;
          boss.skillName = '';
          boss.cooldown = getIdleCooldown(boss);
          spawnCounterOrbs(state, boss.x, C.GROUND_Y, 1, player);
        }
      }
    }
  };

  var SKILLS = {
    SKY_SLAM: SKY_SLAM,
    ROLL_BALL: ROLL_BALL,
    GLASSES_LASER: GLASSES_LASER,
    SPREAD_BARRAGE: SPREAD_BARRAGE
  };

  function pickNextSkill(boss, player, state, cb) {
    var choice = '';

    if (boss._nextForcedSkill && SKILLS[boss._nextForcedSkill]) {
      choice = boss._nextForcedSkill;
      boss._nextForcedSkill = '';
    } else if (!boss._firstSkillDone) {
      // Iconic Cuphead opener: signature Sky Slam with immediate pink parryable shockwave
      boss._firstSkillDone = true;
      choice = 'SKY_SLAM';
    } else {
      if (!Array.isArray(boss._skillBag) || boss._skillBag.length === 0) {
        boss._skillBag = createShuffledBag(boss.lastSkill);
      }
      choice = boss._skillBag.shift();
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
      // updateBoss(boss, player, state, dt)
      boss = args[0];
      player = args[1];
      state = args[2];
      dt = args[3];
    } else if (typeof args[0] === 'number' && args[1] && typeof args[1] === 'object') {
      // updateBoss(dt, state)
      dt = args[0];
      state = args[1];
    } else if (args[0] && typeof args[0] === 'object' && typeof args[1] === 'number') {
      if (args[2] && typeof args[2] === 'object' && args[2].boss) {
        // updateBoss(boss, dt, state)
        boss = args[0];
        dt = args[1];
        state = args[2];
      } else {
        // Canonical: updateBoss(state, dt[, callbacks])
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
    var C = getConst();
    var i;

    // 1. Shockwaves
    if (Array.isArray(state.shockwaves)) {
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
    }

    // 2. Barrage Projectiles (warnTime countdown -> falling drop)
    if (Array.isArray(state.projectiles)) {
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
        pr.x += (pr.vx || 0) * dt;
        pr.y += (pr.vy || 0) * dt;
        pr.rot = (pr.rot || 0) + dt * 7.5;
        pr.life -= dt;
        if (pr.y >= C.GROUND_Y - 12) {
          callParticles(
            cb,
            pr.x,
            C.GROUND_Y - 4,
            pr.parryable ? C.PALETTE.parryPink : C.PALETTE.amber,
            7,
            175,
            0.45
          );
          state.projectiles.splice(i, 1);
          continue;
        }
        if (pr.life <= 0 || pr.x < -100 || pr.x > C.CANVAS_W + 100 || pr.y > C.CANVAS_H + 80) {
          state.projectiles.splice(i, 1);
        }
      }
    }

    // 3. Glasses Lasers (warning telegraph -> active sweeping beam)
    if (Array.isArray(state.lasers)) {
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
        } else {
          ls.curAngle = ls.angle;
        }
        if (ls.timer > ls.warnDur + ls.fireDur) {
          state.lasers.splice(i, 1);
        }
      }
    }

    // 4. Bonus / Interactive Pink Parry Objects (floating & bouncing pink stars/orbs)
    if (Array.isArray(state.parryObjects)) {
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
            po.vy = -Math.max(265, Math.abs(po.vy) * 0.78);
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
    }

    // 5. Golden Counter Orbs
    if (Array.isArray(state.orbs)) {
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
  }

  function updateBoss(stateArg, dtArg) {
    var resolved = resolveUpdateArgs(arguments);
    var state = resolved.state;
    var boss = resolved.boss;
    var player = resolved.player;
    var cb = resolved.cb;
    var dt = clamp(resolved.dt || 0, 0, 0.05);

    if (!boss || dt <= 0) return;

    var C = getConst();

    boss.animTime += dt;
    boss.stateTimer += dt;

    // Smoothly fade roll afterimage trails when not actively rolling
    if (boss.state !== 'ROLLING' && Array.isArray(boss.trails) && boss.trails.length > 0) {
      for (var t = boss.trails.length - 1; t >= 0; t--) {
        boss.trails[t].alpha -= dt * 3.2;
        if (boss.trails[t].alpha <= 0) {
          boss.trails.splice(t, 1);
        }
      }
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
        boss.state = 'IDLE';
        boss.stateTimer = 0;
        boss.anim = 'idle';
        boss.cooldown = getIdleCooldown(boss);
      }
    }

    // Advance all active boss hazards (shockwaves, projectiles, lasers, parryObjects, orbs)
    updateHazards(state, dt, cb);
  }

  function resolvePhaseArgs(args) {
    var boss = null;
    var state = null;
    var newPhase = 2;

    if (args[0] && typeof args[0] === 'object' && args[0].boss) {
      // onPhaseChange(state, newPhase)
      state = args[0];
      boss = state.boss;
      newPhase = typeof args[1] === 'number' ? args[1] : boss.phase;
    } else if (args[0] && typeof args[0] === 'object') {
      boss = args[0];
      if (typeof args[1] === 'number') {
        // onPhaseChange(boss, newPhase, state)
        newPhase = args[1];
        state = args[2] || null;
      } else if (args[1] && typeof args[1] === 'object') {
        // onPhaseChange(boss, state[, newPhase])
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

    // Prevent off-screen hang or unavoidable cheap-shot during Phase Cut-in
    boss.x = clamp(boss.x, 180, C.CANVAS_W - 180);
    if (boss.y < 160) {
      boss.y = C.GROUND_Y;
    }
    if (state && Array.isArray(state.lasers)) {
      state.lasers.length = 0;
    }

    boss.state = 'IDLE';
    boss.stateTimer = 0;
    boss.anim = 'charge';
    boss.animTime = 0;
    boss.skillName = '';
    boss.cooldown = 0.50 / (boss.speedMul || 1.0);

    // Queue a signature upgraded opener for the new phase
    boss._nextForcedSkill = newPhase >= 3 ? 'SKY_SLAM' : 'ROLL_BALL';
    boss._skillBag = createShuffledBag(boss._nextForcedSkill);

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
