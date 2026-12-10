/*
 * Sky Gravity Boss - 100% Real-Recorded Acoustic & Foley Web Audio Engine
 * Zero electronic synthesis, zero waveform generators, zero programmatic noise.
 * Every audio asset in assets/audio/*.mp3 is trimmed/normalized from verified
 * Public Domain or CC0 real-world acoustic instrument / foley recordings via
 * Wikimedia Commons:
 *
 *  bgm_jazz.mp3       - "Blues for Mundy", United States Air Force Band Airmen of Note (Public Domain)
 *  sfx_pop.mp3        - Caneta Bate Mesa - Metralhadora - Dado (CC0)
 *  sfx_thwack.mp3     - Snare (1) Sample (CC0)
 *  sfx_parry.mp3      - Chime (1) Sample (CC0)
 *  sfx_jump.mp3       - Deep twang of loose bow string (Public Domain)
 *  sfx_boing.mp3      - "Lassus Trombone", USAF Academy Band Stellar Brass (Public Domain)
 *  sfx_whoosh.mp3     - Fuu som (CC0)
 *  sfx_steam.mp3      - Steam engine (Public Domain)
 *  sfx_slam.mp3       - 02 Taiko2 (short) (CC0)
 *  sfx_thud.mp3       - Dull thud (Public Domain)
 *  sfx_crash.mp3      - CrashCymbalSample (Public Domain)
 *  sfx_brass_hit.mp3  - "Adjutant's Call", United States Air Force Ceremonial Brass (Public Domain)
 *  sfx_brass_roar.mp3 - Original foghorn at East Brother Island Lighthouse (CC0)
 *  sfx_bell.mp3       - Bell-ring (CC0)
 *  sfx_chime.mp3      - 406243 stubb typewriter-ding-near-mono (CC0)
 *  sfx_click.mp3      - Paper Radio - Typewriters (Public Domain)
 */
(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  var AUDIO_FILES = {
    bgm_jazz: 'assets/audio/bgm_jazz.mp3',
    sfx_pop: 'assets/audio/sfx_pop.mp3',
    sfx_thwack: 'assets/audio/sfx_thwack.mp3',
    sfx_parry: 'assets/audio/sfx_parry.mp3',
    sfx_jump: 'assets/audio/sfx_jump.mp3',
    sfx_boing: 'assets/audio/sfx_boing.mp3',
    sfx_whoosh: 'assets/audio/sfx_whoosh.mp3',
    sfx_steam: 'assets/audio/sfx_steam.mp3',
    sfx_slam: 'assets/audio/sfx_slam.mp3',
    sfx_thud: 'assets/audio/sfx_thud.mp3',
    sfx_crash: 'assets/audio/sfx_crash.mp3',
    sfx_brass_hit: 'assets/audio/sfx_brass_hit.mp3',
    sfx_brass_roar: 'assets/audio/sfx_brass_roar.mp3',
    sfx_bell: 'assets/audio/sfx_bell.mp3',
    sfx_chime: 'assets/audio/sfx_chime.mp3',
    sfx_click: 'assets/audio/sfx_click.mp3'
  };

  var PHASE_RATES = { 1: 1.0, 2: 1.04, 3: 1.08 };
  var PHASE_BGM_GAINS = { 1: 0.25, 2: 0.28, 3: 0.31 };
  // Load small SFX first, large bgm_jazz.mp3 last so SFX never stall behind BGM
  var AUDIO_KEYS = [
    'sfx_click',
    'sfx_pop',
    'sfx_thwack',
    'sfx_thud',
    'sfx_jump',
    'sfx_whoosh',
    'sfx_slam',
    'sfx_boing',
    'sfx_brass_hit',
    'sfx_chime',
    'sfx_parry',
    'sfx_steam',
    'sfx_crash',
    'sfx_bell',
    'sfx_brass_roar',
    'bgm_jazz'
  ];
  var TOTAL_AUDIO_COUNT = AUDIO_KEYS.length;
  var AUDIO_CONCURRENCY = 4;
  var SFX_TIMEOUT_MS = 14000;
  var BGM_TIMEOUT_MS = 22000;
  var FETCH_RETRIES = 4;

  var ctx = null;
  var compressor = null;
  var masterGain = null;
  var bgmGain = null;
  var sfxGain = null;

  var rawBuffers = {};
  var decodedBuffers = {};
  var fetchPromises = {};
  var failedMap = {};
  var decodeInFlight = {};
  var preloadPromise = null;
  var preloadFinished = false;
  var progressListeners = [];

  var muted = false;
  var bgmWanted = false;
  var bgmPaused = false;
  var bgmPhase = 1;
  var bgmSource = null;
  var bgmOffset = 0;
  var bgmStartedAt = 0;
  var bgmActiveRate = 1.0;

  var visibilityBound = false;
  var resumeGraceUntil = 0;
  var prefetchStarted = false;

  var lastPeashootMs = 0;
  var lastHitBossMs = 0;
  var lastGrazeMs = 0;
  var lastScorchMs = 0;

  function clampPhase(phase) {
    var p = Math.round(Number(phase) || 1);
    if (p < 1) return 1;
    if (p > 3) return 3;
    return p;
  }

  function nowMs() {
    return (global.performance && global.performance.now)
      ? global.performance.now()
      : Date.now();
  }

  function safeGain(g) {
    return Math.max(0.0001, g);
  }

  function isPageHidden() {
    return typeof document !== 'undefined' && Boolean(document.hidden);
  }

  function rampGain(gainNode, target, durationSec) {
    if (!ctx || !gainNode) return;
    var t = ctx.currentTime;
    var val = safeGain(target);
    try {
      gainNode.gain.cancelScheduledValues(t);
      if (ctx.state === 'running' && durationSec > 0) {
        gainNode.gain.setValueAtTime(safeGain(gainNode.gain.value), t);
        gainNode.gain.exponentialRampToValueAtTime(val, t + durationSec);
      } else {
        gainNode.gain.setValueAtTime(val, t);
      }
    } catch (_) {
      try {
        gainNode.gain.value = target;
      } catch (_ignored) {}
    }
  }

  function canPlaySfx() {
    if (muted || !ctx) return false;
    if (ctx.state === 'running') return true;
    if (ctx.state === 'suspended' && nowMs() <= resumeGraceUntil) return true;
    return false;
  }

  function decodeRaw(key, arrayBuf) {
    if (!ctx || !arrayBuf || decodedBuffers[key] || decodeInFlight[key]) return;
    decodeInFlight[key] = true;

    // Pass a fresh copy because decodeAudioData detaches the ArrayBuffer
    var copy;
    try {
      copy = arrayBuf.slice(0);
    } catch (_) {
      decodeInFlight[key] = false;
      return;
    }

    function onDecoded(audioBuf) {
      decodeInFlight[key] = false;
      if (!audioBuf) return;
      decodedBuffers[key] = audioBuf;
      if (key === 'bgm_jazz' && bgmWanted && !bgmPaused && !muted && !isPageHidden()) {
        if (!bgmSource && ctx && (ctx.state === 'running' || nowMs() <= resumeGraceUntil)) {
          startBgmNode();
        }
      }
    }

    function onFailed() {
      decodeInFlight[key] = false;
    }

    try {
      var maybePromise = ctx.decodeAudioData(copy, onDecoded, onFailed);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(onFailed);
      }
    } catch (_) {
      onFailed();
    }
  }

  function countLoaded() {
    var n = 0;
    for (var i = 0; i < AUDIO_KEYS.length; i++) {
      var k = AUDIO_KEYS[i];
      if (rawBuffers[k] || decodedBuffers[k]) n++;
    }
    return n;
  }

  function countSettled() {
    var n = 0;
    for (var i = 0; i < AUDIO_KEYS.length; i++) {
      var k = AUDIO_KEYS[i];
      if (rawBuffers[k] || decodedBuffers[k] || failedMap[k]) n++;
    }
    return n;
  }

  function notifyProgress() {
    if (!progressListeners.length) return;
    var done = countSettled();
    for (var i = 0; i < progressListeners.length; i++) {
      try {
        progressListeners[i](done, TOTAL_AUDIO_COUNT);
      } catch (_) {}
    }
  }

  function fetchOnce(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var settled = false;
      var controller = (typeof global.AbortController === 'function')
        ? new global.AbortController()
        : null;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        if (controller) {
          try { controller.abort(); } catch (_) {}
        }
        reject(new Error('Audio fetch timeout'));
      }, timeoutMs);

      var p;
      try {
        p = controller ? global.fetch(url, { signal: controller.signal }) : global.fetch(url);
      } catch (err) {
        clearTimeout(timer);
        reject(err);
        return;
      }

      Promise.resolve(p)
        .then(function (res) {
          if (!res || !res.ok) throw new Error('HTTP ' + (res ? res.status : 0));
          return res.arrayBuffer();
        })
        .then(function (buf) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(buf);
        })
        .catch(function (err) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(err);
        });
    });
  }

  function fetchAsset(key, forceRetry, opts) {
    if (decodedBuffers[key] || rawBuffers[key]) {
      if (ctx && rawBuffers[key] && !decodedBuffers[key]) {
        decodeRaw(key, rawBuffers[key]);
      }
      return Promise.resolve(true);
    }
    if (!forceRetry && fetchPromises[key]) {
      return fetchPromises[key];
    }
    if (typeof global.fetch !== 'function') {
      failedMap[key] = true;
      notifyProgress();
      return Promise.resolve(false);
    }

    var url = AUDIO_FILES[key];
    if (!url) {
      failedMap[key] = true;
      notifyProgress();
      return Promise.resolve(false);
    }

    delete failedMap[key];
    var timeoutMs = key === 'bgm_jazz' ? BGM_TIMEOUT_MS : SFX_TIMEOUT_MS;
    var onRetry = opts && typeof opts.onRetry === 'function' ? opts.onRetry : null;
    var net = SGB.Net;
    var fetchTask;

    if (net && typeof net.fetchArrayBufferResilient === 'function') {
      fetchTask = net.fetchArrayBufferResilient(url, {
        retries: FETCH_RETRIES,
        timeoutMs: timeoutMs,
        onRetry: onRetry
      });
    } else {
      var retryUrl = url + (url.indexOf('?') === -1 ? '?retry=1' : '&retry=1');
      fetchTask = fetchOnce(url, timeoutMs).catch(function () {
        if (onRetry) {
          try { onRetry(1, retryUrl, url); } catch (_) {}
        }
        return new Promise(function (resolve) { setTimeout(resolve, 250); })
          .then(function () { return fetchOnce(retryUrl, timeoutMs); });
      });
    }

    var p = fetchTask
      .then(function (buf) {
        rawBuffers[key] = buf;
        delete failedMap[key];
        if (ctx) decodeRaw(key, buf);
        notifyProgress();
        return true;
      })
      .catch(function () {
        failedMap[key] = true;
        delete fetchPromises[key];
        notifyProgress();
        return false;
      });

    fetchPromises[key] = p;
    return p;
  }

  function buildPreloadStats() {
    var failed = [];
    for (var i = 0; i < AUDIO_KEYS.length; i++) {
      var k = AUDIO_KEYS[i];
      if (!rawBuffers[k] && !decodedBuffers[k]) {
        failed.push(k);
      }
    }
    var loaded = TOTAL_AUDIO_COUNT - failed.length;
    var ready = preloadFinished || loaded === TOTAL_AUDIO_COUNT;
    return {
      ok: failed.length === 0,
      loaded: loaded,
      total: TOTAL_AUDIO_COUNT,
      ready: ready,
      failed: failed
    };
  }

  function runPoolFallback(items, concurrency, fn) {
    var idx = 0;
    var limit = Math.max(1, Math.min(items.length, concurrency));
    function worker() {
      if (idx >= items.length) return Promise.resolve();
      var i = idx++;
      return Promise.resolve().then(function () { return fn(items[i], i); }).then(worker);
    }
    var ws = [];
    for (var w = 0; w < limit; w++) ws.push(worker());
    return Promise.all(ws);
  }

  function runPreloadAll(onProgress, forceRetry, opts) {
    prefetchStarted = true;
    var listener = (typeof onProgress === 'function') ? onProgress : null;

    if (forceRetry) {
      preloadPromise = null;
      preloadFinished = false;
      for (var r = 0; r < AUDIO_KEYS.length; r++) {
        var rk = AUDIO_KEYS[r];
        if (!rawBuffers[rk] && !decodedBuffers[rk]) {
          delete failedMap[rk];
          delete fetchPromises[rk];
        }
      }
    }

    var alreadyDone = countSettled();
    if (listener) {
      progressListeners.push(listener);
      if (alreadyDone > 0) {
        try { listener(alreadyDone, TOTAL_AUDIO_COUNT); } catch (_) {}
      }
    }

    if (preloadPromise) {
      return preloadPromise.then(function (res) {
        if (listener) {
          var idx = progressListeners.indexOf(listener);
          if (idx !== -1) progressListeners.splice(idx, 1);
          if (alreadyDone < TOTAL_AUDIO_COUNT) {
            try { listener(TOTAL_AUDIO_COUNT, TOTAL_AUDIO_COUNT); } catch (_) {}
          }
        }
        return res;
      });
    }

    var poolFn = (SGB.Net && typeof SGB.Net.runPool === 'function')
      ? SGB.Net.runPool
      : runPoolFallback;

    preloadPromise = poolFn(AUDIO_KEYS, AUDIO_CONCURRENCY, function (key) {
      return fetchAsset(key, Boolean(forceRetry), opts);
    }).then(function () {
      preloadFinished = true;
      var stats = buildPreloadStats();
      notifyProgress();
      progressListeners = [];
      return stats;
    });

    return preloadPromise;
  }

  function decodeCached() {
    if (!ctx) return;
    for (var i = 0; i < AUDIO_KEYS.length; i++) {
      var k = AUDIO_KEYS[i];
      if (!decodedBuffers[k]) {
        if (rawBuffers[k]) {
          decodeRaw(k, rawBuffers[k]);
        } else {
          fetchAsset(k, false, null);
        }
      }
    }
  }

  function stopBgmNode(saveOffset) {
    if (!bgmSource) return;
    var src = bgmSource;
    bgmSource = null;

    if (saveOffset && ctx && decodedBuffers.bgm_jazz && decodedBuffers.bgm_jazz.duration > 0) {
      var elapsed = Math.max(0, ctx.currentTime - bgmStartedAt);
      bgmOffset = (bgmOffset + elapsed * bgmActiveRate) % decodedBuffers.bgm_jazz.duration;
    }
    try {
      src.onended = null;
      src.stop();
    } catch (_) {}
    try {
      src.disconnect();
    } catch (_) {}
  }

  function startBgmNode() {
    if (!ctx || !bgmGain || !bgmWanted || bgmPaused || muted || isPageHidden()) return;
    var buf = decodedBuffers.bgm_jazz;
    if (!buf) {
      fetchAsset('bgm_jazz');
      return;
    }

    stopBgmNode(false);

    try {
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = buf.duration;

      var rate = PHASE_RATES[bgmPhase] || 1.0;
      var targetGain = PHASE_BGM_GAINS[bgmPhase] || 0.25;
      src.playbackRate.setValueAtTime(rate, ctx.currentTime);
      src.connect(bgmGain);

      var offset = bgmOffset % buf.duration;
      if (offset < 0 || !isFinite(offset)) offset = 0;

      bgmActiveRate = rate;
      bgmStartedAt = ctx.currentTime;
      bgmSource = src;

      rampGain(bgmGain, targetGain, 0.12);
      src.start(ctx.currentTime, offset);
    } catch (_) {
      bgmSource = null;
    }
  }

  function playSample(key, opts) {
    if (!canPlaySfx()) return;
    var buf = decodedBuffers[key];
    if (!buf) {
      fetchAsset(key);
      return;
    }

    var o = opts || {};
    var delay = o.delay || 0;
    var vol = o.vol !== undefined ? o.vol : 0.6;
    var rate = o.rate !== undefined ? o.rate : 1.0;
    if (o.jitter) {
      rate *= 1 + (Math.random() * 2 - 1) * o.jitter;
    }
    rate = Math.max(0.45, Math.min(2.2, rate));

    try {
      var startAt = ctx.currentTime + Math.max(0, delay);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.setValueAtTime(rate, startAt);

      var gain = ctx.createGain();
      var playOffset = o.offset || 0;
      var maxDur = Math.max(0.02, (buf.duration - playOffset) / rate);
      var playDur = o.dur ? Math.min(o.dur, maxDur) : maxDur;

      gain.gain.setValueAtTime(safeGain(vol), startAt);
      if (o.dur && o.dur < maxDur) {
        var fadeDur = Math.min(0.06, playDur * 0.35);
        gain.gain.setValueAtTime(safeGain(vol), startAt + Math.max(0.005, playDur - fadeDur));
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + playDur);
      }

      src.connect(gain);
      gain.connect(sfxGain);
      src.onended = function () {
        try { src.disconnect(); } catch (_) {}
        try { gain.disconnect(); } catch (_) {}
      };

      src.start(startAt, playOffset, playDur * rate + 0.015);
    } catch (_) {}
  }

  function bindVisibilityHandler() {
    if (visibilityBound || typeof document === 'undefined') return;
    visibilityBound = true;
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) {
        stopBgmNode(true);
        rampGain(bgmGain, 0.0001, 0.03);
        if (ctx.state === 'running') {
          ctx.suspend().catch(function () {});
        }
      } else {
        if (!muted && ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 300;
          ctx.resume().then(function () {
            if (bgmWanted && !bgmPaused && !muted && !isPageHidden() && !bgmSource) {
              startBgmNode();
            }
          }).catch(function () {});
        } else if (bgmWanted && !bgmPaused && !muted && !bgmSource) {
          startBgmNode();
        }
      }
    });
  }

  var AudioEngine = {
    preloadAll: function (onProgress, forceRetry, opts) {
      return runPreloadAll(onProgress, Boolean(forceRetry), opts);
    },

    getPreloadStats: function () {
      var stats = buildPreloadStats();
      return {
        loaded: stats.loaded,
        total: stats.total,
        ready: stats.ready,
        failed: stats.failed
      };
    },

    init: function () {
      try {
        if (!ctx) {
          var AC = global.AudioContext || global.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();

          compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(-14, ctx.currentTime);
          compressor.knee.setValueAtTime(16, ctx.currentTime);
          compressor.ratio.setValueAtTime(4.5, ctx.currentTime);
          compressor.attack.setValueAtTime(0.004, ctx.currentTime);
          compressor.release.setValueAtTime(0.14, ctx.currentTime);

          masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(muted ? 0.0001 : 1.0, ctx.currentTime);

          bgmGain = ctx.createGain();
          bgmGain.gain.setValueAtTime(0.0001, ctx.currentTime);

          sfxGain = ctx.createGain();
          sfxGain.gain.setValueAtTime(0.9, ctx.currentTime);

          bgmGain.connect(masterGain);
          sfxGain.connect(masterGain);
          masterGain.connect(compressor);
          compressor.connect(ctx.destination);

          ctx.onstatechange = function () {
            if (ctx && ctx.state === 'running' && bgmWanted && !bgmPaused && !muted && !isPageHidden()) {
              if (!bgmSource && decodedBuffers.bgm_jazz) {
                startBgmNode();
              }
            }
          };

          bindVisibilityHandler();
        }

        decodeCached();

        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 300;
          ctx.resume().then(function () {
            if (bgmWanted && !bgmPaused && !muted && !isPageHidden() && !bgmSource && decodedBuffers.bgm_jazz) {
              startBgmNode();
            }
          }).catch(function () {});
        } else if (ctx.state === 'running' && bgmWanted && !bgmPaused && !muted && !isPageHidden() && !bgmSource && decodedBuffers.bgm_jazz) {
          startBgmNode();
        }
      } catch (_) {}
    },

    setMuted: function (flag) {
      muted = Boolean(flag);
      if (!ctx || !masterGain) return;
      if (muted) {
        stopBgmNode(true);
        rampGain(masterGain, 0.0001, 0.02);
      } else {
        rampGain(masterGain, 1.0, 0.025);
        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 300;
          ctx.resume().catch(function () {});
        }
        if (bgmWanted && !bgmPaused && !isPageHidden()) {
          startBgmNode();
        }
      }
    },

    isMuted: function () {
      return muted;
    },

    startBgm: function (phase) {
      bgmPhase = clampPhase(phase === undefined ? 1 : phase);
      bgmWanted = true;
      bgmPaused = false;
      bgmOffset = 0;

      if (ctx && !muted && !isPageHidden()) {
        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 300;
          ctx.resume().catch(function () {});
        }
        startBgmNode();
      } else {
        fetchAsset('bgm_jazz');
      }
    },

    setBgmPhase: function (phase) {
      var nextPhase = clampPhase(phase);
      bgmPhase = nextPhase;
      if (!ctx || !bgmSource || muted || bgmPaused) return;

      var newRate = PHASE_RATES[nextPhase] || 1.0;
      var newGain = PHASE_BGM_GAINS[nextPhase] || 0.25;
      try {
        // Track accurate offset before rate change so pause/resume stays synced
        if (decodedBuffers.bgm_jazz && decodedBuffers.bgm_jazz.duration > 0) {
          var elapsed = Math.max(0, ctx.currentTime - bgmStartedAt);
          bgmOffset = (bgmOffset + elapsed * bgmActiveRate) % decodedBuffers.bgm_jazz.duration;
          bgmStartedAt = ctx.currentTime;
        }
        bgmActiveRate = newRate;
        bgmSource.playbackRate.setTargetAtTime(newRate, ctx.currentTime, 0.22);
        rampGain(bgmGain, newGain, 0.25);
      } catch (_) {}
    },

    stopBgm: function () {
      bgmWanted = false;
      bgmPaused = false;
      bgmOffset = 0;
      stopBgmNode(false);
      if (ctx && bgmGain) {
        rampGain(bgmGain, 0.0001, 0.06);
      }
    },

    pauseBgm: function () {
      bgmPaused = true;
      stopBgmNode(true);
      if (ctx && bgmGain) {
        rampGain(bgmGain, 0.0001, 0.04);
      }
    },

    resumeBgm: function () {
      bgmPaused = false;
      if (ctx && bgmWanted && !muted && !isPageHidden()) {
        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 300;
          ctx.resume().catch(function () {});
        }
        startBgmNode();
      }
    },

    // --- 100% Real-Recorded Acoustic & Foley SFX Methods ---

    peashoot: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastPeashootMs < 72) return;
      lastPeashootMs = tMs;
      playSample('sfx_pop', { vol: 0.34, rate: 1.02, jitter: 0.05 });
    },

    hitBoss: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastHitBossMs < 60) return;
      lastHitBossMs = tMs;
      playSample('sfx_thwack', { vol: 0.30, rate: 1.04, jitter: 0.06 });
    },

    parry: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_thwack', { vol: 0.42, rate: 1.24, dur: 0.10 });
      playSample('sfx_parry', { delay: 0.025, vol: 0.72, rate: 1.12 });
      playSample('sfx_chime', { delay: 0.065, vol: 0.46, rate: 1.32 });
    },

    jump: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_jump', { vol: 0.50, rate: 1.16, jitter: 0.04 });
    },

    smokeDash: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_whoosh', { vol: 0.62, rate: 1.06, jitter: 0.04 });
    },

    exShot: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_slam', { vol: 0.46, rate: 1.18, dur: 0.28 });
      playSample('sfx_brass_hit', { vol: 0.74, rate: 1.04 });
    },

    superBeam: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_brass_hit', { vol: 0.66, rate: 1.0 });
      playSample('sfx_brass_roar', { delay: 0.04, vol: 0.76, rate: 1.08 });
    },

    glint: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_chime', { vol: 0.56, rate: 1.18 });
    },

    slam: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_slam', { vol: 0.86, rate: 0.92 });
      playSample('sfx_thud', { delay: 0.01, vol: 0.56, rate: 0.88 });
    },

    bounce: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_thud', { vol: 0.58, rate: 1.06 });
      playSample('sfx_jump', { delay: 0.015, vol: 0.54, rate: 0.94 });
    },

    laser: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_brass_roar', { vol: 0.52, rate: 1.28, dur: 0.58 });
      playSample('sfx_steam', { delay: 0.02, vol: 0.34, rate: 1.35, dur: 0.46 });
    },

    playerHit: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_thud', { vol: 0.66, rate: 0.86 });
      playSample('sfx_boing', { delay: 0.02, vol: 0.64, rate: 0.82 });
    },

    readyWallop: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_bell', { vol: 0.72, rate: 1.0, dur: 0.55 });
      playSample('sfx_bell', { delay: 0.16, vol: 0.76, rate: 1.03 });
      playSample('sfx_brass_hit', { delay: 0.30, vol: 0.72, rate: 1.08 });
    },

    phaseShift: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_crash', { vol: 0.66, rate: 1.0 });
      playSample('sfx_brass_hit', { delay: 0.04, vol: 0.76, rate: 0.94 });
    },

    knockout: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_bell', { vol: 0.78, rate: 1.0, dur: 0.45 });
      playSample('sfx_bell', { delay: 0.14, vol: 0.78, rate: 1.02, dur: 0.45 });
      playSample('sfx_bell', { delay: 0.28, vol: 0.82, rate: 1.05 });
      playSample('sfx_brass_hit', { delay: 0.40, vol: 0.74, rate: 1.0 });
      playSample('sfx_brass_hit', { delay: 0.62, vol: 0.78, rate: 1.12 });
      playSample('sfx_crash', { delay: 0.62, vol: 0.68, rate: 0.98 });
    },

    gradeStamp: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_thud', { vol: 0.84, rate: 0.94 });
      playSample('sfx_chime', { delay: 0.07, vol: 0.64, rate: 1.12 });
    },

    orb: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_parry', { vol: 0.56, rate: 1.18, dur: 0.34 });
      playSample('sfx_chime', { delay: 0.06, vol: 0.40, rate: 1.42, dur: 0.32 });
    },

    graze: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastGrazeMs < 85) return;
      lastGrazeMs = tMs;
      playSample('sfx_parry', { vol: 0.26, rate: 1.50, dur: 0.16 });
    },

    vortexCharge: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_whoosh', { vol: 0.56, rate: 0.72 });
      playSample('sfx_steam', { delay: 0.08, vol: 0.48, rate: 0.82 });
    },

    ringBurst: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_brass_hit', { vol: 0.70, rate: 1.15 });
      playSample('sfx_parry', { delay: 0.03, vol: 0.58, rate: 1.24 });
    },

    geyser: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_slam', { vol: 0.58, rate: 1.10, dur: 0.32 });
      playSample('sfx_steam', { delay: 0.015, vol: 0.72, rate: 0.96 });
    },

    boingHop: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_boing', { vol: 0.68, rate: 1.06, jitter: 0.04 });
      playSample('sfx_jump', { vol: 0.36, rate: 1.04 });
    },

    laserScorch: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastScorchMs < 105) return;
      lastScorchMs = tMs;
      playSample('sfx_steam', { vol: 0.32, rate: 1.45, jitter: 0.08, dur: 0.16 });
    },

    pinballCrash: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_crash', { vol: 0.72, rate: 1.08 });
      playSample('sfx_bell', { delay: 0.02, vol: 0.54, rate: 1.32, dur: 0.40 });
      playSample('sfx_thud', { vol: 0.66, rate: 0.92 });
    },

    feintWhoosh: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_whoosh', { vol: 0.60, rate: 1.28, jitter: 0.04 });
    },

    click: function () {
      if (!canPlaySfx()) return;
      playSample('sfx_click', { vol: 0.56, rate: 1.02 });
    }
  };

  SGB.Audio = AudioEngine;
})(window);
