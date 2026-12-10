(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  var FALLBACK_CONST = {
    CANVAS_W: 1280,
    CANVAS_H: 720,
    GROUND_Y: 616,
    FRAME_SIZE: 320,
    PHASE_P2_RATIO: 0.66,
    PHASE_P3_RATIO: 0.33,
    MAX_CARDS: 5,
    CARD_COST: 100,
    MAX_METER: 500,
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

  var FALLBACK_DIFFICULTY = {
    simple: {
      id: 'simple',
      label: '简单',
      bossHp: 220,
      speedMul: 0.85,
      playerHp: 4,
      targetTime: 75,
      maxGrade: 'B+'
    },
    regular: {
      id: 'regular',
      label: '标准',
      bossHp: 300,
      speedMul: 1.0,
      playerHp: 3,
      targetTime: 65,
      maxGrade: 'S'
    }
  };

  var FALLBACK_QUOTES = {
    phase1: '“刚拉开大幕就吃瘪？我的重力好戏才刚热身呢！”',
    phase2: '“二阶段刚把发条拧紧，你的小茶杯怎么就开始冒烟了？”',
    phase3: '“离谢幕只差半步之遥——可惜天降霸主绝不手软！”',
    slam: '“泰山压顶滋味如何？粉色冲击波可是用来起跳招架的！”',
    roll: '“全速滚压从不踩刹车，空中轻拍粉色星星才能华丽越过！”',
    laser: '“眼镜死光专治发呆！高光束记得下蹲，低光束快起跳！”',
    barrage: '“漫天空投暗藏玄机，盯紧安全缺口，顺手拍碎粉色球攒牌！”',
    vortex: '“黑洞引力只是热身，向外奔跑或烟雾冲刺，拍碎粉色环星反击！”',
    bounce: '“弹性连跳节奏很快，看准虚线落点，顺手拍起弹跳粉星！”',
    geyser: '“裂地喷泉冒烟就要喷发啦，快离开地面裂缝！”',
    finale: '“终极连招火力全开，熬过这波就能抓住破绽翻盘！”'
  };

  var GRADE_ORDER = ['C', 'B', 'B+', 'A', 'A+', 'S'];

  // Physics and combat tuning constants
  var PLAYER_SPEED = 430;
  var PLAYER_GRAVITY = 1850;
  var MAX_FALL_SPEED = 1120;
  var JUMP_VEL = -790;
  var JUMP_CUT_MULT = 0.52;
  var PARRY_BOUNCE_VEL = -660;
  var COYOTE_TIME = 0.09;
  var JUMP_BUFFER_TIME = 0.11;
  var DASH_BUFFER_TIME = 0.10;
  var DASH_DURATION = 0.18;
  var DASH_SPEED = 940;
  var DASH_COOLDOWN = 0.62;
  var PARRY_DURATION = 0.24;
  var PARRY_RADIUS_BONUS = 44;
  var PARRY_CUE_RADIUS = 215;
  var HITSTOP_PARRY = 0.085;
  var HITSTOP_EX = 0.055;
  var HITSTOP_HURT = 0.07;
  var INVULN_AFTER_HIT = 1.35;
  var FIRE_INTERVAL = 0.135;
  var PEA_SPEED = 1180;
  var PEA_DAMAGE = 1.65;
  var PEA_METER = 3.6;
  var EX_SPEED = 880;
  var EX_HIT_DAMAGE = 6;
  var EX_MAX_HITS = 3;
  var EX_HIT_INTERVAL = 0.075;
  var EX_POSE_DURATION = 0.16;
  var SUPER_FLASH_DURATION = 0.14;
  var SUPER_BEAM_DURATION = 1.05;
  var SUPER_TOTAL_DAMAGE = 46;
  var SUPER_TICK_INTERVAL = 0.085;
  var ORB_METER = 50;
  var ORB_BOSS_DAMAGE = 12;
  var GRAZE_METER = 18;
  var GRAZE_COOLDOWN = 0.45;
  var INTRO_DURATION = 1.6;
  var KNOCKOUT_DURATION = 1.7;
  var PLAYER_MIN_X = 46;

  function getConst() {
    return SGB.CONST || FALLBACK_CONST;
  }

  function getDifficultyMap() {
    return SGB.DIFFICULTY || FALLBACK_DIFFICULTY;
  }

  function getQuotes() {
    return SGB.QUOTES || FALLBACK_QUOTES;
  }

  function getStorageKey() {
    return SGB.STORAGE_KEY || 'sgb_cuphead_best_v1';
  }

  function getAudio() {
    return SGB.Audio || null;
  }

  function playSfx(name) {
    var audio = getAudio();
    if (audio && typeof audio[name] === 'function') {
      try {
        audio[name]();
      } catch (e) {
        // Ignore audio context restriction errors
      }
    }
  }

  function triggerHaptic(ms) {
    if (global.navigator && typeof global.navigator.vibrate === 'function') {
      try {
        global.navigator.vibrate(ms);
      } catch (e) {
        // Ignore vibration API restrictions
      }
    }
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function hypot(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  // DOM references collected on init
  var dom = {};
  var cardSlots = [];
  var cardFills = [];
  var canvas = null;
  var ctx = null;

  // Input state: separate keyboard and touch maps so neither clobbers the other
  var keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    shoot: false
  };

  var touch = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false
  };

  var dpadPointers = new Map();
  var jumpPointers = new Set();
  var dashPointers = new Set();
  var exPointers = new Set();

  // Virtual thumbstick state (single active pointer with floating origin)
  var joy = {
    pointerId: null,
    originX: 0,
    originY: 0,
    shiftX: 0,
    shiftY: 0,
    maxR: 44,
    rawDx: 0,
    rawDy: 0
  };

  // Local timers not required for rendering
  var toastTimer = 0;
  var peaSpreadSign = 1;
  var knockoutFireworkTimer = 0;
  var deathAnim = { active: false, timer: 0, duration: 0.85, targetPct: 0 };
  var lastFrameTs = 0;
  var rafId = 0;
  var initialized = false;
  var mutedFlag = false;
  var assetsReady = false;
  var preloadInFlight = false;

  // Cached HUD values for zero-layout-thrash 60fps DOM diffing
  var hudCache = {
    hp: -1,
    hpLow: null,
    cardsFull: -1,
    cardScales: [-1, -1, -1, -1, -1],
    cardFullFlags: [null, null, null, null, null],
    superReady: null,
    exReady: null,
    exLabel: '',
    dashCdPct: -1,
    dashCooling: null,
    parryFlash: null,
    parryCue: null,
    jumpLabel: '',
    timeStr: '',
    parries: -1,
    phase: -1,
    bossHpScale: -1
  };

  function resetHudCache() {
    hudCache.hp = -1;
    hudCache.hpLow = null;
    hudCache.cardsFull = -1;
    hudCache.cardScales = [-1, -1, -1, -1, -1];
    hudCache.cardFullFlags = [null, null, null, null, null];
    hudCache.superReady = null;
    hudCache.exReady = null;
    hudCache.exLabel = '';
    hudCache.dashCdPct = -1;
    hudCache.dashCooling = null;
    hudCache.parryFlash = null;
    hudCache.parryCue = null;
    hudCache.jumpLabel = '';
    hudCache.timeStr = '';
    hudCache.parries = -1;
    hudCache.phase = -1;
    hudCache.bossHpScale = -1;
  }

  // Main shared game state inspected by Renderer, BossSystem, and QA
  var state = null;

  function createPlayer(diffConfig) {
    var C = getConst();
    var hp = (diffConfig && diffConfig.playerHp) ? diffConfig.playerHp : 3;
    return {
      x: 240,
      y: C.GROUND_Y,
      vx: 0,
      vy: 0,
      facing: 1,
      onGround: true,
      ducking: false,
      hp: hp,
      maxHp: hp,
      meter: 0,
      maxMeter: C.MAX_METER || 500,
      aimX: 1,
      aimY: 0,
      aimAngle: 0,
      shootCd: 0,
      shooting: false,
      shotRecoil: 0,
      muzzleFlash: 0,
      muzzleIdx: 0,
      introPose: 0,
      runPhase: 0,
      runCycle: 0,
      runDustTimer: 0,
      jumpSpin: 0,
      airTime: 0,
      landTimer: 0,
      scaleX: 1,
      scaleY: 1,
      squashX: 1,
      squashY: 1,
      trails: [],
      coyoteTimer: 0,
      jumpBuffer: 0,
      dashBuffer: 0,
      dashTime: 0,
      dashExitTimer: 0,
      dashCd: 0,
      dashDir: 1,
      airDashUsed: false,
      parryTimer: 0,
      parryUsed: false,
      parryFlash: 0,
      parryBurstTimer: 0,
      parryBurstX: 0,
      parryBurstY: 0,
      exPoseTimer: 0,
      superTimer: 0,
      invuln: 0,
      hurtTimer: 0,
      hurtAnim: 0,
      grazeCd: 0
    };
  }

  function createFallbackBoss(diffConfig) {
    var C = getConst();
    return {
      x: 960,
      y: C.GROUND_Y,
      vx: 0,
      vy: 0,
      size: 250,
      hp: diffConfig.bossHp,
      maxHp: diffConfig.bossHp,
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
      speedMul: diffConfig.speedMul
    };
  }

  function createBossForDiff(diffConfig) {
    if (SGB.BossSystem && typeof SGB.BossSystem.createBoss === 'function') {
      return SGB.BossSystem.createBoss(diffConfig);
    }
    return createFallbackBoss(diffConfig);
  }

  function buildCallbacks() {
    return {
      showToast: function (text, dur) {
        showToast(text, dur);
      },
      addShake: function (mag, dur) {
        addShake(mag, dur);
      },
      spawnParticles: function (x, y, color, count, speed, upBias) {
        spawnParticles(x, y, color, count, speed, upBias);
      },
      spawnComicBurst: function (x, y, text, color) {
        spawnComicBurst(x, y, text, color);
      },
      spawnSmoke: function (x, y, count) {
        spawnSmoke(x, y, count);
      },
      audio: getAudio()
    };
  }

  function createFreshState(diffId, initialMode) {
    var diffMap = getDifficultyMap();
    var resolvedId = diffMap[diffId] ? diffId : 'regular';
    var diff = diffMap[resolvedId];
    var boss = createBossForDiff(diff);
    var prevAutoFire = state ? state.autoFire : true;
    var prevSmartAim = state ? state.smartAim : true;

    return {
      gameState: initialMode || 'START',
      difficultyId: resolvedId,
      difficulty: diff,
      elapsed: state ? state.elapsed : 0,
      fightTime: 0,
      phase: 1,
      hitstop: 0,
      hitstopReason: '',
      autoFire: prevAutoFire,
      smartAim: prevSmartAim,
      parryCueActive: false,
      lastDamageCause: 'phase1',
      screenFlash: 0,
      screenFlashColor: '#ffffff',
      shake: { mag: 0, dur: 0, maxDur: 0, x: 0, y: 0 },
      intro: {
        active: false,
        timer: 0,
        duration: INTRO_DURATION,
        stage: 1,
        text: '好戏开场！',
        subText: '准备迎接重力对决'
      },
      cutIn: {
        active: false,
        timer: 0,
        duration: 1.45,
        phase: 2,
        title: '',
        subtitle: ''
      },
      knockout: {
        active: false,
        timer: 0,
        duration: KNOCKOUT_DURATION
      },
      deathGhost: {
        active: false,
        x: 0,
        y: 0,
        timer: 0,
        duration: 0.85
      },
      player: createPlayer(diff),
      boss: boss,
      bullets: [],
      superBeam: null,
      shockwaves: [],
      projectiles: [],
      lasers: [],
      geysers: [],
      vortex: null,
      floorDecals: [],
      parryObjects: [],
      orbs: [],
      particles: [],
      smokePuffs: [],
      floatTexts: [],
      stats: {
        parries: 0,
        exUsed: 0,
        superUsed: 0,
        grazes: 0,
        orbsCollected: 0,
        hitsTaken: 0,
        damageDealt: 0
      },
      callbacks: buildCallbacks()
    };
  }

  // VFX helpers exposed via callbacks and used internally
  function addShake(mag, dur) {
    if (!state) return;
    var duration = dur || 0.15;
    if (mag >= state.shake.mag || state.shake.dur <= 0) {
      state.shake.mag = mag;
      state.shake.dur = duration;
      state.shake.maxDur = duration;
    }
  }

  function spawnParticles(x, y, color, count, speed, upBias) {
    if (!state) return;
    var n = count || 10;
    var spd = speed || 260;
    var bias = (typeof upBias === 'number') ? upBias : 0.25;
    for (var i = 0; i < n; i++) {
      if (state.particles.length >= 75) {
        state.particles.shift();
      }
      var ang = Math.random() * Math.PI * 2;
      var mag = spd * (0.35 + Math.random() * 0.75);
      var life = 0.24 + Math.random() * 0.34;
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag - spd * bias,
        r: 3.2 + Math.random() * 4.8,
        color: color || '#f5b82e',
        life: life,
        maxLife: life,
        gravity: 680,
        shape: (i % 3 === 0) ? 'star' : 'circle'
      });
    }
  }

  function spawnSmoke(x, y, count) {
    if (!state) return;
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      if (state.smokePuffs.length >= 28) {
        state.smokePuffs.shift();
      }
      var ang = Math.random() * Math.PI * 2;
      var spd = 40 + Math.random() * 110;
      var life = 0.26 + Math.random() * 0.22;
      var baseR = 11 + Math.random() * 11;
      state.smokePuffs.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        r: baseR,
        maxR: baseR * 1.85,
        life: life,
        maxLife: life,
        color: (i % 2 === 0) ? '#f6ead4' : '#e0f2fe'
      });
    }
  }

  function spawnHeelDust(x, y, count, dir) {
    if (!state) return;
    var n = count || 1;
    for (var i = 0; i < n; i++) {
      if (state.smokePuffs.length >= 28) {
        state.smokePuffs.shift();
      }
      var spreadX = dir ? (-dir * (25 + Math.random() * 45)) : ((Math.random() - 0.5) * 110);
      var life = 0.20 + Math.random() * 0.14;
      var baseR = 5.5 + Math.random() * 4.5;
      state.smokePuffs.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 4 - Math.random() * 5,
        vx: spreadX,
        vy: -22 - Math.random() * 34,
        r: baseR,
        maxR: baseR * 1.7,
        life: life,
        maxLife: life,
        color: '#f6ead4'
      });
    }
  }

  function spawnFloatText(x, y, text, color, scale, burst) {
    if (!state) return;
    if (state.floatTexts.length > 28) {
      state.floatTexts.shift();
    }
    var life = 0.78;
    state.floatTexts.push({
      x: x,
      y: y,
      vy: -78,
      text: String(text || ''),
      color: color || '#f5b82e',
      life: life,
      maxLife: life,
      scale: scale || 1,
      burst: !!burst
    });
  }

  function spawnComicBurst(x, y, text, color) {
    var col = color || '#f5b82e';
    spawnParticles(x, y, col, 14, 320, 0.3);
    if (text) {
      spawnFloatText(x, y - 24, text, col, 1.15, true);
    }
  }

  // Toast helpers
  function showToast(text, duration) {
    if (!dom.skillToast || !state) return;
    if (state.gameState !== 'PLAYING' && state.gameState !== 'INTRO') {
      return;
    }
    dom.skillToast.textContent = String(text || '');
    dom.skillToast.classList.add('show');
    toastTimer = (typeof duration === 'number' && duration > 0) ? duration : 1.75;
  }

  function hideToast() {
    toastTimer = 0;
    if (dom.skillToast) {
      dom.skillToast.classList.remove('show');
    }
  }

  // Storage helpers
  function loadBestRecord() {
    try {
      var raw = global.localStorage ? global.localStorage.getItem(getStorageKey()) : null;
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.bestGrade === 'string') {
        return parsed;
      }
    } catch (e) {
      // Ignore storage access failures
    }
    return null;
  }

  function saveBestRecord(rec) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(getStorageKey(), JSON.stringify(rec));
      }
    } catch (e) {
      // Ignore storage write failures
    }
  }

  function gradeRank(grade) {
    var idx = GRADE_ORDER.indexOf(grade);
    return idx >= 0 ? idx : 0;
  }

  function computeGrade(curState) {
    var s = curState || state;
    var diff = s.difficulty;
    var p = s.player;
    var st = s.stats;
    var timeOk = s.fightTime <= diff.targetTime;
    var hpBonus = clamp(p.hp, 0, 3);
    var parryScore = Math.min(3, st.parries);
    var superScore = Math.min(6, st.exUsed + st.superUsed);

    var timePts = timeOk ? 3 : (s.fightTime <= diff.targetTime * 1.25 ? 2 : 1);
    var totalPts = timePts + hpBonus + parryScore + superScore; // max 15

    var grade = 'C';
    if (
      diff.id === 'regular' &&
      timeOk &&
      hpBonus >= 3 &&
      parryScore >= 3 &&
      superScore >= 6
    ) {
      grade = 'S';
    } else if (totalPts >= 14) {
      grade = 'A+';
    } else if (totalPts >= 12) {
      grade = 'A';
    } else if (totalPts >= 10) {
      grade = 'B+';
    } else if (totalPts >= 7) {
      grade = 'B';
    } else {
      grade = 'C';
    }

    // Authentic Cuphead rule: Simple difficulty caps grade at maxGrade (B+)
    if (diff.maxGrade) {
      var maxRank = gradeRank(diff.maxGrade);
      if (gradeRank(grade) > maxRank) {
        grade = GRADE_ORDER[maxRank];
      }
    }

    return {
      grade: grade,
      rank: gradeRank(grade),
      timeOk: timeOk,
      hpBonus: hpBonus,
      parryScore: parryScore,
      superScore: superScore,
      totalPts: totalPts
    };
  }

  function refreshBestRecordLine() {
    if (!dom.bestRecordLine) return;
    var rec = loadBestRecord();
    var diffMap = getDifficultyMap();
    if (rec && rec.bestGrade) {
      var dLabel = (diffMap[rec.bestDifficulty] && diffMap[rec.bestDifficulty].label)
        ? diffMap[rec.bestDifficulty].label
        : '标准';
      var tStr = (typeof rec.bestTime === 'number') ? rec.bestTime.toFixed(1) + 's' : '--';
      dom.bestRecordLine.textContent = '最佳战绩：' + rec.bestGrade + ' 级 · ' + tStr + '（' + dLabel + '）';
    } else {
      dom.bestRecordLine.textContent = '尚未通关 · 签订契约开启重力激战';
    }
  }

  // Overlays helper
  function setVisibleOverlay(activeKey) {
    var map = {
      start: dom.startOverlay,
      pause: dom.pauseOverlay,
      death: dom.deathOverlay,
      victory: dom.victoryOverlay
    };
    var keysList = ['start', 'pause', 'death', 'victory'];
    for (var i = 0; i < keysList.length; i++) {
      var k = keysList[i];
      var el = map[k];
      if (!el) continue;
      if (k === activeKey) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    }
  }

  // Input helpers
  function isLeftHeld() { return keys.left || touch.left; }
  function isRightHeld() { return keys.right || touch.right; }
  function isUpHeld() { return keys.up || touch.up; }
  function isDownHeld() { return keys.down || touch.down; }
  function isJumpHeld() { return keys.jump || touch.jump; }

  function clearAllInputs() {
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    keys.jump = false;
    keys.shoot = false;

    touch.left = false;
    touch.right = false;
    touch.up = false;
    touch.down = false;
    touch.jump = false;

    dpadPointers.clear();
    jumpPointers.clear();
    dashPointers.clear();
    exPointers.clear();

    resetJoystick();

    var pressedIds = [
      dom.btnLeft, dom.btnRight, dom.btnDown, dom.btnUp,
      dom.btnJump, dom.btnDash, dom.btnEx
    ];
    for (var i = 0; i < pressedIds.length; i++) {
      if (pressedIds[i]) {
        pressedIds[i].classList.remove('pressed');
      }
    }
  }

  function syncDpadPressedVisuals() {
    var l = isLeftHeld();
    var r = isRightHeld();
    var d = isDownHeld();
    var u = isUpHeld();
    if (dom.btnLeft) dom.btnLeft.classList.toggle('pressed', l);
    if (dom.btnRight) dom.btnRight.classList.toggle('pressed', r);
    if (dom.btnDown) dom.btnDown.classList.toggle('pressed', d);
    if (dom.btnUp) dom.btnUp.classList.toggle('pressed', u);
    if (dom.joystickBase) {
      dom.joystickBase.classList.toggle('dir-left', l);
      dom.joystickBase.classList.toggle('dir-right', r);
      dom.joystickBase.classList.toggle('dir-up', u);
      dom.joystickBase.classList.toggle('dir-down', d);
    }
  }

  function isCssRotated() {
    return !!(
      document.body &&
      document.body.classList &&
      document.body.classList.contains('force-landscape') &&
      (global.innerHeight || 0) > (global.innerWidth || 0)
    );
  }

  function isEffectiveLandscape() {
    return ((global.innerWidth || 0) > (global.innerHeight || 0)) || isCssRotated();
  }

  function getJoystickMaxR() {
    var landscape = isEffectiveLandscape();
    var fallbackR = landscape ? 38 : 44;
    if (dom.joystickBase && typeof dom.joystickBase.getBoundingClientRect === 'function') {
      var rect = dom.joystickBase.getBoundingClientRect();
      var baseSpan = rect ? Math.min(rect.width || 0, rect.height || 0) : 0;
      if (baseSpan > 20) {
        return clamp(baseSpan * 0.36, 30, fallbackR);
      }
    }
    return fallbackR;
  }

  // Smart platformer angle sectors: eliminates accidental ducking while running!
  function computeJoystickDirs(dx, dy, maxR, isAirborne) {
    var rMax = Math.max(16, maxR || 42);
    var dist = hypot(dx, dy);
    var clampedDist = Math.min(dist, rMax);
    var kx = dist > 0.001 ? (dx / dist) * clampedDist : 0;
    var ky = dist > 0.001 ? (dy / dist) * clampedDist : 0;

    if (dist < rMax * 0.18) {
      return { left: false, right: false, up: false, down: false, kx: kx, ky: ky };
    }

    var angle = Math.atan2(dy, dx); // 0 right, PI left, -PI/2 up, +PI/2 down
    var left = false;
    var right = false;
    var up = false;
    var down = false;

    if (dy > 0 && angle > 0.84 && angle < Math.PI - 0.84) {
      // Lower cone (+/-42 deg around straight down): require deliberate push > 42% radius to duck
      if (dist > rMax * 0.42) {
        down = true;
        if (isAirborne && Math.abs(dx) > rMax * 0.25) {
          if (dx < 0) left = true;
          else right = true;
        }
      } else if (Math.abs(dx) > rMax * 0.18) {
        if (dx < 0) left = true;
        else right = true;
      }
    } else if (angle >= -1.92 && angle <= -1.22) {
      // Straight UP (+/-20 deg around -PI/2)
      up = true;
    } else if (angle > -1.22 && angle <= -0.48) {
      // Diagonal UP-RIGHT
      up = true;
      right = true;
    } else if (angle >= -2.66 && angle < -1.92) {
      // Diagonal UP-LEFT
      up = true;
      left = true;
    } else if (angle > -0.48 && angle <= 0.84) {
      // Pure Horizontal RIGHT (generous downward tolerance prevents accidental ducking)
      right = true;
    } else {
      // Pure Horizontal LEFT
      left = true;
    }

    return { left: left, right: right, up: up, down: down, kx: kx, ky: ky };
  }

  function applyJoystickRaw(dx, dy) {
    joy.rawDx = dx;
    joy.rawDy = dy;
    var airborne = !!(state && state.player && !state.player.onGround);
    var res = computeJoystickDirs(dx, dy, joy.maxR, airborne);

    touch.left = res.left;
    touch.right = res.right;
    touch.up = res.up;
    touch.down = res.down;

    if (dom.joystickKnob) {
      dom.joystickKnob.style.transform =
        'translate3d(' + res.kx.toFixed(1) + 'px, ' + res.ky.toFixed(1) + 'px, 0)';
    }
    syncDpadPressedVisuals();
  }

  function resetJoystick() {
    joy.pointerId = null;
    joy.shiftX = 0;
    joy.shiftY = 0;
    joy.rawDx = 0;
    joy.rawDy = 0;

    touch.left = false;
    touch.right = false;
    touch.up = false;
    touch.down = false;

    if (dom.joystickZone) dom.joystickZone.classList.remove('active');
    if (dom.joystickBase) {
      dom.joystickBase.classList.remove('active', 'dir-left', 'dir-right', 'dir-up', 'dir-down');
      dom.joystickBase.style.transform = 'translate3d(0, 0, 0)';
    }
    if (dom.joystickKnob) {
      dom.joystickKnob.style.transform = 'translate3d(0, 0, 0)';
    }
    syncDpadPressedVisuals();
  }

  function recomputeTouchDpad() {
    var l = false;
    var r = false;
    var u = false;
    var d = false;
    dpadPointers.forEach(function (dirs) {
      if (dirs.left) l = true;
      if (dirs.right) r = true;
      if (dirs.up) u = true;
      if (dirs.down) d = true;
    });
    if (l && r) {
      l = false;
      r = false;
    }
    touch.left = l;
    touch.right = r;
    touch.up = u;
    touch.down = d;
    syncDpadPressedVisuals();
  }

  function pointInRect(x, y, rect, pad) {
    if (!rect || rect.width <= 0 || rect.height <= 0) return false;
    var p = pad || 0;
    return (
      x >= rect.left - p &&
      x <= rect.right + p &&
      y >= rect.top - p &&
      y <= rect.bottom + p
    );
  }

  function computeDpadDirs(clientX, clientY) {
    var result = { left: false, right: false, up: false, down: false };
    var zone = dom.dpadZone;
    if (!zone) return result;

    var rZone = zone.getBoundingClientRect();
    var rLeft = dom.btnLeft ? dom.btnLeft.getBoundingClientRect() : null;
    var rRight = dom.btnRight ? dom.btnRight.getBoundingClientRect() : null;
    var rUp = dom.btnUp ? dom.btnUp.getBoundingClientRect() : null;
    var rDown = dom.btnDown ? dom.btnDown.getBoundingClientRect() : null;

    var hitLeft = pointInRect(clientX, clientY, rLeft, 4);
    var hitRight = pointInRect(clientX, clientY, rRight, 4);
    var hitUp = pointInRect(clientX, clientY, rUp, 4);
    var hitDown = pointInRect(clientX, clientY, rDown, 4);

    if (hitLeft || hitRight || hitUp || hitDown) {
      result.left = hitLeft;
      result.right = hitRight;
      result.up = hitUp;
      result.down = hitDown;
      // Allow slight diagonal aim-up when finger sits near top inner corner of left/right
      if ((hitLeft || hitRight) && rUp && clientY < rUp.bottom + 4) {
        result.up = true;
      }
      if (result.left && result.right) {
        var cL = rLeft.left + rLeft.width * 0.5;
        var cR = rRight.left + rRight.width * 0.5;
        if (Math.abs(clientX - cL) <= Math.abs(clientX - cR)) {
          result.right = false;
        } else {
          result.left = false;
        }
      }
      return result;
    }

    // Continuous slide fallback relative to pad center
    var cx = rZone.left + rZone.width * 0.5;
    var cy = rZone.top + rZone.height * 0.5;
    if (rLeft && rRight) {
      cx = ((rLeft.left + rLeft.width * 0.5) + (rRight.left + rRight.width * 0.5)) * 0.5;
    }
    if (rUp && rDown) {
      cy = ((rUp.top + rUp.height * 0.5) + (rDown.top + rDown.height * 0.5)) * 0.5;
    }

    var halfW = Math.max(24, rZone.width * 0.5);
    var halfH = Math.max(24, rZone.height * 0.5);
    var nx = (clientX - cx) / halfW;
    var ny = (clientY - cy) / halfH;

    if (nx < -0.2) result.left = true;
    else if (nx > 0.2) result.right = true;

    if (ny < -0.26) result.up = true;
    else if (ny > 0.28) result.down = true;

    return result;
  }

  // Action edge triggers
  function onJumpPress() {
    if (!state) return;
    if (state.gameState !== 'PLAYING' && state.gameState !== 'INTRO') return;

    var p = state.player;
    p.jumpBuffer = JUMP_BUFFER_TIME;

    // Mid-air Cuphead Parry Slap when airborne beyond coyote grace
    if (
      !p.onGround &&
      p.coyoteTimer <= 0 &&
      !p.parryUsed &&
      p.dashTime <= 0 &&
      p.superTimer <= 0
    ) {
      p.parryTimer = PARRY_DURATION;
      p.parryUsed = true;
      p.scaleX = 0.86;
      p.scaleY = 1.18;
      // Check immediate parry overlap on the press frame for snappy response
      checkParrySlap();
    }
  }

  function onJumpRelease() {
    if (!state) return;
    if (state.gameState !== 'PLAYING' && state.gameState !== 'INTRO') return;
    var p = state.player;
    if (p.vy < -180 && p.dashTime <= 0 && p.superTimer <= 0) {
      p.vy *= JUMP_CUT_MULT;
    }
  }

  function onDashPress() {
    if (!state) return;
    if (state.gameState !== 'PLAYING' && state.gameState !== 'INTRO') return;
    state.player.dashBuffer = DASH_BUFFER_TIME;
  }

  function onExPress() {
    if (!state || state.gameState !== 'PLAYING') return;
    triggerExOrSuper();
  }

  // State Transitions
  function setDifficulty(diffId) {
    var diffMap = getDifficultyMap();
    if (!diffMap[diffId]) return;
    if (state) {
      state.difficultyId = diffId;
      state.difficulty = diffMap[diffId];
      if (state.gameState === 'START') {
        state.boss = createBossForDiff(state.difficulty);
        state.player = createPlayer(state.difficulty);
      }
    }
    if (dom.btnDiffSimple) {
      dom.btnDiffSimple.classList.toggle('active', diffId === 'simple');
    }
    if (dom.btnDiffRegular) {
      dom.btnDiffRegular.classList.toggle('active', diffId === 'regular');
    }
    syncHud();
  }

  function startGame() {
    if (!assetsReady) return;
    var audio = getAudio();
    if (audio && typeof audio.init === 'function') {
      try { audio.init(); } catch (e) {}
    }
    playSfx('click');

    var diffId = state ? state.difficultyId : 'regular';
    state = createFreshState(diffId, 'INTRO');
    state.intro.active = true;
    state.intro.timer = 0;
    state.intro.duration = INTRO_DURATION;
    state.intro.stage = 1;
    state.intro.text = '好戏开场！';
    state.intro.subText = 'A BRAWL IS SURELY BREWING';

    deathAnim.active = false;
    clearAllInputs();
    hideToast();
    setVisibleOverlay(null);

    if (audio && typeof audio.stopBgm === 'function') {
      try { audio.stopBgm(); } catch (e) {}
    }
    playSfx('readyWallop');
    syncHud();
    syncAudioAndAutoButtons();
  }

  function enterPlayingFromIntro() {
    if (!state) return;
    state.intro.active = false;
    state.gameState = 'PLAYING';
    state.fightTime = 0;
    if (state.player) {
      state.player.introPose = 0;
    }
    var audio = getAudio();
    if (audio && typeof audio.startBgm === 'function') {
      try { audio.startBgm(1); } catch (e) {}
    }
    syncHud();
  }

  function pauseGame() {
    if (!state || state.gameState !== 'PLAYING') return;
    state.gameState = 'PAUSED';
    clearAllInputs();
    hideToast();
    var audio = getAudio();
    if (audio && typeof audio.pauseBgm === 'function') {
      try { audio.pauseBgm(); } catch (e) {}
    }
    setVisibleOverlay('pause');
    syncAudioAndAutoButtons();
  }

  function resumeGame() {
    if (!state || state.gameState !== 'PAUSED') return;
    playSfx('click');
    clearAllInputs();
    hideToast();
    state.gameState = 'PLAYING';
    setVisibleOverlay(null);
    var audio = getAudio();
    if (audio && typeof audio.resumeBgm === 'function') {
      try { audio.resumeBgm(); } catch (e) {}
    }
  }

  function toTitle() {
    playSfx('click');
    clearAllInputs();
    hideToast();
    deathAnim.active = false;
    var audio = getAudio();
    if (audio && typeof audio.stopBgm === 'function') {
      try { audio.stopBgm(); } catch (e) {}
    }
    var diffId = state ? state.difficultyId : 'regular';
    state = createFreshState(diffId, 'START');
    setVisibleOverlay('start');
    refreshBestRecordLine();
    setDifficulty(diffId);
    syncHud();
  }

  function pickDeathQuote() {
    var quotes = getQuotes();
    var cause = state.lastDamageCause;
    var raw = null;
    if (cause && quotes[cause]) {
      raw = quotes[cause];
    } else {
      var pKey = 'phase' + state.phase;
      raw = quotes[pKey] || quotes.phase1 || FALLBACK_QUOTES.phase1;
    }
    if (Array.isArray(raw) && raw.length > 0) {
      return String(raw[Math.floor(Math.random() * raw.length)]);
    }
    return String(raw || FALLBACK_QUOTES.phase1);
  }

  function enterDying() {
    if (
      !state ||
      state.gameState === 'DYING' ||
      state.gameState === 'LOSE' ||
      state.gameState === 'KNOCKOUT' ||
      state.gameState === 'WIN'
    ) {
      return;
    }
    var p = state.player;
    state.gameState = 'DYING';
    state.cutIn.active = false;
    state.superBeam = null;
    state.vortex = null;
    state.hitstop = 0;

    var C = getConst();
    state.deathGhost = {
      active: true,
      x: p ? p.x : 240,
      y: p ? p.y : C.GROUND_Y,
      timer: 0,
      duration: 0.85
    };

    clearAllInputs();
    hideToast();

    var audio = getAudio();
    if (audio && typeof audio.stopBgm === 'function') {
      try { audio.stopBgm(); } catch (e) {}
    }

    if (p) {
      spawnSmoke(p.x, p.y - 44, 7);
    }
    syncHud();
  }

  function enterLose() {
    if (!state || state.gameState === 'LOSE' || state.gameState === 'KNOCKOUT' || state.gameState === 'WIN') {
      return;
    }
    state.gameState = 'LOSE';
    state.cutIn.active = false;
    state.superBeam = null;
    state.vortex = null;
    if (!state.deathGhost || !state.deathGhost.active) {
      var C = getConst();
      var p = state.player;
      state.deathGhost = {
        active: true,
        x: p ? p.x : 240,
        y: p ? p.y : C.GROUND_Y,
        timer: 0.85,
        duration: 0.85
      };
    }
    clearAllInputs();
    hideToast();

    var audio = getAudio();
    if (audio && typeof audio.stopBgm === 'function') {
      try { audio.stopBgm(); } catch (e) {}
    }

    var b = state.boss;
    var pct = b && b.maxHp > 0
      ? clamp((1 - Math.max(0, b.hp) / b.maxHp) * 100, 0, 100)
      : 0;

    if (dom.deathQuote) {
      dom.deathQuote.textContent = pickDeathQuote();
    }
    if (dom.deathSub) {
      dom.deathSub.textContent =
        'PHASE ' + state.phase +
        ' · 存活 ' + state.fightTime.toFixed(1) + 's' +
        ' · 招架 ' + state.stats.parries + ' 次';
    }

    // Reset progress track to 0% before smooth ease-out animation
    if (dom.progressFill) dom.progressFill.style.width = '0%';
    if (dom.progressPlayer) dom.progressPlayer.style.left = '0%';
    if (dom.progressPct) dom.progressPct.textContent = '0%';

    deathAnim.active = true;
    deathAnim.timer = 0;
    deathAnim.duration = 0.85;
    deathAnim.targetPct = pct;

    try {
      if (window.parent && window.parent !== window) {
        var loseScore = Math.round(pct * 10 + state.stats.parries * 80);
        window.parent.postMessage({
          type: 'HUB_EVENT',
          gameId: 'sky-gravity-boss',
          event: 'lose',
          data: {
            score: loseScore,
            progress: Math.round(pct),
            parries: state.stats.parries,
            time: Number(state.fightTime.toFixed(1))
          }
        }, '*');
      }
    } catch (e) {}

    setVisibleOverlay('death');
    syncHud();
  }

  function enterKnockout() {
    if (!state || state.gameState === 'KNOCKOUT' || state.gameState === 'WIN') return;
    state.gameState = 'KNOCKOUT';
    state.knockout.active = true;
    state.knockout.timer = 0;
    state.knockout.duration = KNOCKOUT_DURATION;
    state.cutIn.active = false;
    state.superBeam = null;
    state.hitstop = 0.1;

    // Clear active hazards so player cannot take damage after victory
    state.shockwaves.length = 0;
    state.projectiles.length = 0;
    state.lasers.length = 0;
    if (state.geysers) state.geysers.length = 0;
    state.vortex = null;
    state.parryObjects.length = 0;

    var b = state.boss;
    if (b) {
      b.hp = 0;
      b.vx = 0;
      b.vy = 0;
      b.state = 'STUN';
      b.anim = 'stun';
      b.telegraph = null;
      b.hitFlash = 0.25;
    }

    hideToast();
    clearAllInputs();
    knockoutFireworkTimer = 0.12;

    var audio = getAudio();
    if (audio && typeof audio.stopBgm === 'function') {
      try { audio.stopBgm(); } catch (e) {}
    }
    playSfx('knockout');

    addShake(14, 0.55);
    state.screenFlash = 0.22;
    state.screenFlashColor = '#fff7e6';

    var bx = b ? b.x : 640;
    var by = b ? (b.y - b.size * 0.45) : 420;
    spawnParticles(bx, by, '#f5b82e', 30, 440, 0.35);
    spawnParticles(bx, by, '#ff5ea8', 22, 380, 0.35);
    spawnParticles(bx, by, '#38bdf8', 20, 360, 0.3);
    syncHud();
  }

  function enterWin() {
    if (!state || state.gameState === 'WIN') return;
    state.gameState = 'WIN';
    state.knockout.active = false;
    clearAllInputs();
    hideToast();

    var result = computeGrade(state);
    var prev = loadBestRecord();
    var isNewBest = false;

    if (!prev) {
      isNewBest = true;
    } else {
      var prevRank = gradeRank(prev.bestGrade);
      if (result.rank > prevRank) {
        isNewBest = true;
      } else if (result.rank === prevRank && state.fightTime < (prev.bestTime || Infinity)) {
        isNewBest = true;
      }
    }

    var nextRec = prev ? {
      bestGrade: prev.bestGrade,
      bestTime: prev.bestTime,
      bestDifficulty: prev.bestDifficulty,
      totalClears: (prev.totalClears || 0) + 1,
      bestParries: Math.max(prev.bestParries || 0, state.stats.parries)
    } : {
      bestGrade: result.grade,
      bestTime: Number(state.fightTime.toFixed(2)),
      bestDifficulty: state.difficultyId,
      totalClears: 1,
      bestParries: state.stats.parries
    };

    if (isNewBest) {
      nextRec.bestGrade = result.grade;
      nextRec.bestTime = Number(state.fightTime.toFixed(2));
      nextRec.bestDifficulty = state.difficultyId;
    }
    saveBestRecord(nextRec);

    try {
      if (window.parent && window.parent !== window) {
        var hpLeft = state.player ? state.player.hp : 0;
        var winScore = Math.round(Math.max(300, 3200 - state.fightTime * 18 + state.stats.parries * 160 + hpLeft * 350));
        window.parent.postMessage({
          type: 'HUB_EVENT',
          gameId: 'sky-gravity-boss',
          event: 'win',
          data: {
            score: winScore,
            time: Number(state.fightTime.toFixed(1)),
            parries: state.stats.parries,
            grade: result.grade,
            difficulty: state.difficultyId
          }
        }, '*');
      }
    } catch (e) {}

    if (dom.resTime) dom.resTime.textContent = state.fightTime.toFixed(1) + 's';
    if (dom.resHpBonus) dom.resHpBonus.textContent = result.hpBonus + ' / 3';
    if (dom.resParry) dom.resParry.textContent = result.parryScore + ' / 3';
    if (dom.resSuper) dom.resSuper.textContent = result.superScore + ' / 6';
    if (dom.resSkill) dom.resSkill.textContent = state.difficulty.label;
    if (dom.resGrade) dom.resGrade.textContent = result.grade;
    if (dom.resNewBest) {
      dom.resNewBest.classList.toggle('hidden', !isNewBest);
    }

    playSfx('gradeStamp');
    refreshBestRecordLine();
    setVisibleOverlay('victory');
    syncHud();
  }

  function triggerPhaseChange(newPhase) {
    if (!state || newPhase <= state.phase) return;
    state.phase = newPhase;
    if (state.boss) {
      state.boss.phase = newPhase;
    }

    if (SGB.BossSystem && typeof SGB.BossSystem.onPhaseChange === 'function') {
      try {
        // Support either onPhaseChange(boss, newPhase, state) or onPhaseChange(state, newPhase)
        if (SGB.BossSystem.onPhaseChange.length <= 2) {
          SGB.BossSystem.onPhaseChange(state, newPhase);
        } else {
          SGB.BossSystem.onPhaseChange(state.boss, newPhase, state);
        }
      } catch (e) {
        // Ignore if phase change hook throws
      }
    }

    playSfx('phaseShift');
    var audio = getAudio();
    if (audio && typeof audio.setBgmPhase === 'function') {
      try { audio.setBgmPhase(newPhase); } catch (e) {}
    }

    state.cutIn.active = true;
    state.cutIn.timer = 0;
    state.cutIn.duration = 1.5;
    state.cutIn.phase = newPhase;
    state.cutIn.title = (newPhase === 2) ? 'PHASE II · 重力过载' : 'PHASE III · 终极暴走';
    state.cutIn.subtitle = (newPhase === 2) ? '节奏提速 · 弹壁滚压开启' : '全速狂暴 · 绝境连招压境';

    addShake(10, 0.3);
    state.screenFlash = 0.14;
    state.screenFlashColor = (newPhase === 3) ? '#fee2e2' : '#fef3c7';

    var b = state.boss;
    if (b) {
      spawnParticles(b.x, b.y - b.size * 0.45, newPhase === 3 ? '#dc2626' : '#f5b82e', 28, 420, 0.35);
    }
    showToast(newPhase === 2 ? '阶段二：重力过载！' : '阶段三：终极暴走！', 2.2);
  }

  function addMeter(amount) {
    if (!state || amount <= 0) return;
    var p = state.player;
    var prevCards = Math.floor(p.meter / 100);
    p.meter = Math.min(p.maxMeter, p.meter + amount);
    var nextCards = Math.floor(p.meter / 100);
    if (nextCards > prevCards && nextCards === 5) {
      spawnFloatText(p.x, p.y - 76, '五牌满格！SUPER READY', '#f5b82e', 1.05);
    }
  }

  function applyBossDamage(amount, hitX, hitY, isHeavy) {
    if (!state || state.gameState !== 'PLAYING') return;
    var b = state.boss;
    if (!b || b.hp <= 0) return;

    b.hp = Math.max(0, b.hp - amount);
    state.stats.damageDealt += amount;
    b.hitFlash = Math.max(b.hitFlash || 0, isHeavy ? 0.13 : 0.07);

    if (typeof hitX === 'number' && typeof hitY === 'number') {
      spawnParticles(hitX, hitY, isHeavy ? '#f5b82e' : '#38bdf8', isHeavy ? 12 : 4, isHeavy ? 300 : 190, 0.2);
    }

    if (b.hp <= 0) {
      enterKnockout();
      return;
    }

    var C = getConst();
    var ratio = b.hp / b.maxHp;
    if (state.phase === 1 && ratio <= C.PHASE_P2_RATIO) {
      triggerPhaseChange(2);
    } else if (state.phase < 3 && ratio <= C.PHASE_P3_RATIO) {
      triggerPhaseChange(3);
    }
  }

  // Player hurtbox & CupheadHero coordinate adapters
  function getPlayerHurtbox() {
    var p = state.player;
    if (p.ducking) {
      return { cx: p.x, cy: p.y - 22, r: 13 };
    }
    return { cx: p.x, cy: p.y - 44, r: 16 };
  }

  function getHeroMuzzlePos(p) {
    if (SGB.CupheadHero && typeof SGB.CupheadHero.getMuzzlePos === 'function') {
      var pos = SGB.CupheadHero.getMuzzlePos(p);
      if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
        return pos;
      }
    }
    var originY = p.ducking ? (p.y - 26) : (p.y - 48);
    return {
      x: p.x + p.aimX * 36,
      y: originY + p.aimY * 32
    };
  }

  function getHeroSuperOrigin(p) {
    if (SGB.CupheadHero && typeof SGB.CupheadHero.getSuperOrigin === 'function') {
      var pos = SGB.CupheadHero.getSuperOrigin(p);
      if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
        return pos;
      }
    }
    var dir = p.facing || 1;
    return {
      x: p.x + dir * 32,
      y: p.y - 60
    };
  }

  function getBossHurtboxSafe() {
    var b = state.boss;
    if (!b) return { cx: 960, cy: 500, r: 80 };
    if (SGB.BossSystem && typeof SGB.BossSystem.getBossHurtbox === 'function') {
      return SGB.BossSystem.getBossHurtbox(b);
    }
    return {
      cx: b.x,
      cy: b.y - b.size * 0.46,
      r: b.size * 0.35
    };
  }

  function isBossBodyDangerousSafe() {
    var b = state.boss;
    if (!b) return false;
    if (SGB.BossSystem && typeof SGB.BossSystem.isBossBodyDangerous === 'function') {
      return !!SGB.BossSystem.isBossBodyDangerous(b);
    }
    return (
      b.state === 'FALLING' ||
      b.state === 'SMASH' ||
      b.state === 'ROLLING' ||
      b.state === 'LAND'
    );
  }

  function hurtPlayer(cause) {
    if (!state || state.gameState !== 'PLAYING') return;
    var p = state.player;
    if (p.invuln > 0 || p.dashTime > 0 || p.superTimer > 0) return;

    p.hp = Math.max(0, p.hp - 1);
    p.invuln = INVULN_AFTER_HIT;
    p.hurtTimer = 0.45;
    p.hurtAnim = 0.45;
    p.parryTimer = 0;
    p.scaleX = 1.28;
    p.scaleY = 0.72;
    state.stats.hitsTaken += 1;
    state.lastDamageCause = cause || ('phase' + state.phase);

    // Small defensive knockback upward
    p.vy = Math.min(p.vy, -320);

    playSfx('playerHit');
    triggerHaptic(30);
    addShake(11, 0.28);
    state.hitstop = HITSTOP_HURT;
    state.hitstopReason = 'hurt';
    state.screenFlash = 0.14;
    state.screenFlashColor = '#fecaca';
    spawnParticles(p.x, p.y - 46, '#dc2626', 18, 320, 0.35);
    spawnFloatText(p.x, p.y - 102, '-1 HP', '#dc2626', 1.1);

    if (p.hp <= 0) {
      enterDying();
    }
  }

  function tryGraze(px, py) {
    var p = state.player;
    if (p.grazeCd > 0 || p.invuln > 0) return;
    p.grazeCd = GRAZE_COOLDOWN;
    state.stats.grazes += 1;
    addMeter(GRAZE_METER);
    playSfx('graze');
    spawnParticles(px, py, '#f6ead4', 6, 150, 0.2);
    spawnFloatText(px, py - 42, 'GRAZE +18', '#f6ead4', 0.88);
  }

  // EX Mega Blast & Super Art I
  function triggerExOrSuper() {
    var p = state.player;
    var b = state.boss;
    if (p.superTimer > 0 || p.exPoseTimer > 0 || p.dashTime > 0) return;

    // SUPER ART I (5 full cards)
    if (p.meter >= 500) {
      p.meter = 0;
      state.stats.superUsed += 5;
      p.superTimer = SUPER_FLASH_DURATION + SUPER_BEAM_DURATION;
      p.invuln = Math.max(p.invuln, p.superTimer + 0.25);
      p.parryTimer = 0;
      p.ducking = false;

      var dir = (b && b.x < p.x) ? -1 : 1;
      p.facing = dir;
      p.aimX = dir;
      p.aimY = 0;
      p.aimAngle = dir > 0 ? 0 : Math.PI;
      p.vx = 0;
      p.vy = 0;

      var superOrigin = getHeroSuperOrigin(p);
      state.superBeam = {
        active: false,
        x: superOrigin.x,
        y: superOrigin.y,
        dir: dir,
        timer: 0,
        duration: SUPER_BEAM_DURATION,
        flashTimer: SUPER_FLASH_DURATION,
        height: 104,
        halfHeight: 52,
        hitX: undefined,
        hitY: undefined,
        damageTick: 0,
        totalDealt: 0,
        targetDamage: SUPER_TOTAL_DAMAGE
      };

      state.screenFlash = 0.16;
      state.screenFlashColor = '#e0f2fe';
      addShake(11, 0.36);
      spawnParticles(superOrigin.x, superOrigin.y, '#38bdf8', 22, 340, 0.2);
      spawnFloatText(p.x, p.y - 108, 'SUPER ART!', '#f5b82e', 1.25);
      playSfx('superBeam');
      triggerHaptic(22);
      return;
    }

    // EX MEGA BLAST (>= 1 card)
    if (p.meter >= 100) {
      p.meter = Math.max(0, p.meter - 100);
      state.stats.exUsed += 1;
      p.exPoseTimer = EX_POSE_DURATION;
      p.parryTimer = 0;

      if (!p.onGround) {
        p.vy = Math.min(p.vy, 40) * 0.2;
      }

      var ax = p.aimX;
      var ay = p.aimY;
      if (ax === 0 && ay === 0) {
        ax = p.facing;
        ay = 0;
      }
      var angle = Math.atan2(ay, ax);
      var exOrigin = getHeroMuzzlePos(p);
      var bx = exOrigin.x;
      var by = exOrigin.y;

      p.vx = -ax * 130;
      p.muzzleFlash = 0.12;
      p.shotRecoil = 1;
      p.muzzleIdx = (p.muzzleIdx + 1) % 3;
      p.scaleX = 0.82;
      p.scaleY = 1.2;

      state.bullets.push({
        x: bx,
        y: by,
        vx: ax * EX_SPEED,
        vy: ay * EX_SPEED,
        r: 28,
        kind: 'ex',
        damage: EX_HIT_DAMAGE,
        life: 1.9,
        maxLife: 1.9,
        rot: angle,
        angle: angle,
        hitsLeft: EX_MAX_HITS,
        hitCd: 0
      });

      addShake(5, 0.14);
      spawnSmoke(bx, by, 5);
      spawnFloatText(p.x, p.y - 104, 'EX BLAST!', '#38bdf8', 1.05);
      playSfx('exShot');
      triggerHaptic(22);
    }
  }

  // Parry Slap overlap check against ALL parryable targets
  function checkParrySlap() {
    if (!state || state.gameState !== 'PLAYING') return false;
    var p = state.player;
    if (p.parryTimer <= 0) return false;

    var px = p.x;
    var py = p.y - 44;
    var hitTarget = null;
    var hitX = px;
    var hitY = py;
    var i;

    // 1. Pink Parry Objects (floating stars / bonus orbs)
    for (i = 0; i < state.parryObjects.length; i++) {
      var obj = state.parryObjects[i];
      if (!obj || !obj.parryable || obj.parried) continue;
      var rObj = (obj.r || 18) + PARRY_RADIUS_BONUS;
      if (hypot(px - obj.x, py - obj.y) <= rObj) {
        obj.parried = true;
        hitTarget = obj;
        hitX = obj.x;
        hitY = obj.y;
        break;
      }
    }

    // 2. Pink Parryable Projectiles (barrage balls)
    if (!hitTarget) {
      for (i = 0; i < state.projectiles.length; i++) {
        var pr = state.projectiles[i];
        if (!pr || !pr.parryable || pr.parried) continue;
        if ((pr.warnTime || 0) > 0) continue;
        var rPr = (pr.r || 22) + PARRY_RADIUS_BONUS;
        if (hypot(px - pr.x, py - pr.y) <= rPr) {
          pr.parried = true;
          hitTarget = pr;
          hitX = pr.x;
          hitY = pr.y;
          break;
        }
      }
    }

    // 3. Pink Parryable Shockwaves
    if (!hitTarget) {
      for (i = 0; i < state.shockwaves.length; i++) {
        var sw = state.shockwaves[i];
        if (!sw || !sw.parryable || sw.parried) continue;
        var halfW = (sw.w || 46) * 0.5 + PARRY_RADIUS_BONUS;
        var topY = sw.y - (sw.h || 52) - PARRY_RADIUS_BONUS - 18;
        var botY = sw.y + 18;
        if (px >= sw.x - halfW && px <= sw.x + halfW && py >= topY && py <= botY) {
          sw.parried = true;
          hitTarget = sw;
          hitX = sw.x;
          hitY = sw.y - (sw.h || 52) * 0.5;
          break;
        }
      }
    }

    if (!hitTarget) return false;

    // Successful Cuphead Parry!
    p.parryTimer = 0;
    p.parryUsed = false; // Enables multi-parry chains
    p.airDashUsed = false; // Resets air dash
    p.parryFlash = 0.35;
    p.parryBurstTimer = 0.24;
    p.parryBurstX = hitX;
    p.parryBurstY = hitY;
    p.jumpBuffer = 0;
    p.vy = PARRY_BOUNCE_VEL;
    p.scaleX = 0.78;
    p.scaleY = 1.28;

    state.stats.parries += 1;
    addMeter(100);
    state.hitstop = HITSTOP_PARRY;
    state.hitstopReason = 'parry';
    addShake(6, 0.14);
    spawnParticles(hitX, hitY, '#ff5ea8', 18, 340, 0.35);
    spawnParticles(hitX, hitY, '#ffd6ea', 8, 220, 0.25);
    spawnFloatText(px, p.y - 104, 'PARRY!', '#ff5ea8', 1.15);
    playSfx('parry');
    triggerHaptic(16);
    return true;
  }

  // Real-time mobile pink parry cue detector
  function hasNearbyParryTarget() {
    if (!state || state.gameState !== 'PLAYING') return false;
    var p = state.player;
    if (!p || p.dashTime > 0 || p.superTimer > 0) return false;
    if (!p.onGround && p.parryUsed && p.parryTimer <= 0) return false;

    var px = p.x;
    var py = p.y - 44;
    var i;

    for (i = 0; i < state.parryObjects.length; i++) {
      var obj = state.parryObjects[i];
      if (!obj || !obj.parryable || obj.parried) continue;
      if (hypot(px - obj.x, py - obj.y) <= PARRY_CUE_RADIUS) return true;
    }

    for (i = 0; i < state.projectiles.length; i++) {
      var pr = state.projectiles[i];
      if (!pr || !pr.parryable || pr.parried || (pr.warnTime || 0) > 0) continue;
      if (hypot(px - pr.x, py - pr.y) <= PARRY_CUE_RADIUS) return true;
    }

    for (i = 0; i < state.shockwaves.length; i++) {
      var sw = state.shockwaves[i];
      if (!sw || !sw.parryable || sw.parried) continue;
      var swCy = sw.y - (sw.h || 46) * 0.5;
      if (hypot(px - sw.x, py - swCy) <= PARRY_CUE_RADIUS) return true;
    }

    return false;
  }

  // Compute closest authentic Cuphead 8-way direction toward BOSS hurtbox
  function computeSmartAimVector(p, bossBox) {
    var dx = bossBox.cx - p.x;
    var dy = bossBox.cy - (p.y - 46);
    var dirToBoss = dx >= 0 ? 1 : -1;

    if (dy < -36 && Math.abs(dx) < Math.abs(dy) * 0.42) {
      return { aimX: 0, aimY: -1, facing: dirToBoss };
    }
    if (dy < -24 && Math.abs(dy) >= Math.abs(dx) * 0.36) {
      return { aimX: dirToBoss * Math.SQRT1_2, aimY: -Math.SQRT1_2, facing: dirToBoss };
    }
    if (!p.onGround && dy > 44 && Math.abs(dx) < dy * 0.42) {
      return { aimX: 0, aimY: 1, facing: dirToBoss };
    }
    if (!p.onGround && dy > 32 && dy >= Math.abs(dx) * 0.36) {
      return { aimX: dirToBoss * Math.SQRT1_2, aimY: Math.SQRT1_2, facing: dirToBoss };
    }
    return { aimX: dirToBoss, aimY: 0, facing: dirToBoss };
  }

  // Player Physics, Controls & Shooting Update
  function updatePlayer(dt) {
    var C = getConst();
    var p = state.player;
    // Re-evaluate live virtual thumbstick sectors when airborne/ground state changes
    if (joy.pointerId !== null) {
      applyJoystickRaw(joy.rawDx, joy.rawDy);
    }
    var left = isLeftHeld();
    var right = isRightHeld();
    var up = isUpHeld();
    var down = isDownHeld();
    var moveX = (right ? 1 : 0) - (left ? 1 : 0);

    // Decay timers
    if (p.coyoteTimer > 0) p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    if (p.jumpBuffer > 0) p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
    if (p.dashBuffer > 0) p.dashBuffer = Math.max(0, p.dashBuffer - dt);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.dashExitTimer > 0) p.dashExitTimer = Math.max(0, p.dashExitTimer - dt);
    if (p.parryTimer > 0) p.parryTimer = Math.max(0, p.parryTimer - dt);
    if (p.parryFlash > 0) p.parryFlash = Math.max(0, p.parryFlash - dt);
    if (p.parryBurstTimer > 0) p.parryBurstTimer = Math.max(0, p.parryBurstTimer - dt);
    if (p.shootCd > 0) p.shootCd = Math.max(0, p.shootCd - dt);
    if (p.shotRecoil > 0) p.shotRecoil = Math.max(0, p.shotRecoil - dt * 9);
    if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    if (p.landTimer > 0) p.landTimer = Math.max(0, p.landTimer - dt);
    if (p.exPoseTimer > 0) p.exPoseTimer = Math.max(0, p.exPoseTimer - dt);
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.hurtAnim > 0) p.hurtAnim = Math.max(0, p.hurtAnim - dt);
    if (p.grazeCd > 0) p.grazeCd = Math.max(0, p.grazeCd - dt);
    p.shooting = false;

    // Relax squash & stretch smoothly back to 1 and fade smoke-dash trails
    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);
    p.squashX = p.scaleX;
    p.squashY = p.scaleY;

    if (p.trails && p.trails.length > 0) {
      for (var ti = p.trails.length - 1; ti >= 0; ti--) {
        p.trails[ti].alpha -= dt * 4.5;
        if (p.trails[ti].alpha <= 0) {
          p.trails.splice(ti, 1);
        }
      }
    }

    // Lock movement while firing Super Art I
    if (p.superTimer > 0) {
      p.superTimer = Math.max(0, p.superTimer - dt);
      p.vx = 0;
      p.vy = 0;
      p.ducking = false;
      return;
    }

    if (moveX !== 0 && p.dashTime <= 0) {
      p.facing = moveX;
    }

    // Trigger Smoke Bomb Dash from buffer
    if (
      p.dashBuffer > 0 &&
      p.dashCd <= 0 &&
      p.dashTime <= 0 &&
      (p.onGround || !p.airDashUsed)
    ) {
      p.dashTime = DASH_DURATION;
      p.dashCd = DASH_COOLDOWN;
      p.dashBuffer = 0;
      p.parryTimer = 0;
      p.ducking = false;
      p.dashDir = (moveX !== 0) ? moveX : p.facing;
      p.facing = p.dashDir;
      if (!p.onGround) {
        p.airDashUsed = true;
      }
      p.vy = 0;
      p.vx = p.dashDir * DASH_SPEED;
      spawnSmoke(p.x, p.y - 44, 8);
      playSfx('smokeDash');
    }

    // Active Dash motion
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = p.dashDir * DASH_SPEED;
      p.vy = 0;
      p.x += p.vx * dt;
      p.x = clamp(p.x, PLAYER_MIN_X, C.CANVAS_W - PLAYER_MIN_X);
      if (p.trails) {
        p.trails.push({ x: p.x, y: p.y, alpha: 0.72 });
        if (p.trails.length > 7) p.trails.shift();
      }
      if (p.dashTime <= 0) {
        p.dashTime = 0;
        p.dashExitTimer = 0.18;
        p.vx *= 0.35;
        spawnSmoke(p.x, p.y - 44, 7);
      }
      return;
    }

    // Ducking on ground
    p.ducking = !!(p.onGround && down && p.exPoseTimer <= 0);

    // Horizontal motion
    if (p.exPoseTimer > 0) {
      p.vx *= Math.pow(0.08, dt);
    } else if (p.ducking) {
      p.vx = 0;
    } else {
      p.vx = moveX * PLAYER_SPEED;
    }

    // Variable-height jump using coyote time + jump input buffer
    if (p.jumpBuffer > 0 && (p.onGround || p.coyoteTimer > 0)) {
      p.vy = JUMP_VEL;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBuffer = 0;
      p.ducking = false;
      p.parryUsed = false;
      p.scaleX = 0.8;
      p.scaleY = 1.25;
      p.airTime = 0;
      p.jumpSpin = 0;
      if (!isJumpHeld()) {
        p.vy *= JUMP_CUT_MULT;
      }
      spawnHeelDust(p.x, C.GROUND_Y, 3, 0);
      playSfx('jump');
    }

    // Vertical physics
    if (!p.onGround) {
      var grav = (p.exPoseTimer > 0) ? (PLAYER_GRAVITY * 0.25) : PLAYER_GRAVITY;
      p.vy = Math.min(MAX_FALL_SPEED, p.vy + grav * dt);
    }

    p.x += p.vx * dt;
    // Gentle, readable horizontal pull during GRAVITY_WELL_RING vortex charge
    // (clamped well below PLAYER_SPEED so player can always run away, jump, or Smoke-Dash)
    if (state.gameState === 'PLAYING' && state.vortex && state.vortex.active) {
      var vDx = state.vortex.x - p.x;
      if (Math.abs(vDx) > 18) {
        var vIntensity = clamp(state.vortex.intensity || 0, 0, 1);
        var vBasePull = state.vortex.pullStrength || 175;
        var vSpeed = clamp(vBasePull * (0.45 + 0.55 * vIntensity), 0, 185);
        if (p.ducking) vSpeed *= 0.45;
        var vSign = vDx > 0 ? 1 : -1;
        p.x += vSign * vSpeed * dt;
      }
    }
    p.y += p.vy * dt;
    p.x = clamp(p.x, PLAYER_MIN_X, C.CANVAS_W - PLAYER_MIN_X);

    // Ground landing & airborne somersault spin
    if (p.y >= C.GROUND_Y) {
      var wasAir = !p.onGround;
      p.y = C.GROUND_Y;
      p.vy = 0;
      p.onGround = true;
      p.coyoteTimer = COYOTE_TIME;
      p.airDashUsed = false;
      p.parryUsed = false;
      p.parryTimer = 0;
      p.jumpSpin = 0;
      p.airTime = 0;
      if (wasAir) {
        p.scaleX = 1.24;
        p.scaleY = 0.78;
        p.landTimer = 0.16;
        spawnHeelDust(p.x, C.GROUND_Y, 4, 0);
      }
    } else {
      p.onGround = false;
      p.airTime += dt;
      if (p.superTimer <= 0 && p.exPoseTimer <= 0) {
        p.jumpSpin += p.facing * dt * 13;
      }
    }

    // Run cycle animation & heel dust puffs
    if (p.onGround && Math.abs(p.vx) > 20) {
      p.runCycle += dt * 15;
      p.runPhase = p.runCycle;
      p.runDustTimer -= dt;
      if (p.runDustTimer <= 0) {
        p.runDustTimer = 0.14;
        spawnHeelDust(p.x - p.facing * 14, C.GROUND_Y, 1, p.facing);
      }
    } else {
      p.runCycle = 0;
      p.runPhase = 0;
      p.runDustTimer = 0.04;
    }

    // 8-Way Cuphead Aim Vector (Smart 8-Way Boss Lock vs Classic Directional)
    var useSmart = !!(
      state.smartAim &&
      state.gameState === 'PLAYING' &&
      state.boss &&
      state.boss.hp > 0
    );

    if (p.ducking) {
      if (useSmart) {
        var duckBoss = getBossHurtboxSafe();
        var duckDir = duckBoss.cx >= p.x ? 1 : -1;
        p.facing = duckDir;
      }
      p.aimX = p.facing;
      p.aimY = 0;
    } else if (up && moveX !== 0) {
      p.aimX = moveX * Math.SQRT1_2;
      p.aimY = -Math.SQRT1_2;
    } else if (up) {
      p.aimX = 0;
      p.aimY = -1;
    } else if (useSmart) {
      var smartTarget = getBossHurtboxSafe();
      var smartVec = computeSmartAimVector(p, smartTarget);
      p.aimX = smartVec.aimX;
      p.aimY = smartVec.aimY;
      p.facing = smartVec.facing;
    } else if (!p.onGround && down && moveX !== 0) {
      p.aimX = moveX * Math.SQRT1_2;
      p.aimY = Math.SQRT1_2;
    } else if (!p.onGround && down) {
      p.aimX = 0;
      p.aimY = 1;
    } else {
      p.aimX = p.facing;
      p.aimY = 0;
    }
    p.aimAngle = Math.atan2(p.aimY, p.aimX);

    // Active Parry Slap check
    if (p.parryTimer > 0) {
      checkParrySlap();
    }

    // Peashooter Firing (Auto-Fire or Manual Shoot; hold auto-fire during INTRO pants-hike salute)
    var inIntroHike = (state.gameState === 'INTRO' && Math.abs(p.vx) <= 22 && p.onGround);
    var wantShoot = (!inIntroHike && state.autoFire) || keys.shoot;
    var canShoot = (
      wantShoot &&
      p.dashTime <= 0 &&
      p.parryTimer <= 0 &&
      p.exPoseTimer <= 0.08
    );
    p.shooting = canShoot;
    if (canShoot && p.shootCd <= 0) {
      p.shootCd = FIRE_INTERVAL;
      p.muzzleFlash = 0.065;
      p.shotRecoil = 1;
      p.muzzleIdx = (p.muzzleIdx + 1) % 3;
      peaSpreadSign = -peaSpreadSign;

      var muzzle = getHeroMuzzlePos(p);
      var perpX = -p.aimY * peaSpreadSign * 2.5;
      var perpY = p.aimX * peaSpreadSign * 2.5;
      var bx = muzzle.x + perpX;
      var by = muzzle.y + perpY;

      state.bullets.push({
        x: bx,
        y: by,
        vx: p.aimX * PEA_SPEED,
        vy: p.aimY * PEA_SPEED,
        r: 9,
        kind: 'pea',
        damage: PEA_DAMAGE,
        life: 1.4,
        maxLife: 1.4,
        rot: p.aimAngle,
        angle: p.aimAngle,
        hitsLeft: 1,
        hitCd: 0
      });

      playSfx('peashoot');
    }
  }

  // Player Bullets & Super Art I Beam Update
  function updateBulletsAndSuper(dt) {
    var C = getConst();
    var bossBox = getBossHurtboxSafe();
    var i;

    for (i = state.bullets.length - 1; i >= 0; i--) {
      var b = state.bullets[i];
      b.life -= dt;
      if (b.hitCd > 0) b.hitCd -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'ex') {
        b.rot += dt * 11;
      }

      var offscreen = (
        b.life <= 0 ||
        b.x < -80 || b.x > C.CANVAS_W + 80 ||
        b.y < -80 || b.y > C.CANVAS_H + 80
      );
      if (offscreen) {
        state.bullets.splice(i, 1);
        continue;
      }

      // Boss hit detection only in PLAYING state
      if (state.gameState === 'PLAYING' && state.boss && state.boss.hp > 0 && b.hitCd <= 0) {
        var dist = hypot(b.x - bossBox.cx, b.y - bossBox.cy);
        if (dist <= b.r + bossBox.r) {
          if (b.kind === 'pea') {
            addMeter(PEA_METER);
            applyBossDamage(b.damage, b.x, b.y, false);
            playSfx('hitBoss');
            state.bullets.splice(i, 1);
            continue;
          } else if (b.kind === 'ex') {
            var isFirstHit = (b.hitsLeft === EX_MAX_HITS);
            b.hitsLeft -= 1;
            b.hitCd = EX_HIT_INTERVAL;
            // Slow EX blast while drilling through boss so multi-hit connects reliably
            b.vx *= 0.45;
            b.vy *= 0.45;
            applyBossDamage(b.damage, b.x, b.y, true);
            playSfx('hitBoss');
            if (isFirstHit) {
              state.hitstop = Math.max(state.hitstop, HITSTOP_EX);
              state.hitstopReason = 'ex';
              addShake(7, 0.16);
            }
            if (b.hitsLeft <= 0) {
              spawnSmoke(b.x, b.y, 6);
              state.bullets.splice(i, 1);
              continue;
            }
          }
        }
      }
    }

    // Super Art I continuous horizontal energy beam
    var beam = state.superBeam;
    if (beam) {
      if (beam.flashTimer > 0) {
        beam.flashTimer = Math.max(0, beam.flashTimer - dt);
        beam.active = false;
        return;
      }

      beam.active = true;
      beam.timer += dt;
      var curSuperOrigin = getHeroSuperOrigin(state.player);
      beam.x = curSuperOrigin.x;
      beam.y = curSuperOrigin.y;
      beam.hitX = undefined;
      beam.hitY = undefined;

      if (state.gameState === 'PLAYING' && state.boss && state.boss.hp > 0) {
        var inX = (beam.dir > 0 && bossBox.cx + bossBox.r >= beam.x) ||
                  (beam.dir < 0 && bossBox.cx - bossBox.r <= beam.x);
        var inY = Math.abs(bossBox.cy - beam.y) <= (beam.halfHeight + bossBox.r);

        if (inX && inY) {
          beam.hitX = bossBox.cx;
          beam.hitY = beam.y;
          beam.damageTick -= dt;
          if (beam.damageTick <= 0 && beam.totalDealt < beam.targetDamage) {
            beam.damageTick = SUPER_TICK_INTERVAL;
            var ticksTotal = Math.max(1, Math.floor(beam.duration / SUPER_TICK_INTERVAL));
            var chunk = Math.min(
              beam.targetDamage - beam.totalDealt,
              beam.targetDamage / ticksTotal
            );
            beam.totalDealt += chunk;
            applyBossDamage(
              chunk,
              bossBox.cx - beam.dir * bossBox.r * 0.5,
              beam.y + (Math.random() - 0.5) * 44,
              true
            );
            addShake(5.5, 0.1);
            playSfx('hitBoss');
          }
        }

        // Vaporize enemy non-parryable projectiles caught inside the Super beam
        for (i = state.projectiles.length - 1; i >= 0; i--) {
          var pr = state.projectiles[i];
          if (!pr || pr.parryable || (pr.warnTime || 0) > 0) continue;
          var prInX = (beam.dir > 0 && pr.x >= beam.x) || (beam.dir < 0 && pr.x <= beam.x);
          if (prInX && Math.abs(pr.y - beam.y) <= beam.halfHeight + (pr.r || 18)) {
            spawnParticles(pr.x, pr.y, '#38bdf8', 6, 180, 0.1);
            state.projectiles.splice(i, 1);
          }
        }
      }

      if (beam.timer >= beam.duration) {
        beam.active = false;
        state.superBeam = null;
      }
    }
  }

  // Advance physics & lifetimes for all boss-spawned hazards and orbs
  function updateHazards(dt) {
    var C = getConst();
    var i;

    // 1. Ground shockwaves
    for (i = state.shockwaves.length - 1; i >= 0; i--) {
      var sw = state.shockwaves[i];
      if (!sw || sw.parried) {
        state.shockwaves.splice(i, 1);
        continue;
      }
      sw.x += (sw.vx || 0) * dt;
      sw.life -= dt;
      if (sw.life <= 0 || sw.x < -120 || sw.x > C.CANVAS_W + 120) {
        state.shockwaves.splice(i, 1);
      }
    }

    // 2. Barrage projectiles (countdown warnTime telegraph, then fall)
    for (i = state.projectiles.length - 1; i >= 0; i--) {
      var pr = state.projectiles[i];
      if (!pr || pr.parried) {
        state.projectiles.splice(i, 1);
        continue;
      }
      if (pr.warnTime > 0) {
        pr.warnTime = Math.max(0, pr.warnTime - dt);
        continue;
      }
      pr.x += (pr.vx || 0) * dt;
      pr.y += (pr.vy || 0) * dt;
      pr.rot = (pr.rot || 0) + dt * (pr.parryable ? 6.5 : 8.5);
      pr.life -= dt;

      var prR = pr.r || 30;
      if (pr.y >= C.GROUND_Y - prR * 0.45) {
        spawnParticles(pr.x, C.GROUND_Y - 4, pr.parryable ? '#ff5ea8' : '#f59e0b', 6, 180, 0.4);
        state.projectiles.splice(i, 1);
        continue;
      }
      if (pr.life <= 0 || pr.y > C.GROUND_Y + 60 || pr.x < -100 || pr.x > C.CANVAS_W + 100) {
        state.projectiles.splice(i, 1);
      }
    }

    // 3. Floating / bouncing pink parry objects
    for (i = state.parryObjects.length - 1; i >= 0; i--) {
      var po = state.parryObjects[i];
      if (!po || po.parried) {
        state.parryObjects.splice(i, 1);
        continue;
      }
      po.life -= dt;
      po.rot = (po.rot || 0) + dt * 4.5;
      po.x += (po.vx || 0) * dt;

      var poR = po.r || 22;
      if (po.gravity) {
        po.vy = (po.vy || 0) + po.gravity * dt;
        po.y += po.vy * dt;
        var bounceFloor = C.GROUND_Y - poR - 22;
        if (po.y >= bounceFloor) {
          po.y = bounceFloor;
          po.vy = -Math.max(240, Math.abs(po.vy) * 0.72);
        }
      } else {
        po.y += Math.sin(state.elapsed * 4.8 + i * 1.7) * 26 * dt;
        if (po.x < 90 && po.vx < 0) po.vx = -po.vx;
        if (po.x > C.CANVAS_W - 90 && po.vx > 0) po.vx = -po.vx;
      }

      if (po.life <= 0 || po.x < -90 || po.x > C.CANVAS_W + 90) {
        state.parryObjects.splice(i, 1);
      }
    }

    // 4. Glasses lasers (warning ray -> sweeping fire beam)
    for (i = state.lasers.length - 1; i >= 0; i--) {
      var ls = state.lasers[i];
      if (!ls) {
        state.lasers.splice(i, 1);
        continue;
      }
      ls.timer += dt;
      if (ls.timer >= ls.warnDur) {
        var sweepProg = clamp((ls.timer - ls.warnDur) / Math.max(0.01, ls.fireDur), 0, 1);
        ls.curAngle = ls.angle + (ls.endAngle - ls.angle) * sweepProg;
      } else {
        ls.curAngle = ls.angle;
      }
      if (ls.timer >= ls.warnDur + ls.fireDur) {
        state.lasers.splice(i, 1);
      }
    }

    // 5. Golden counter orbs (arc + floor bounce)
    for (i = state.orbs.length - 1; i >= 0; i--) {
      var orb = state.orbs[i];
      if (!orb) {
        state.orbs.splice(i, 1);
        continue;
      }
      orb.life -= dt;
      orb.vy = (orb.vy || 0) + 860 * dt;
      orb.x += (orb.vx || 0) * dt;
      orb.y += orb.vy * dt;

      var orbR = orb.r || 15;
      var floorY = C.GROUND_Y - orbR - 6;
      if (orb.y >= floorY) {
        orb.y = floorY;
        if (Math.abs(orb.vy) > 65) {
          orb.vy = -Math.abs(orb.vy) * 0.56;
        } else {
          orb.vy = 0;
        }
        orb.vx *= Math.pow(0.18, dt);
      }

      if (orb.x < 64) {
        orb.x = 64;
        orb.vx = Math.abs(orb.vx) * 0.7;
      } else if (orb.x > C.CANVAS_W - 64) {
        orb.x = C.CANVAS_W - 64;
        orb.vx = -Math.abs(orb.vx) * 0.7;
      }

      if (orb.life <= 0) {
        state.orbs.splice(i, 1);
      }
    }
  }

  // Boss AI invocation & hazard collision handling
  function updateBossAndHazards(dt) {
    var b = state.boss;
    if (!b) return;

    if (SGB.BossSystem && typeof SGB.BossSystem.updateBoss === 'function') {
      // BossSystem.updateBoss owns movement & expiry of shockwaves, projectiles,
      // lasers, parryObjects, and orbs.
      SGB.BossSystem.updateBoss(state, dt);
    } else {
      b.animTime += dt;
      updateHazards(dt);
    }

    if (b.hitFlash > 0) {
      b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    pruneParried(state.shockwaves);
    pruneParried(state.projectiles);
    pruneParried(state.parryObjects);

    // Check collisions against player (only during PLAYING)
    if (state.gameState !== 'PLAYING') return;

    var pBox = getPlayerHurtbox();
    var p = state.player;
    var bossBox = getBossHurtboxSafe();
    var i;

    // 1. Golden Counter Orbs pickup (always allowed, even during dash/invuln!)
    for (i = state.orbs.length - 1; i >= 0; i--) {
      var orb = state.orbs[i];
      if (!orb) continue;
      if (hypot(pBox.cx - orb.x, pBox.cy - orb.y) <= pBox.r + (orb.r || 18) + 14) {
        state.orbs.splice(i, 1);
        state.stats.orbsCollected += 1;
        addMeter(ORB_METER);
        playSfx('orb');
        spawnParticles(orb.x, orb.y, '#f5b82e', 14, 280, 0.3);
        spawnFloatText(orb.x, orb.y - 26, '反击球 +50', '#f5b82e', 1.0);
        applyBossDamage(ORB_BOSS_DAMAGE, bossBox.cx, bossBox.cy, true);
        if (state.gameState !== 'PLAYING') return;
      }
    }

    // If player is invulnerable / dashing / supering, skip damage checks
    if (p.invuln > 0 || p.dashTime > 0 || p.superTimer > 0) {
      return;
    }

    // 2. Boss Body Contact Damage
    if (isBossBodyDangerousSafe()) {
      var bodyDist = hypot(pBox.cx - bossBox.cx, pBox.cy - bossBox.cy);
      var hitR = pBox.r + bossBox.r * 0.86;
      if (bodyDist <= hitR) {
        var bodyCause = 'slam';
        if (
          b.skillName === 'PINBALL_RICOCHET' ||
          b.skillName === 'ROLL_BALL' ||
          b.state === 'ROLLING' ||
          b.state === 'RICOCHET_AIR'
        ) {
          bodyCause = 'roll';
        } else if (b.skillName === 'BELLY_BOUNCE_BLITZ' || b.state === 'HOP_AIR') {
          bodyCause = 'bounce';
        } else if (b.skillName === 'GRAVITY_PRESSURE_COMBO') {
          bodyCause = 'finale';
        } else if (b.skillName === 'GRAVITY_WELL_RING') {
          bodyCause = 'vortex';
        }
        hurtPlayer(bodyCause);
        return;
      } else if (bodyDist <= hitR + 30) {
        tryGraze(pBox.cx, pBox.cy);
      }
    }

    // 3. Shockwaves
    for (i = 0; i < state.shockwaves.length; i++) {
      var sw = state.shockwaves[i];
      if (!sw || sw.parried) continue;
      var swHalfW = (sw.w || 46) * 0.38;
      var swH = (sw.h || 52) * 0.78;
      var closestX = clamp(pBox.cx, sw.x - swHalfW, sw.x + swHalfW);
      var closestY = clamp(pBox.cy, sw.y - swH, sw.y);
      var swDist = hypot(pBox.cx - closestX, pBox.cy - closestY);
      if (swDist <= pBox.r) {
        var swCause = sw.cause ||
          (b.skillName === 'BELLY_BOUNCE_BLITZ' ? 'bounce' :
            (b.skillName === 'GRAVITY_PRESSURE_COMBO' ? 'finale' : 'slam'));
        hurtPlayer(swCause);
        return;
      } else if (swDist <= pBox.r + 28) {
        tryGraze(pBox.cx, pBox.cy);
      }
    }

    // 4. Unified Projectiles (ball, star, ring_orb, debris, floor_spark, prism_shard)
    for (i = 0; i < state.projectiles.length; i++) {
      var pr = state.projectiles[i];
      if (!pr || pr.parried || (pr.warnTime || 0) > 0) continue;
      var prDist = hypot(pBox.cx - pr.x, pBox.cy - pr.y);
      var prHitR = pBox.r + (pr.r || 20) * 0.84;
      if (prDist <= prHitR) {
        var prCause = pr.cause;
        if (!prCause) {
          if (pr.kind === 'ring_orb') prCause = 'vortex';
          else if (pr.kind === 'debris') prCause = 'roll';
          else if (pr.kind === 'floor_spark' || pr.kind === 'prism_shard') prCause = 'laser';
          else prCause = 'barrage';
        }
        hurtPlayer(prCause);
        return;
      } else if (prDist <= prHitR + 28) {
        tryGraze(pBox.cx, pBox.cy);
      }
    }

    // 5. Harmful Parry Objects (skip bonus harmless pink stars)
    for (i = 0; i < state.parryObjects.length; i++) {
      var po = state.parryObjects[i];
      if (!po || po.parried || po.harmless) continue;
      var poDist = hypot(pBox.cx - po.x, pBox.cy - po.y);
      if (poDist <= pBox.r + (po.r || 16) * 0.82) {
        hurtPlayer(po.cause || 'barrage');
        return;
      }
    }

    // 6. Active Floor Geysers (METEOR_SLAM P2/P3 & GRAVITY_PRESSURE_COMBO)
    if (Array.isArray(state.geysers) && state.geysers.length > 0) {
      var C = getConst();
      for (i = 0; i < state.geysers.length; i++) {
        var g = state.geysers[i];
        if (!g) continue;
        var gActive = (g.timer >= g.warnDur && g.timer < g.warnDur + g.activeDur && (g.curH || 0) > 16);
        if (!gActive) continue;
        var gHalfW = (g.w || 64) * 0.36;
        var gFloorY = (typeof g.y === 'number') ? g.y : C.GROUND_Y;
        var gTopY = gFloorY - g.curH;
        var gxClosest = clamp(pBox.cx, g.x - gHalfW, g.x + gHalfW);
        var gyClosest = clamp(pBox.cy, gTopY, gFloorY);
        var gDist = hypot(pBox.cx - gxClosest, pBox.cy - gyClosest);
        if (gDist <= pBox.r) {
          hurtPlayer(g.cause || 'geyser');
          return;
        } else if (gDist <= pBox.r + 28) {
          tryGraze(pBox.cx, pBox.cy);
        }
      }
    }

    // 6. Glasses Lasers
    for (i = 0; i < state.lasers.length; i++) {
      var ls = state.lasers[i];
      if (!ls) continue;
      var isFiring = (ls.timer >= ls.warnDur && ls.timer <= ls.warnDur + ls.fireDur);
      if (!isFiring) continue;

      var ang = (typeof ls.curAngle === 'number') ? ls.curAngle : ls.angle;
      var dx = Math.cos(ang);
      var dy = Math.sin(ang);
      var segLen = 1600;
      var proj = clamp((pBox.cx - ls.ox) * dx + (pBox.cy - ls.oy) * dy, 0, segLen);
      var lx = ls.ox + dx * proj;
      var ly = ls.oy + dy * proj;
      var lDist = hypot(pBox.cx - lx, pBox.cy - ly);
      var beamHalfW = 11;

      if (lDist <= beamHalfW + pBox.r) {
        hurtPlayer('laser');
        return;
      } else if (lDist <= beamHalfW + pBox.r + 28) {
        tryGraze(pBox.cx, pBox.cy);
      }
    }
  }

  function pruneParried(arr) {
    if (!arr) return;
    for (var i = arr.length - 1; i >= 0; i--) {
      if (arr[i] && arr[i].parried) {
        arr.splice(i, 1);
      }
    }
  }

  // VFX, Shake, Cut-in, Toast & Death Progress Updates
  function updateVfx(dt) {
    var i;

    if (state.screenFlash > 0) {
      state.screenFlash = Math.max(0, state.screenFlash - dt);
    }

    // Screen Shake
    var sk = state.shake;
    if (sk.dur > 0) {
      sk.dur = Math.max(0, sk.dur - dt);
      var factor = sk.maxDur > 0 ? (sk.dur / sk.maxDur) : 0;
      var curMag = sk.mag * factor;
      sk.x = (Math.random() * 2 - 1) * curMag;
      sk.y = (Math.random() * 2 - 1) * curMag;
    } else {
      sk.x = 0;
      sk.y = 0;
      sk.mag = 0;
    }

    // Phase Cut-In banner timer
    if (state.cutIn.active) {
      state.cutIn.timer += dt;
      if (state.cutIn.timer >= state.cutIn.duration) {
        state.cutIn.active = false;
      }
    }

    // Toast timer
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) {
        hideToast();
      }
    }

    // Particles
    for (i = state.particles.length - 1; i >= 0; i--) {
      var pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.vy += (pt.gravity || 0) * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    // Cartoon Smoke Puffs
    for (i = state.smokePuffs.length - 1; i >= 0; i--) {
      var sm = state.smokePuffs[i];
      sm.life -= dt;
      if (sm.life <= 0) {
        state.smokePuffs.splice(i, 1);
        continue;
      }
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      sm.vx *= Math.pow(0.25, dt);
      sm.vy *= Math.pow(0.35, dt);
      var t = 1 - (sm.life / sm.maxLife);
      sm.r = sm.r + (sm.maxR - sm.r) * Math.min(1, t * 0.2);
    }

    // Floating Comic Texts
    for (i = state.floatTexts.length - 1; i >= 0; i--) {
      var ft = state.floatTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.2, dt);
    }
  }

  function updateDeathProgressAnim(dt) {
    if (!deathAnim.active) return;
    deathAnim.timer += dt;
    var t = clamp(deathAnim.timer / deathAnim.duration, 0, 1);
    var eased = 1 - Math.pow(1 - t, 3);
    var cur = deathAnim.targetPct * eased;
    var pctText = cur.toFixed(1) + '%';

    if (dom.progressFill) dom.progressFill.style.width = pctText;
    if (dom.progressPlayer) dom.progressPlayer.style.left = pctText;
    if (dom.progressPct) dom.progressPct.textContent = Math.round(cur) + '%';

    if (t >= 1) {
      deathAnim.active = false;
    }
  }

  // Zero-Layout-Thrash 60FPS HUD Synchronization (diffed writes + GPU scaleX/scaleY)
  function syncHud() {
    if (!state) return;
    var p = state.player;
    var b = state.boss;

    if (dom.hpBadge) {
      if (hudCache.hp !== p.hp) {
        hudCache.hp = p.hp;
        dom.hpBadge.textContent = 'HP ' + p.hp;
      }
      var hpLow = p.hp <= 1;
      if (hudCache.hpLow !== hpLow) {
        hudCache.hpLow = hpLow;
        dom.hpBadge.classList.toggle('hp-low', hpLow);
      }
    }

    // 5-Card Playing Card EX Meter (GPU scaleY)
    var cardsFull = Math.floor(p.meter / 100);
    for (var i = 0; i < cardSlots.length; i++) {
      var fillRatio = clamp((p.meter - i * 100) / 100, 0, 1);
      var qScale = Math.round(fillRatio * 200) / 200;
      if (cardFills[i] && hudCache.cardScales[i] !== qScale) {
        hudCache.cardScales[i] = qScale;
        cardFills[i].style.transform = 'scaleY(' + qScale.toFixed(3) + ')';
      }
      var isFull = fillRatio >= 1;
      if (hudCache.cardFullFlags[i] !== isFull) {
        hudCache.cardFullFlags[i] = isFull;
        cardSlots[i].classList.toggle('full', isFull);
      }
    }

    var isSuperReady = p.meter >= 500;
    var isExReady = cardsFull >= 1 && cardsFull < 5;
    if (dom.cardsMeter && hudCache.superReady !== isSuperReady) {
      dom.cardsMeter.classList.toggle('super-ready', isSuperReady);
    }

    // EX / Super Button
    if (dom.exCardCount && hudCache.cardsFull !== cardsFull) {
      dom.exCardCount.textContent = String(cardsFull);
    }
    var exLabelText = isSuperReady ? 'SUPER' : 'EX';
    if (dom.exLabel && hudCache.exLabel !== exLabelText) {
      hudCache.exLabel = exLabelText;
      dom.exLabel.textContent = exLabelText;
    }
    if (dom.btnEx) {
      if (hudCache.exReady !== isExReady) {
        dom.btnEx.classList.toggle('ex-ready', isExReady);
      }
      if (hudCache.superReady !== isSuperReady) {
        dom.btnEx.classList.toggle('super-ready', isSuperReady);
      }
    }
    hudCache.cardsFull = cardsFull;
    hudCache.exReady = isExReady;
    hudCache.superReady = isSuperReady;

    // Dash Cooldown Ring / Progress
    if (dom.btnDash) {
      var isCooling = p.dashCd > 0;
      var cdPct = isCooling ? Math.round(clamp(p.dashCd / DASH_COOLDOWN, 0, 1) * 100) : 0;
      if (hudCache.dashCdPct !== cdPct) {
        hudCache.dashCdPct = cdPct;
        dom.btnDash.style.setProperty('--cd-pct', cdPct + '%');
      }
      if (hudCache.dashCooling !== isCooling) {
        hudCache.dashCooling = isCooling;
        dom.btnDash.classList.toggle('cooling', isCooling);
      }
    }

    // Jump / Parry pink flash + live proximity Parry Cue indicator
    state.parryCueActive = hasNearbyParryTarget();
    var pFlash = p.parryFlash > 0 || p.parryTimer > 0;
    if (dom.btnJump) {
      if (hudCache.parryFlash !== pFlash) {
        hudCache.parryFlash = pFlash;
        dom.btnJump.classList.toggle('parry-flash', pFlash);
      }
      if (hudCache.parryCue !== state.parryCueActive) {
        hudCache.parryCue = state.parryCueActive;
        dom.btnJump.classList.toggle('parry-cue', state.parryCueActive);
      }
    }
    var jLabel = state.parryCueActive ? '招架!' : '跳 / 招架';
    if (dom.jumpLabel && hudCache.jumpLabel !== jLabel) {
      hudCache.jumpLabel = jLabel;
      dom.jumpLabel.textContent = jLabel;
    }

    // Stats & Boss Bar (GPU scaleX)
    if (dom.timeVal) {
      var timeStr = state.fightTime.toFixed(1);
      if (hudCache.timeStr !== timeStr) {
        hudCache.timeStr = timeStr;
        dom.timeVal.textContent = timeStr;
      }
    }
    if (dom.parryVal && hudCache.parries !== state.stats.parries) {
      hudCache.parries = state.stats.parries;
      dom.parryVal.textContent = String(state.stats.parries);
    }
    if (dom.phaseTag && hudCache.phase !== state.phase) {
      hudCache.phase = state.phase;
      dom.phaseTag.textContent = 'PHASE ' + state.phase;
      dom.phaseTag.setAttribute('data-phase', String(state.phase));
    }
    if (dom.bossHpFill && b && b.maxHp > 0) {
      var hpRatio = clamp(b.hp / b.maxHp, 0, 1);
      var qHp = Math.round(hpRatio * 1000) / 1000;
      if (hudCache.bossHpScale !== qHp) {
        hudCache.bossHpScale = qHp;
        dom.bossHpFill.style.transform = 'scaleX(' + qHp.toFixed(3) + ')';
      }
    }
  }

  // Staged Priority Full-Asset Preloader Gate (Stage 1: 6 visuals -> Stage 2: 16 real MP3s)
  function updatePreloadUi(imgDone, imgTotal, audDone, audTotal, statusText) {
    var total = (imgTotal || 6) + (audTotal || 16);
    var done = clamp((imgDone || 0) + (audDone || 0), 0, total);
    var ratio = total > 0 ? clamp(done / total, 0, 1) : 1;
    var pct = Math.round(ratio * 100);

    if (dom.preloadText) {
      dom.preloadText.textContent = statusText || ('正在装载画面与原声素材 (' + done + '/' + total + ')');
    }
    if (dom.preloadPct) {
      dom.preloadPct.textContent = pct + '%';
    }
    if (dom.preloadBarFill) {
      dom.preloadBarFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    }
  }

  function runPreload(forceRetry) {
    if (preloadInFlight) return Promise.resolve({ ok: assetsReady });
    preloadInFlight = true;
    assetsReady = false;

    if (dom.btnStart) dom.btnStart.disabled = true;
    if (dom.startBtnText) dom.startBtnText.textContent = '资源装载中...';
    if (dom.startOverlay) dom.startOverlay.classList.remove('assets-ready');
    if (dom.preloadBox) dom.preloadBox.classList.remove('done');
    if (dom.btnRetryLoad) {
      dom.btnRetryLoad.classList.add('hidden');
      dom.btnRetryLoad.textContent = '重试加载';
    }

    var imgDone = 0;
    var imgTotal = 6;
    var audDone = 0;
    var audTotal = 16;
    updatePreloadUi(0, imgTotal, 0, audTotal);

    function handlePreloadRetry() {
      var total = (imgTotal || 6) + (audTotal || 16);
      var done = clamp(imgDone + audDone, 0, total);
      updatePreloadUi(
        imgDone,
        imgTotal,
        audDone,
        audTotal,
        '网络波动，正在自动切换线路重试 (' + done + '/' + total + ')...'
      );
    }

    // Stage 1: Load all 6 core visuals first with full bandwidth
    var pImg;
    if (SGB.Renderer && typeof SGB.Renderer.preloadAll === 'function') {
      pImg = SGB.Renderer.preloadAll(function (d, t) {
        imgDone = d;
        if (t > 0) imgTotal = t;
        updatePreloadUi(imgDone, imgTotal, audDone, audTotal);
      }, !!forceRetry, { onRetry: handlePreloadRetry });
    } else {
      imgDone = imgTotal;
      pImg = Promise.resolve({ ok: true, loaded: imgTotal, total: imgTotal, failed: [] });
    }

    return pImg.then(function (imgResRaw) {
      var imgRes = imgResRaw || { ok: true, loaded: imgTotal, total: imgTotal, failed: [] };
      imgDone = (imgRes.loaded !== undefined) ? imgRes.loaded : imgDone;
      if (imgRes.total > 0) imgTotal = imgRes.total;

      if (imgRes.ok === false) {
        preloadInFlight = false;
        assetsReady = false;
        if (dom.btnStart) dom.btnStart.disabled = true;
        if (dom.startBtnText) dom.startBtnText.textContent = '加载失败，请重试';
        if (dom.preloadText) dom.preloadText.textContent = '核心画面素材装载失败，请点击重试';
        if (dom.btnRetryLoad) {
          dom.btnRetryLoad.textContent = '重试加载';
          dom.btnRetryLoad.classList.remove('hidden');
        }
        return { ok: false, imgRes: imgRes };
      }

      // Immediately render live BOSS & hand-painted stage behind #startOverlay as soon as Stage 1 finishes
      syncCanvasResolution();
      renderFrame();

      // Stage 2: Load all 16 real acoustic MP3s via resilient pool + CDN failover + Cache API
      var audio = getAudio();
      var pAud;
      if (audio && typeof audio.preloadAll === 'function') {
        pAud = audio.preloadAll(function (d, t) {
          audDone = d;
          if (t > 0) audTotal = t;
          updatePreloadUi(imgDone, imgTotal, audDone, audTotal);
        }, !!forceRetry, { onRetry: handlePreloadRetry });
      } else {
        audDone = audTotal;
        pAud = Promise.resolve({ ok: true, loaded: audTotal, total: audTotal, failed: [] });
      }

      return pAud.then(function (audResRaw) {
        preloadInFlight = false;
        var audRes = audResRaw || { ok: true, loaded: audTotal, total: audTotal, failed: [] };
        var finalImgLoaded = (imgRes.loaded !== undefined) ? imgRes.loaded : imgDone;
        var finalAudLoaded = (audRes.loaded !== undefined) ? audRes.loaded : audDone;
        var finalTotal = (imgRes.total || imgTotal) + (audRes.total || audTotal);
        var finalLoaded = clamp(finalImgLoaded + finalAudLoaded, 0, finalTotal);
        var audMissed = (audRes.ok === false) || (Array.isArray(audRes.failed) && audRes.failed.length > 0);

        assetsReady = true;
        if (dom.startOverlay) dom.startOverlay.classList.add('assets-ready');
        if (dom.btnStart) dom.btnStart.disabled = false;
        if (dom.startBtnText) dom.startBtnText.textContent = '开始激战';

        if (audMissed) {
          updatePreloadUi(
            finalImgLoaded,
            imgRes.total || imgTotal,
            finalAudLoaded,
            audRes.total || audTotal,
            '画面已就绪，部分音效待补载 (' + finalLoaded + '/' + finalTotal + ')'
          );
          if (dom.preloadBox) dom.preloadBox.classList.remove('done');
          if (dom.btnRetryLoad) {
            dom.btnRetryLoad.textContent = '补载缺失音效';
            dom.btnRetryLoad.classList.remove('hidden');
          }
        } else {
          if (dom.preloadText) {
            dom.preloadText.textContent = '全套素材装载完毕 (' + finalLoaded + '/' + finalTotal + ')';
          }
          if (dom.preloadPct) dom.preloadPct.textContent = '100%';
          if (dom.preloadBarFill) dom.preloadBarFill.style.transform = 'scaleX(1)';
          if (dom.preloadBox) dom.preloadBox.classList.add('done');
          if (dom.btnRetryLoad) dom.btnRetryLoad.classList.add('hidden');
        }

        syncCanvasResolution();
        renderFrame();
        return { ok: true, loaded: finalLoaded, total: finalTotal, audMissed: audMissed };
      });
    }).catch(function () {
      preloadInFlight = false;
      assetsReady = false;
      if (dom.btnStart) dom.btnStart.disabled = true;
      if (dom.startBtnText) dom.startBtnText.textContent = '加载失败，请重试';
      if (dom.preloadText) dom.preloadText.textContent = '素材装载中断，请点击重试';
      if (dom.btnRetryLoad) {
        dom.btnRetryLoad.textContent = '重试加载';
        dom.btnRetryLoad.classList.remove('hidden');
      }
      return { ok: false };
    });
  }

  function syncCanvasResolution() {
    if (SGB.Renderer && typeof SGB.Renderer.syncResolution === 'function') {
      try {
        SGB.Renderer.syncResolution(dom.stage || canvas);
      } catch (e) {}
    }
    if (state && state.gameState !== 'PLAYING') {
      renderFrame();
    }
  }

  function syncRotateButtons() {
    var forced = !!(document.body && document.body.classList && document.body.classList.contains('force-landscape'));
    if (dom.btnRotate) {
      dom.btnRotate.classList.toggle('active', forced);
      dom.btnRotate.setAttribute('aria-pressed', String(forced));
    }
    if (dom.btnStartRotate) {
      dom.btnStartRotate.classList.toggle('active', forced);
      dom.btnStartRotate.setAttribute('aria-pressed', String(forced));
    }
  }

  function toggleForceLandscape() {
    playSfx('click');
    if (!document.body || !document.body.classList) return;
    var forced = document.body.classList.toggle('force-landscape');
    resetJoystick();
    syncRotateButtons();

    if (global.screen && global.screen.orientation) {
      if (forced && typeof global.screen.orientation.lock === 'function') {
        try {
          var lp = global.screen.orientation.lock('landscape');
          if (lp && typeof lp.catch === 'function') lp.catch(function () {});
        } catch (e) {}
      } else if (!forced && typeof global.screen.orientation.unlock === 'function') {
        try { global.screen.orientation.unlock(); } catch (e) {}
      }
    }

    syncCanvasResolution();
    if (typeof global.requestAnimationFrame === 'function') {
      global.requestAnimationFrame(syncCanvasResolution);
    }
  }

  function syncAudioAndAutoButtons() {
    var audio = getAudio();
    if (audio && typeof audio.isMuted === 'function') {
      mutedFlag = !!audio.isMuted();
    }
    if (dom.iconSoundOn) {
      dom.iconSoundOn.classList.toggle('hidden', mutedFlag);
      dom.iconSoundOn.style.display = mutedFlag ? 'none' : '';
    }
    if (dom.iconSoundOff) {
      dom.iconSoundOff.classList.toggle('hidden', !mutedFlag);
      dom.iconSoundOff.style.display = mutedFlag ? '' : 'none';
    }
    if (dom.btnMute) dom.btnMute.setAttribute('aria-pressed', String(mutedFlag));
    if (dom.btnPauseMute) {
      dom.btnPauseMute.textContent = mutedFlag ? '音效：关' : '音效：开';
      dom.btnPauseMute.classList.toggle('active', !mutedFlag);
    }

    var smartOn = state ? !!state.smartAim : true;
    if (dom.btnAuto) {
      dom.btnAuto.classList.toggle('active', smartOn);
      dom.btnAuto.setAttribute('aria-pressed', String(smartOn));
    }
    if (dom.autoLabel) {
      dom.autoLabel.textContent = smartOn ? '智能' : '方向';
    }
    if (dom.btnPauseAuto) {
      dom.btnPauseAuto.textContent = smartOn ? '智能瞄准：开' : '智能瞄准：关';
      dom.btnPauseAuto.classList.toggle('active', smartOn);
    }
  }

  function toggleMute() {
    var audio = getAudio();
    mutedFlag = !mutedFlag;
    if (audio && typeof audio.setMuted === 'function') {
      try {
        audio.setMuted(mutedFlag);
      } catch (e) {}
    }
    if (!mutedFlag) {
      playSfx('click');
    }
    syncAudioAndAutoButtons();
  }

  function toggleSmartAim() {
    if (!state) return;
    state.smartAim = !state.smartAim;
    state.autoFire = true;
    playSfx('click');
    syncAudioAndAutoButtons();
  }

  function toggleAutoFire() {
    toggleSmartAim();
  }

  function toggleFullscreen() {
    playSfx('click');
    var docEl = document.documentElement;
    var isFs = !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.msFullscreenElement
    );

    if (!isFs) {
      var req = docEl.requestFullscreen || docEl.webkitRequestFullscreen || docEl.msRequestFullscreen;
      if (typeof req === 'function') {
        try {
          var p = req.call(docEl);
          if (p && typeof p.then === 'function') {
            p.then(function () {
              if (global.screen && global.screen.orientation && typeof global.screen.orientation.lock === 'function') {
                global.screen.orientation.lock('landscape').catch(function () {});
              }
            }).catch(function () {});
          }
        } catch (e) {}
      }
    } else {
      var exit = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen;
      if (typeof exit === 'function') {
        try {
          var ep = exit.call(document);
          if (ep && typeof ep.catch === 'function') {
            ep.catch(function () {});
          }
        } catch (e) {}
      }
    }
  }

  // Main Simulation Step
  function step(dt) {
    if (!state) return;

    var mode = state.gameState;
    if (mode !== 'PAUSED') {
      state.elapsed += dt;
    }

    if (mode === 'START') {
      if (state.boss) {
        state.boss.anim = 'idle';
        state.boss.animTime += dt;
      }
      updateVfx(dt);
      return;
    }

    if (mode === 'PAUSED') {
      return;
    }

    if (mode === 'DYING') {
      if (state.deathGhost && state.deathGhost.active) {
        state.deathGhost.timer += dt;
      }
      if (state.boss) {
        state.boss.animTime += dt;
      }
      updateVfx(dt);
      if (!state.deathGhost || state.deathGhost.timer >= state.deathGhost.duration) {
        enterLose();
      }
      return;
    }

    if (mode === 'LOSE') {
      if (state.deathGhost && state.deathGhost.active) {
        state.deathGhost.timer += dt;
      }
      updateVfx(dt);
      updateDeathProgressAnim(dt);
      return;
    }

    if (mode === 'WIN') {
      updateVfx(dt);
      return;
    }

    if (mode === 'INTRO') {
      state.intro.timer += dt;
      var introProgress = clamp(state.intro.timer / Math.max(0.01, state.intro.duration), 0, 1);
      if (state.player) {
        state.player.introPose = introProgress;
      }
      if (state.intro.timer >= state.intro.duration * 0.52 && state.intro.stage === 1) {
        state.intro.stage = 2;
        state.intro.text = '准备... 开打！';
        state.intro.subText = 'WALLOP!';
        addShake(5, 0.14);
      }
      if (state.boss) {
        state.boss.anim = 'idle';
        state.boss.animTime += dt;
      }
      updatePlayer(dt);
      updateBulletsAndSuper(dt);
      updateVfx(dt);
      if (state.intro.timer >= state.intro.duration) {
        enterPlayingFromIntro();
      }
      syncHud();
      return;
    }

    if (mode === 'KNOCKOUT') {
      state.knockout.timer += dt;
      if (state.boss) {
        state.boss.animTime += dt;
        if (state.boss.hitFlash > 0) {
          state.boss.hitFlash = Math.max(0, state.boss.hitFlash - dt);
        }
      }
      knockoutFireworkTimer -= dt;
      if (knockoutFireworkTimer <= 0 && state.boss) {
        knockoutFireworkTimer = 0.24;
        var fx = state.boss.x + (Math.random() - 0.5) * 200;
        var fy = state.boss.y - state.boss.size * (0.25 + Math.random() * 0.55);
        var colors = ['#f5b82e', '#ff5ea8', '#38bdf8', '#f6ead4'];
        spawnParticles(fx, fy, colors[Math.floor(Math.random() * colors.length)], 14, 340, 0.35);
      }
      updateVfx(dt);
      if (state.knockout.timer >= state.knockout.duration) {
        enterWin();
      }
      return;
    }

    // PLAYING mode with Cuphead hitstop support
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
      // Keep shake & visual decay crisp during hitstop freeze
      updateVfx(dt);
      syncHud();
      return;
    }

    state.fightTime += dt;
    updatePlayer(dt);
    updateBulletsAndSuper(dt);
    if (state.gameState === 'PLAYING') {
      updateBossAndHazards(dt);
    }
    updateVfx(dt);
    syncHud();
  }

  function renderFrame() {
    if (!ctx || !state) return;
    if (SGB.Renderer && typeof SGB.Renderer.render === 'function') {
      if (SGB.Renderer.render.length <= 1) {
        SGB.Renderer.render(state);
      } else {
        SGB.Renderer.render(ctx, state);
      }
    }
  }

  function tick(ts) {
    if (!lastFrameTs) lastFrameTs = ts;
    var rawDt = (ts - lastFrameTs) / 1000;
    lastFrameTs = ts;
    var dt = clamp(rawDt, 0, 0.05);

    step(dt);
    renderFrame();

    rafId = global.requestAnimationFrame(tick);
  }

  // Event Binding
  function bindPointerButton(el, pointerSet, onDown, onUp) {
    if (!el) return;

    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      var wasEmpty = pointerSet.size === 0;
      pointerSet.add(e.pointerId);
      el.classList.add('pressed');
      if (wasEmpty && onDown) {
        onDown();
      }
    });

    function handleRelease(e) {
      if (!pointerSet.has(e.pointerId)) return;
      pointerSet.delete(e.pointerId);
      if (pointerSet.size === 0) {
        el.classList.remove('pressed');
        if (onUp) {
          onUp();
        }
      }
    }

    el.addEventListener('pointerup', handleRelease);
    el.addEventListener('pointercancel', handleRelease);
    el.addEventListener('lostpointercapture', handleRelease);
  }

  function bindTouchControls() {
    // Silky-smooth floating-origin virtual thumbstick (#joystickZone) with 90deg CSS rotate math
    if (dom.joystickZone) {
      dom.joystickZone.addEventListener('pointerdown', function (e) {
        if (joy.pointerId !== null) return;
        e.preventDefault();
        try { dom.joystickZone.setPointerCapture(e.pointerId); } catch (err) {}

        joy.pointerId = e.pointerId;
        joy.maxR = getJoystickMaxR();

        var rotated = isCssRotated();
        var zoneRect = dom.joystickZone.getBoundingClientRect();
        var refEl = dom.joystickBase || dom.joystickZone;
        var rect = refEl.getBoundingClientRect();
        var curScreenCx = rect.left + rect.width * 0.5;
        var curScreenCy = rect.top + rect.height * 0.5;
        var restScreenCx = rotated ? (curScreenCx + joy.shiftY) : (curScreenCx - joy.shiftX);
        var restScreenCy = rotated ? (curScreenCy - joy.shiftX) : (curScreenCy - joy.shiftY);

        var rawOffX = e.clientX - restScreenCx;
        var rawOffY = e.clientY - restScreenCy;
        var localOffX = rotated ? rawOffY : rawOffX;
        var localOffY = rotated ? -rawOffX : rawOffY;

        // Allow full floating centering anywhere inside #joystickZone, clamped only so the
        // visible #joystickBase ring never clips outside #joystickZone
        var zoneW = rotated ? zoneRect.height : zoneRect.width;
        var zoneH = rotated ? zoneRect.width : zoneRect.height;
        var baseW = rotated ? rect.height : rect.width;
        var baseH = rotated ? rect.width : rect.height;
        var maxShiftX = Math.max(12, (zoneW - baseW) * 0.5);
        var maxShiftY = Math.max(12, (zoneH - baseH) * 0.5);

        joy.shiftX = clamp(localOffX, -maxShiftX, maxShiftX);
        joy.shiftY = clamp(localOffY, -maxShiftY, maxShiftY);

        // Store origin in screen space matching the shifted local center
        joy.originX = rotated ? (restScreenCx - joy.shiftY) : (restScreenCx + joy.shiftX);
        joy.originY = rotated ? (restScreenCy + joy.shiftX) : (restScreenCy + joy.shiftY);

        dom.joystickZone.classList.add('active');
        if (dom.joystickBase) {
          dom.joystickBase.classList.add('active');
          dom.joystickBase.style.transform =
            'translate3d(' + joy.shiftX.toFixed(1) + 'px, ' + joy.shiftY.toFixed(1) + 'px, 0)';
        }

        var rawDx = e.clientX - joy.originX;
        var rawDy = e.clientY - joy.originY;
        var dx = rotated ? rawDy : rawDx;
        var dy = rotated ? -rawDx : rawDy;
        applyJoystickRaw(dx, dy);
      });

      dom.joystickZone.addEventListener('pointermove', function (e) {
        if (e.pointerId !== joy.pointerId) return;
        e.preventDefault();
        var rotated = isCssRotated();
        var rawDx = e.clientX - joy.originX;
        var rawDy = e.clientY - joy.originY;
        var dx = rotated ? rawDy : rawDx;
        var dy = rotated ? -rawDx : rawDy;
        applyJoystickRaw(dx, dy);
      });

      function releaseJoy(e) {
        if (e.pointerId !== joy.pointerId) return;
        resetJoystick();
      }

      dom.joystickZone.addEventListener('pointerup', releaseJoy);
      dom.joystickZone.addEventListener('pointercancel', releaseJoy);
      dom.joystickZone.addEventListener('lostpointercapture', releaseJoy);
    }

    // Legacy fallback: Continuous multi-touch sliding D-pad (if #dpadZone present)
    if (dom.dpadZone) {
      dom.dpadZone.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { dom.dpadZone.setPointerCapture(e.pointerId); } catch (err) {}
        dpadPointers.set(e.pointerId, computeDpadDirs(e.clientX, e.clientY));
        recomputeTouchDpad();
      });

      dom.dpadZone.addEventListener('pointermove', function (e) {
        if (!dpadPointers.has(e.pointerId)) return;
        e.preventDefault();
        dpadPointers.set(e.pointerId, computeDpadDirs(e.clientX, e.clientY));
        recomputeTouchDpad();
      });

      function releaseDpad(e) {
        if (!dpadPointers.has(e.pointerId)) return;
        dpadPointers.delete(e.pointerId);
        recomputeTouchDpad();
      }

      dom.dpadZone.addEventListener('pointerup', releaseDpad);
      dom.dpadZone.addEventListener('pointercancel', releaseDpad);
      dom.dpadZone.addEventListener('lostpointercapture', releaseDpad);
    }

    // Independent right-hand action buttons
    bindPointerButton(
      dom.btnJump,
      jumpPointers,
      function () {
        touch.jump = true;
        onJumpPress();
      },
      function () {
        touch.jump = false;
        onJumpRelease();
      }
    );

    bindPointerButton(dom.btnDash, dashPointers, onDashPress, null);
    bindPointerButton(dom.btnEx, exPointers, onExPress, null);

    // Prevent unwanted context menus on mobile long-press
    var touchZones = [dom.joystickZone, dom.dpadZone, dom.btnJump, dom.btnDash, dom.btnEx, dom.btnAuto];
    for (var i = 0; i < touchZones.length; i++) {
      if (touchZones[i]) {
        touchZones[i].addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });
      }
    }
  }

  function bindKeyboard() {
    global.addEventListener('keydown', function (e) {
      var code = e.code;

      if (
        code === 'ArrowLeft' || code === 'ArrowRight' ||
        code === 'ArrowUp' || code === 'ArrowDown' ||
        code === 'Space' || code === 'Tab'
      ) {
        if (state && state.gameState !== 'START') {
          e.preventDefault();
        }
      }

      if (code === 'ArrowLeft' || code === 'KeyA') {
        keys.left = true;
        syncDpadPressedVisuals();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        keys.right = true;
        syncDpadPressedVisuals();
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        keys.up = true;
        syncDpadPressedVisuals();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        keys.down = true;
        syncDpadPressedVisuals();
      } else if (code === 'KeyJ' || code === 'KeyZ') {
        keys.shoot = true;
      } else if (code === 'Space' || code === 'KeyC') {
        if (!e.repeat) {
          keys.jump = true;
          if (dom.btnJump) dom.btnJump.classList.add('pressed');
          onJumpPress();
        }
      } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyK' || code === 'KeyL') {
        if (!e.repeat) {
          onDashPress();
        }
      } else if (code === 'KeyX' || code === 'KeyU' || code === 'Enter') {
        if (!e.repeat) {
          if (state && state.gameState === 'PLAYING') {
            onExPress();
          } else if (code === 'Enter' && state && state.gameState === 'START') {
            startGame();
          }
        }
      } else if (code === 'KeyF' || code === 'Tab') {
        if (!e.repeat) {
          toggleAutoFire();
        }
      } else if (code === 'Escape' || code === 'KeyP') {
        if (!e.repeat && state) {
          if (state.gameState === 'PLAYING') pauseGame();
          else if (state.gameState === 'PAUSED') resumeGame();
        }
      } else if (code === 'KeyM') {
        if (!e.repeat) {
          toggleMute();
        }
      }
    });

    global.addEventListener('keyup', function (e) {
      var code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') {
        keys.left = false;
        syncDpadPressedVisuals();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        keys.right = false;
        syncDpadPressedVisuals();
      } else if (code === 'ArrowUp' || code === 'KeyW') {
        keys.up = false;
        syncDpadPressedVisuals();
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        keys.down = false;
        syncDpadPressedVisuals();
      } else if (code === 'KeyJ' || code === 'KeyZ') {
        keys.shoot = false;
      } else if (code === 'Space' || code === 'KeyC') {
        keys.jump = false;
        if (dom.btnJump && jumpPointers.size === 0) {
          dom.btnJump.classList.remove('pressed');
        }
        onJumpRelease();
      }
    });
  }

  function bindUiButtons() {
    // HUD buttons
    if (dom.btnRotate) dom.btnRotate.addEventListener('click', toggleForceLandscape);
    if (dom.btnStartRotate) dom.btnStartRotate.addEventListener('click', toggleForceLandscape);
    if (dom.btnFullscreen) dom.btnFullscreen.addEventListener('click', toggleFullscreen);
    if (dom.btnMute) dom.btnMute.addEventListener('click', toggleMute);
    if (dom.btnPause) {
      dom.btnPause.addEventListener('click', function () {
        if (!state) return;
        if (state.gameState === 'PLAYING') pauseGame();
        else if (state.gameState === 'PAUSED') resumeGame();
      });
    }
    if (dom.btnAuto) dom.btnAuto.addEventListener('click', toggleAutoFire);
    if (dom.btnRetryLoad) {
      dom.btnRetryLoad.addEventListener('click', function () {
        playSfx('click');
        runPreload(true);
      });
    }

    // Start overlay
    if (dom.btnDiffSimple) {
      dom.btnDiffSimple.addEventListener('click', function () {
        playSfx('click');
        setDifficulty('simple');
      });
    }
    if (dom.btnDiffRegular) {
      dom.btnDiffRegular.addEventListener('click', function () {
        playSfx('click');
        setDifficulty('regular');
      });
    }
    if (dom.btnStart) dom.btnStart.addEventListener('click', startGame);

    // Pause overlay
    if (dom.btnResume) dom.btnResume.addEventListener('click', resumeGame);
    if (dom.btnPauseRestart) dom.btnPauseRestart.addEventListener('click', startGame);
    if (dom.btnPauseMute) dom.btnPauseMute.addEventListener('click', toggleMute);
    if (dom.btnPauseAuto) dom.btnPauseAuto.addEventListener('click', toggleAutoFire);
    if (dom.btnPauseTitle) dom.btnPauseTitle.addEventListener('click', toTitle);

    // Death overlay
    if (dom.btnDeathRetry) dom.btnDeathRetry.addEventListener('click', startGame);
    if (dom.btnDeathTitle) dom.btnDeathTitle.addEventListener('click', toTitle);

    // Victory overlay
    if (dom.btnVictoryRetry) dom.btnVictoryRetry.addEventListener('click', startGame);
    if (dom.btnVictoryTitle) dom.btnVictoryTitle.addEventListener('click', toTitle);

    // Visibility and window blur safety
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        clearAllInputs();
        if (state && state.gameState === 'PLAYING') {
          pauseGame();
        }
      }
    });

    global.addEventListener('blur', function () {
      clearAllInputs();
      if (state && state.gameState === 'PLAYING') {
        pauseGame();
      }
    });

    global.addEventListener('resize', syncCanvasResolution);
    global.addEventListener('orientationchange', function () {
      resetJoystick();
      syncCanvasResolution();
      if (typeof global.requestAnimationFrame === 'function') {
        global.requestAnimationFrame(syncCanvasResolution);
      }
    });
    global.addEventListener('load', syncCanvasResolution);
  }

  function queryDom() {
    var ids = [
      'stage', 'gameCanvas', 'hpBadge', 'cardsMeter', 'timeVal', 'parryVal',
      'phaseTag', 'bossHpFill', 'skillToast',
      'btnRotate', 'btnStartRotate', 'btnFullscreen', 'btnMute', 'iconSoundOn', 'iconSoundOff', 'btnPause',
      'joystickZone', 'joystickBase', 'joystickKnob',
      'dpadZone', 'btnLeft', 'btnRight', 'btnDown', 'btnUp',
      'btnJump', 'jumpLabel', 'btnDash', 'btnEx', 'exLabel', 'exCardCount',
      'btnAuto', 'autoLabel',
      'startOverlay', 'preloadBox', 'preloadText', 'preloadPct', 'preloadBarFill', 'btnRetryLoad',
      'btnDiffSimple', 'btnDiffRegular', 'bestRecordLine', 'btnStart', 'startBtnText',
      'pauseOverlay', 'btnResume', 'btnPauseRestart', 'btnPauseMute', 'btnPauseAuto', 'btnPauseTitle',
      'deathOverlay', 'deathQuote', 'deathSub', 'progressFill', 'progressPlayer', 'progressPct',
      'btnDeathRetry', 'btnDeathTitle',
      'victoryOverlay', 'resTime', 'resHpBonus', 'resParry', 'resSuper', 'resSkill',
      'resGrade', 'resNewBest', 'btnVictoryRetry', 'btnVictoryTitle'
    ];
    for (var i = 0; i < ids.length; i++) {
      dom[ids[i]] = document.getElementById(ids[i]);
    }

    cardSlots = [];
    cardFills = [];
    if (dom.cardsMeter) {
      var slots = dom.cardsMeter.querySelectorAll('.card-slot');
      for (var j = 0; j < slots.length; j++) {
        cardSlots.push(slots[j]);
        cardFills.push(slots[j].querySelector('.card-fill'));
      }
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;

    queryDom();
    resetHudCache();
    canvas = dom.gameCanvas;
    if (canvas) {
      var C = getConst();
      if (canvas.width !== C.CANVAS_W) canvas.width = C.CANVAS_W;
      if (canvas.height !== C.CANVAS_H) canvas.height = C.CANVAS_H;
      try {
        ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
      } catch (e) {
        ctx = null;
      }
      if (!ctx) {
        try { ctx = canvas.getContext('2d', { alpha: false }); } catch (e2) { ctx = null; }
      }
      if (!ctx) {
        ctx = canvas.getContext('2d');
      }
    }

    if (SGB.Renderer && typeof SGB.Renderer.init === 'function') {
      try {
        SGB.Renderer.init(canvas, ctx);
      } catch (e) {}
    }

    state = createFreshState('regular', 'START');

    bindTouchControls();
    bindKeyboard();
    bindUiButtons();

    setDifficulty('regular');
    setVisibleOverlay('start');
    refreshBestRecordLine();
    syncAudioAndAutoButtons();
    syncRotateButtons();
    syncCanvasResolution();
    syncHud();

    // Gate #btnStart until all required images + real acoustic audio finish preloading
    runPreload(false);

    lastFrameTs = 0;
    rafId = global.requestAnimationFrame(tick);
  }

  SGB.getState = function () {
    return state;
  };

  SGB.Game = {
    init: init,
    start: startGame,
    restart: startGame,
    pause: pauseGame,
    resume: resumeGame,
    toTitle: toTitle,
    setDifficulty: setDifficulty,
    toggleMute: toggleMute,
    toggleAutoFire: toggleAutoFire,
    toggleSmartAim: toggleSmartAim,
    toggleForceLandscape: toggleForceLandscape,
    isCssRotated: isCssRotated,
    isAssetsReady: function () { return assetsReady; },
    runPreload: runPreload,
    computeJoystickDirs: computeJoystickDirs,
    triggerExOrSuper: triggerExOrSuper,
    computeGrade: computeGrade,
    getState: SGB.getState
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
