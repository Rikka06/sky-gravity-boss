(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  // Fallback constants in case config.js has not loaded yet
  var DEFAULT_CONST = {
    CANVAS_W: 1280,
    CANVAS_H: 720,
    GROUND_Y: 616,
    FRAME_SIZE: 320,
    SHEET_SRC: 'assets/boss_sheet.webp',
    AVATAR_SRC: 'assets/boss_avatar.webp',
    BG_P1_SRC: 'assets/bg_stage_p1.webp',
    BG_RAGE_SRC: 'assets/bg_stage_rage.webp',
    CURTAIN_SRC: 'assets/stage_curtain.webp',
    HERO_ICON_SRC: 'assets/hero_icon.webp',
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

  var DEFAULT_ANIMS = {
    idle: { frames: [0, 1, 0, 2], fps: 5, loop: true },
    charge: { frames: [3, 4], fps: 8, loop: true },
    air_drop: { frames: [5, 6, 5, 7], fps: 12, loop: true },
    smash: { frames: [8, 9], fps: 10, loop: false },
    roll: { frames: [10], fps: 1, loop: true },
    stun: { frames: [11, 12], fps: 5, loop: true }
  };

  function getConst() {
    return SGB.CONST || DEFAULT_CONST;
  }

  function getPalette() {
    var c = getConst();
    return (c && c.PALETTE) || DEFAULT_CONST.PALETTE;
  }

  function getAnims() {
    return SGB.BOSS_ANIMS || DEFAULT_ANIMS;
  }

  var DEFAULT_FRAME_METRIC = {
    anchorX: 0.5,
    footY: 1.0,
    bodyTopY: 0.08,
    centerY: 0.52,
    scale: 1.0,
    wNorm: 0.65,
    hNorm: 0.86
  };

  function getBossMetric(col) {
    var list = SGB.BOSS_FRAME_METRICS;
    if (list && list[col]) {
      return list[col];
    }
    return DEFAULT_FRAME_METRIC;
  }

  var COMIC_SFX_WORDS = {
    'WHAM!': 1, 'BOING!': 1, 'CRASH!': 1, 'ZAP!': 1, 'BOOM!': 1,
    'KABOOM!': 1, 'BAM!': 1, 'PARRY!': 1, 'POW!': 1, 'SMASH!': 1
  };

  // Renderer internal state
  var mainCanvas = null;
  var mainCtx = null;

  var bossSheet = null;
  var sheetReady = false;
  var bossAvatar = null;
  var avatarReady = false;

  // Hand-painted 1930s Cuphead stage backdrop & foreground proscenium curtain
  var bgP1Img = null;
  var bgP1Ready = false;
  var bgRageImg = null;
  var bgRageReady = false;
  var curtainImg = null;
  var curtainReady = false;
  var heroIconImg = null;
  var heroIconReady = false;

  // Pre-baked offscreen stage canvases (backdrop + scrim + footing + vignette baked ONCE)
  var bgCacheP1 = null;
  var bgCacheRage = null;

  // Adaptive sharp backing resolution & mobile fill-rate controls
  var renderScale = 1.0;
  var isLowFillMode = false;

  // Cached gradients built once in init() (zero per-frame gradient allocations in hot loops)
  var spotlightGrad = null;
  var slamBeamGrad = null;

  // Preloader state (idempotent promise sharing + retry support)
  var preloadPromise = null;
  var preloadResult = null;
  var preloadListeners = [];
  var preloadRetryListeners = [];
  var preloadDoneCount = 0;
  var PRELOAD_TOTAL = 6;
  var imagesStarted = false;

  // Dedicated 320x320 offscreen canvas for crisp alpha-preserving hit-flash
  var flashCanvas = null;
  var flashCtx = null;

  // Pre-generated 128x128 tileable film grain pattern & cached radial vignette
  var grainCanvas = null;
  var grainPattern = null;
  var vignetteGrad = null;

  // Smooth phase transition interpolation (1..3)
  var phaseBlend = 1;
  var lastRenderTime = 0;

  // Pre-allocated deterministic scenic data (zero per-frame allocations)
  var STARS = [
    { x: 95, y: 74, s: 5, p: 0.4 },
    { x: 210, y: 112, s: 4, p: 1.7 },
    { x: 430, y: 68, s: 6, p: 2.9 },
    { x: 560, y: 126, s: 4, p: 0.9 },
    { x: 715, y: 82, s: 5, p: 4.1 },
    { x: 860, y: 118, s: 4, p: 2.2 },
    { x: 995, y: 74, s: 6, p: 3.5 },
    { x: 1140, y: 108, s: 5, p: 5.0 },
    { x: 1225, y: 66, s: 4, p: 1.2 },
    { x: 350, y: 152, s: 3.5, p: 4.6 },
    { x: 645, y: 158, s: 3.5, p: 0.3 },
    { x: 920, y: 154, s: 4, p: 5.7 }
  ];

  var CLOUDS = [
    { x: 140, y: 162, w: 170, h: 36, spd: 8 },
    { x: 520, y: 128, w: 210, h: 42, spd: 6 },
    { x: 890, y: 174, w: 185, h: 38, spd: 9 },
    { x: 1180, y: 138, w: 160, h: 34, spd: 7 }
  ];

  // 1930s tilted cartoon skyline silhouettes
  var BUILDINGS = [
    { x: 24, w: 94, h: 212, tilt: -0.025, roof: 'dome', wins: 4 },
    { x: 126, w: 112, h: 162, tilt: 0.018, roof: 'flat', wins: 5 },
    { x: 248, w: 86, h: 238, tilt: -0.02, roof: 'spire', wins: 6 },
    { x: 344, w: 122, h: 176, tilt: 0.015, roof: 'arch', wins: 5 },
    { x: 478, w: 96, h: 205, tilt: -0.018, roof: 'flat', wins: 4 },
    { x: 588, w: 116, h: 246, tilt: 0.022, roof: 'dome', wins: 6 },
    { x: 716, w: 104, h: 178, tilt: -0.015, roof: 'arch', wins: 4 },
    { x: 832, w: 92, h: 220, tilt: 0.024, roof: 'spire', wins: 5 },
    { x: 938, w: 118, h: 168, tilt: -0.02, roof: 'flat', wins: 5 },
    { x: 1066, w: 102, h: 214, tilt: 0.018, roof: 'dome', wins: 4 },
    { x: 1178, w: 88, h: 186, tilt: -0.022, roof: 'arch', wins: 4 }
  ];

  // Phase 2/3 rising embers
  var EMBERS = [];
  (function initEmbers() {
    for (var i = 0; i < 24; i++) {
      EMBERS.push({
        x: ((i * 137.5) % 1240) + 20,
        yOffset: (i * 53) % 580,
        speed: 38 + (i % 5) * 14,
        swayAmp: 12 + (i % 4) * 7,
        swayFreq: 1.4 + (i % 3) * 0.65,
        size: 2.2 + (i % 3) * 1.3,
        phase: i * 0.9
      });
    }
  })();

  // Color utilities for smooth phase transitions
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerpRGB(c1, c2, t) {
    var r = Math.round(lerp(c1[0], c2[0], t));
    var g = Math.round(lerp(c1[1], c2[1], t));
    var b = Math.round(lerp(c1[2], c2[2], t));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function phaseColor(p1, p2, p3, blend) {
    if (blend <= 2) {
      return lerpRGB(p1, p2, clamp(blend - 1, 0, 1));
    }
    return lerpRGB(p2, p3, clamp(blend - 2, 0, 1));
  }

  // Reusable vintage comic drawing primitives
  function drawFourPointSparkle(ctx, x, y, outerR, rot, fill, strokeColor, lineWidth) {
    var innerR = outerR * 0.3;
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
      var a = rot + (i * Math.PI) / points;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawParryPinkAura(ctx, x, y, r, t) {
    var pal = getPalette();
    var pulse = 1 + Math.sin(t * 14) * 0.14;
    ctx.save();
    // Pulsing vibrant pink outer halo so parryables pop immediately on mobile
    ctx.fillStyle = 'rgba(255, 94, 168, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.55 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 214, 234, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.24 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Two orbiting 4-point sparkles
    var orbitR = r * 1.28;
    for (var i = 0; i < 2; i++) {
      var ang = t * 3.8 + i * Math.PI;
      var sx = x + Math.cos(ang) * orbitR;
      var sy = y + Math.sin(ang) * orbitR;
      drawFourPointSparkle(ctx, sx, sy, Math.max(7, r * 0.36), t * 5 + i, pal.parryCore, pal.ink, 1.8);
    }
    ctx.restore();
  }

  function drawInkedText(ctx, text, x, y, font, fillStyle, strokeWidth, shadowOffset) {
    var pal = getPalette();
    ctx.font = font;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    if (shadowOffset) {
      ctx.fillStyle = 'rgba(20, 13, 10, 0.75)';
      ctx.fillText(text, x + shadowOffset, y + shadowOffset);
    }
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = strokeWidth || 5;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fillStyle;
    ctx.fillText(text, x, y);
  }

  function easeOutBack(x) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var u = clamp(x, 0, 1) - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  }

  function traceRoundedRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // Create tiny 128x128 tileable film grain once during init()
  function buildFilmGrain(ctx) {
    if (typeof document === 'undefined') return;
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = 128;
    grainCanvas.height = 128;
    var gctx = grainCanvas.getContext('2d');
    if (!gctx) return;

    var img = gctx.createImageData(128, 128);
    var data = img.data;
    // Fast deterministic LCG noise for vintage cel film grain
    var seed = 19360711;
    for (var i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var v = (seed >>> 24) & 255;
      // Warm monochrome sepia-tinted grain specks
      var bright = v > 155 ? 245 : (v < 90 ? 18 : 128);
      data[i] = bright;
      data[i + 1] = Math.max(0, bright - 8);
      data[i + 2] = Math.max(0, bright - 18);
      data[i + 3] = (v > 155 || v < 90) ? 210 : 0;
    }
    gctx.putImageData(img, 0, 0);
    if (ctx && typeof ctx.createPattern === 'function') {
      grainPattern = ctx.createPattern(grainCanvas, 'repeat');
    }
  }

  function buildVignette(ctx) {
    var C = getConst();
    if (!ctx || typeof ctx.createRadialGradient !== 'function') return;
    var cx = C.CANVAS_W * 0.5;
    var cy = C.CANVAS_H * 0.48;
    var grad = ctx.createRadialGradient(cx, cy, C.CANVAS_W * 0.34, cx, cy, C.CANVAS_W * 0.68);
    // Keep center 100% clear so the real-photo BOSS keeps original crisp colors
    grad.addColorStop(0, 'rgba(20, 13, 10, 0)');
    grad.addColorStop(0.62, 'rgba(20, 13, 10, 0.04)');
    grad.addColorStop(0.88, 'rgba(20, 13, 10, 0.24)');
    grad.addColorStop(1, 'rgba(20, 13, 10, 0.48)');
    vignetteGrad = grad;
  }

  function buildCachedGradients(ctx) {
    var C = getConst();
    if (!ctx || typeof ctx.createLinearGradient !== 'function') return;

    var sGrad = ctx.createLinearGradient(0, 0, 0, -560);
    sGrad.addColorStop(0, 'rgba(255, 244, 214, 1)');
    sGrad.addColorStop(1, 'rgba(255, 244, 214, 0)');
    spotlightGrad = sGrad;

    var colGrad = ctx.createLinearGradient(0, 0, 0, C.GROUND_Y);
    colGrad.addColorStop(0, 'rgba(220, 38, 38, 0.02)');
    colGrad.addColorStop(0.55, 'rgba(220, 38, 38, 0.14)');
    colGrad.addColorStop(1, 'rgba(246, 234, 212, 0.24)');
    slamBeamGrad = colGrad;
  }

  // Bake static painted backdrop + combat readability scrim + GROUND_Y footing + vignette ONCE
  function bakePaintedBackdrop(which) {
    if (typeof document === 'undefined') return;
    var img = (which === 'rage') ? bgRageImg : bgP1Img;
    var ready = (which === 'rage') ? bgRageReady : bgP1Ready;
    if (!ready || !img) return;

    var C = getConst();
    var W = C.CANVAS_W;
    var H = C.CANVAS_H;
    var GY = C.GROUND_Y;

    var off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    var octx = off.getContext('2d', { alpha: false }) || off.getContext('2d');
    if (!octx) return;

    // 1) Hand-painted 1930s watercolor carnival stage full-bleed
    octx.drawImage(img, 0, 0, W, H);

    // 2) Combat-zone readability scrim so bullets, Parry Pink & BOSS pop cleanly
    if (typeof octx.createLinearGradient === 'function') {
      var scrimGrad = octx.createLinearGradient(0, 60, 0, GY);
      var midScrim = (which === 'rage') ? 'rgba(22, 10, 14, 0.15)' : 'rgba(12, 18, 28, 0.12)';
      scrimGrad.addColorStop(0, 'rgba(14, 12, 16, 0.08)');
      scrimGrad.addColorStop(0.52, midScrim);
      scrimGrad.addColorStop(0.88, 'rgba(14, 12, 16, 0.04)');
      scrimGrad.addColorStop(1, 'rgba(14, 12, 16, 0)');
      octx.fillStyle = scrimGrad;
      octx.fillRect(0, 60, W, GY - 60);

      // 3) Subtle grounding shadow cue aligned with GROUND_Y = 616 on painted wooden planks
      var footGrad = octx.createLinearGradient(0, GY - 6, 0, GY + 10);
      footGrad.addColorStop(0, 'rgba(20, 13, 10, 0)');
      footGrad.addColorStop(0.45, 'rgba(20, 13, 10, 0.16)');
      footGrad.addColorStop(1, 'rgba(20, 13, 10, 0)');
      octx.fillStyle = footGrad;
      octx.fillRect(0, GY - 6, W, 16);
    }

    // 4) Clear-center outer radial corner vignette baked ONCE (eliminates per-frame full-screen fill!)
    if (typeof octx.createRadialGradient === 'function') {
      var vig = octx.createRadialGradient(W * 0.5, H * 0.48, W * 0.34, W * 0.5, H * 0.48, W * 0.68);
      vig.addColorStop(0, 'rgba(20, 13, 10, 0)');
      vig.addColorStop(0.62, 'rgba(20, 13, 10, 0.04)');
      vig.addColorStop(0.88, 'rgba(20, 13, 10, 0.24)');
      vig.addColorStop(1, 'rgba(20, 13, 10, 0.48)');
      octx.fillStyle = vig;
      octx.fillRect(0, 0, W, H);
    }

    if (which === 'rage') {
      bgCacheRage = off;
    } else {
      bgCacheP1 = off;
    }
  }

  function initOffscreenFlash() {
    if (typeof document === 'undefined') return;
    var C = getConst();
    flashCanvas = document.createElement('canvas');
    flashCanvas.width = C.FRAME_SIZE;
    flashCanvas.height = C.FRAME_SIZE;
    flashCtx = flashCanvas.getContext('2d');
  }

  function appendRetryQuery(src) {
    return src + (src.indexOf('?') === -1 ? '?r=' : '&r=') + Date.now();
  }

  function decodeAndFinish(img, onReady) {
    if (img && typeof img.decode === 'function') {
      try {
        var dec = img.decode();
        if (dec && typeof dec.then === 'function') {
          dec.then(function () { onReady(true); }, function () { onReady(true); });
          return;
        }
      } catch (e) {
        // Ignore decode exceptions and continue with loaded image
      }
    }
    onReady(true);
  }

  function runPoolFallback(items, concurrency, fn) {
    var total = items.length;
    var results = new Array(total);
    var nextIdx = 0;
    var active = Math.max(1, Math.min(concurrency || 3, total));

    function worker() {
      if (nextIdx >= total) return Promise.resolve();
      var idx = nextIdx++;
      return Promise.resolve().then(function () {
        return fn(items[idx], idx);
      }).then(function (val) {
        results[idx] = val;
        return worker();
      });
    }

    var workers = [];
    for (var i = 0; i < active; i++) {
      workers.push(worker());
    }
    return Promise.all(workers).then(function () {
      return results;
    });
  }

  function notifyRetryListeners(attempt, url) {
    for (var i = 0; i < preloadRetryListeners.length; i++) {
      try {
        preloadRetryListeners[i](attempt, url);
      } catch (e) {}
    }
  }

  function loadSingleAssetDirect(spec) {
    return new Promise(function (resolve) {
      if (typeof Image === 'undefined') {
        resolve({ key: spec.key, ok: false, img: null });
        return;
      }

      var settled = false;
      var attempt = 0;
      var usingFallback = false;
      var timerId = null;

      function finish(ok, imgObj) {
        if (settled) return;
        settled = true;
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        resolve({ key: spec.key, ok: ok, img: imgObj });
      }

      // 18s safety timeout per asset on direct fallback
      timerId = setTimeout(function () {
        finish(false, null);
      }, 18000);

      function startAttempt(url) {
        if (settled) return;
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () {
          if (settled) return;
          if (img.naturalWidth > 0) {
            decodeAndFinish(img, function () {
              finish(true, img);
            });
          } else {
            handleError();
          }
        };
        img.onerror = handleError;
        img.src = url;
      }

      function handleError() {
        if (settled) return;
        attempt += 1;
        if (attempt <= 2) {
          var retryUrl = appendRetryQuery(spec.src);
          notifyRetryListeners(attempt, retryUrl);
          startAttempt(retryUrl);
        } else if (spec.fallbackSrc && !usingFallback) {
          usingFallback = true;
          notifyRetryListeners(attempt, spec.fallbackSrc);
          startAttempt(spec.fallbackSrc);
        } else {
          finish(false, null);
        }
      }

      startAttempt(spec.src);
    });
  }

  function loadSingleAsset(spec) {
    var net = SGB.Net;
    if (net && typeof net.loadImageResilient === 'function') {
      return net.loadImageResilient(spec.src, {
        retries: 4,
        timeoutMs: 18000,
        onRetry: notifyRetryListeners
      }).then(function (img) {
        if (img && img.naturalWidth > 0) {
          return { key: spec.key, ok: true, img: img };
        }
        throw new Error('empty image');
      }).catch(function () {
        if (spec.fallbackSrc) {
          notifyRetryListeners(5, spec.fallbackSrc);
          return net.loadImageResilient(spec.fallbackSrc, {
            retries: 2,
            timeoutMs: 18000,
            onRetry: notifyRetryListeners
          }).then(function (fbImg) {
            return { key: spec.key, ok: !!(fbImg && fbImg.naturalWidth > 0), img: fbImg || null };
          }).catch(function () {
            return { key: spec.key, ok: false, img: null };
          });
        }
        return { key: spec.key, ok: false, img: null };
      });
    }
    return loadSingleAssetDirect(spec);
  }

  function notifyPreloadListeners(done, total) {
    for (var i = 0; i < preloadListeners.length; i++) {
      try {
        preloadListeners[i](done, total);
      } catch (e) {}
    }
  }

  function applyLoadedImage(key, ok, img) {
    if (key === 'boss_sheet') {
      if (ok && img) {
        bossSheet = img;
        sheetReady = true;
      } else {
        sheetReady = false;
      }
    } else if (key === 'boss_avatar') {
      if (ok && img) {
        bossAvatar = img;
        avatarReady = true;
      } else {
        avatarReady = false;
      }
    } else if (key === 'bg_stage_p1') {
      if (ok && img) {
        bgP1Img = img;
        bgP1Ready = true;
        bakePaintedBackdrop('p1');
      } else {
        bgP1Ready = false;
      }
    } else if (key === 'bg_stage_rage') {
      if (ok && img) {
        bgRageImg = img;
        bgRageReady = true;
        bakePaintedBackdrop('rage');
      } else {
        bgRageReady = false;
      }
    } else if (key === 'stage_curtain') {
      if (ok && img) {
        curtainImg = img;
        curtainReady = true;
      } else {
        curtainReady = false;
      }
    } else if (key === 'hero_icon') {
      if (ok && img) {
        heroIconImg = img;
        heroIconReady = true;
      } else {
        heroIconReady = false;
      }
    }
  }

  function isAssetAlreadyReady(key) {
    if (key === 'boss_sheet') return sheetReady;
    if (key === 'boss_avatar') return avatarReady;
    if (key === 'bg_stage_p1') return bgP1Ready;
    if (key === 'bg_stage_rage') return bgRageReady;
    if (key === 'stage_curtain') return curtainReady;
    if (key === 'hero_icon') return heroIconReady;
    return false;
  }

  function preloadAll(onProgress, forceRetry, opts) {
    var retryCb = (opts && typeof opts.onRetry === 'function') ? opts.onRetry : null;

    if (!forceRetry) {
      if (preloadResult && preloadResult.ok) {
        if (typeof onProgress === 'function') {
          try { onProgress(preloadResult.total, preloadResult.total); } catch (e) {}
        }
        return Promise.resolve(preloadResult);
      }
      if (preloadPromise) {
        if (typeof onProgress === 'function') {
          preloadListeners.push(onProgress);
          if (preloadDoneCount > 0) {
            try { onProgress(preloadDoneCount, PRELOAD_TOTAL); } catch (e) {}
          }
        }
        if (retryCb) {
          preloadRetryListeners.push(retryCb);
        }
        return preloadPromise;
      }
    } else {
      preloadPromise = null;
      preloadResult = null;
      preloadListeners = [];
      preloadRetryListeners = [];
    }

    if (typeof onProgress === 'function') {
      preloadListeners.push(onProgress);
    }
    if (retryCb) {
      preloadRetryListeners.push(retryCb);
    }

    imagesStarted = true;
    var C = getConst();
    // Priority order: core boss sheet, P1 stage, curtain, avatar, hero icon, P2/P3 rage stage
    var specs = [
      { key: 'boss_sheet', src: C.SHEET_SRC || DEFAULT_CONST.SHEET_SRC, fallbackSrc: 'assets/boss_sheet.png' },
      { key: 'bg_stage_p1', src: C.BG_P1_SRC || DEFAULT_CONST.BG_P1_SRC },
      { key: 'stage_curtain', src: C.CURTAIN_SRC || DEFAULT_CONST.CURTAIN_SRC },
      { key: 'boss_avatar', src: C.AVATAR_SRC || DEFAULT_CONST.AVATAR_SRC },
      { key: 'hero_icon', src: C.HERO_ICON_SRC || DEFAULT_CONST.HERO_ICON_SRC },
      { key: 'bg_stage_rage', src: C.BG_RAGE_SRC || DEFAULT_CONST.BG_RAGE_SRC }
    ];

    var total = specs.length;
    preloadDoneCount = 0;
    var okCount = 0;
    var failed = [];
    var runPool = (SGB.Net && typeof SGB.Net.runPool === 'function') ? SGB.Net.runPool : runPoolFallback;

    preloadPromise = runPool(specs, 3, function (spec) {
      if (forceRetry && isAssetAlreadyReady(spec.key)) {
        okCount += 1;
        preloadDoneCount += 1;
        notifyPreloadListeners(preloadDoneCount, total);
        return Promise.resolve({ key: spec.key, ok: true });
      }
      return loadSingleAsset(spec).then(function (res) {
        applyLoadedImage(res.key, res.ok, res.img);
        if (res.ok) {
          okCount += 1;
        } else {
          failed.push(res.key);
        }
        preloadDoneCount += 1;
        notifyPreloadListeners(preloadDoneCount, total);
        return res;
      });
    }).then(function () {
      var result = {
        ok: !!sheetReady,
        loaded: okCount,
        total: total,
        failed: failed
      };
      preloadResult = result;
      preloadPromise = null;
      preloadListeners = [];
      preloadRetryListeners = [];
      return result;
    });

    return preloadPromise;
  }

  function loadImages() {
    if (imagesStarted) return;
    preloadAll(null, false);
  }

  // =========================================================================
  // 1. 1930s INKWELL THEATER / NIGHT-CARNIVAL STAGE
  // =========================================================================
  function drawArena(ctx, state, t) {
    var C = getConst();
    var pal = getPalette();
    var W = C.CANVAS_W;
    var H = C.CANVAS_H;
    var GY = C.GROUND_Y;

    var targetPhase = (state && state.boss && state.boss.phase) ? state.boss.phase : 1;
    if (targetPhase === 1 && phaseBlend > 1.5) {
      phaseBlend = 1;
    } else {
      phaseBlend += (targetPhase - phaseBlend) * 0.06;
    }

    // Use hand-painted 1930s watercolor stage backdrops when loaded (graceful fallback below)
    if (bgP1Ready || bgRageReady) {
      drawPaintedArena(ctx, W, H, GY, t, phaseBlend);
      return;
    }

    // Procedural fallback: Sky gradient smoothly transitioning across Phases 1 -> 2 -> 3
    var skyTop = phaseColor([18, 36, 60], [46, 17, 22], [27, 10, 28], phaseBlend);
    var skyMid = phaseColor([34, 70, 96], [116, 36, 30], [82, 20, 48], phaseBlend);
    var skyLow = phaseColor([84, 114, 124], [188, 78, 36], [148, 32, 48], phaseBlend);
    var skyHor = phaseColor([212, 160, 110], [238, 152, 68], [208, 66, 56], phaseBlend);

    var skyGrad = ctx.createLinearGradient(0, 0, 0, GY);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(0.45, skyMid);
    skyGrad.addColorStop(0.78, skyLow);
    skyGrad.addColorStop(1, skyHor);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, GY);

    // Phase 2/3 rotating radial vintage sunburst / halftone energy rays
    if (phaseBlend > 1.08) {
      var rayAlpha = clamp((phaseBlend - 1) * 0.085, 0, 0.14);
      var rayCount = phaseBlend > 2.2 ? 18 : 14;
      var raySpeed = phaseBlend > 2.2 ? 0.28 : 0.14;
      ctx.save();
      ctx.translate(W * 0.5, GY - 40);
      ctx.rotate(t * raySpeed);
      ctx.fillStyle = phaseBlend > 2.2 ? 'rgba(255, 220, 185, ' + rayAlpha + ')' : 'rgba(246, 234, 212, ' + rayAlpha + ')';
      for (var r = 0; r < rayCount; r++) {
        var a0 = (r / rayCount) * Math.PI * 2;
        var a1 = a0 + (Math.PI / rayCount) * 0.72;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 920, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Vintage cream harvest moon / theater sunburst orb in upper sky
    var moonX = 285;
    var moonY = 176;
    var moonR = 64;
    ctx.save();
    var moonGlow = ctx.createRadialGradient(moonX, moonY, moonR * 0.4, moonX, moonY, moonR * 2.5);
    if (phaseBlend < 2) {
      moonGlow.addColorStop(0, 'rgba(246, 234, 212, 0.34)');
      moonGlow.addColorStop(1, 'rgba(246, 234, 212, 0)');
    } else {
      moonGlow.addColorStop(0, 'rgba(245, 184, 46, 0.38)');
      moonGlow.addColorStop(1, 'rgba(220, 38, 38, 0)');
    }
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = phaseColor([246, 234, 212], [250, 204, 120], [244, 128, 108], phaseBlend);
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20, 13, 10, 0.38)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Subtle vintage craters on the moon
    ctx.fillStyle = 'rgba(20, 13, 10, 0.08)';
    ctx.beginPath();
    ctx.arc(moonX - 18, moonY - 12, 13, 0, Math.PI * 2);
    ctx.arc(moonX + 20, moonY + 14, 16, 0, Math.PI * 2);
    ctx.arc(moonX + 12, moonY - 22, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Twinkling 1930s four-point sky stars (strongest in Phase 1)
    var starVis = clamp(1.35 - (phaseBlend - 1) * 0.55, 0.25, 1);
    for (var si = 0; si < STARS.length; si++) {
      var st = STARS[si];
      var tw = (0.45 + 0.55 * Math.sin(t * 3.2 + st.p)) * starVis;
      drawFourPointSparkle(ctx, st.x, st.y, st.s * (0.8 + tw * 0.4), t * 0.3, 'rgba(246, 234, 212, ' + (tw * 0.85) + ')', null, 0);
    }

    // Phase 3 animated inkwell lightning flashes in the background sky
    if (phaseBlend > 2.15) {
      var cycle = (t * 0.85) % 2.6;
      if (cycle < 0.24) {
        var boltAlpha = cycle < 0.08 ? 0.92 : (cycle < 0.14 ? 0.25 : 0.72);
        var boltX = (Math.floor(t * 0.38) % 2 === 0) ? 910 : 410;
        ctx.save();
        ctx.globalAlpha = boltAlpha * clamp(phaseBlend - 2, 0, 1);
        ctx.beginPath();
        ctx.moveTo(boltX, 18);
        ctx.lineTo(boltX - 38, 128);
        ctx.lineTo(boltX + 14, 140);
        ctx.lineTo(boltX - 46, 265);
        ctx.lineTo(boltX + 10, 274);
        ctx.lineTo(boltX - 24, 395);
        ctx.lineWidth = 10;
        ctx.strokeStyle = pal.ink;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.strokeStyle = pal.cream;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Soft vintage painted clouds drifting gently
    ctx.save();
    for (var ci = 0; ci < CLOUDS.length; ci++) {
      var cl = CLOUDS[ci];
      var cx = ((cl.x + t * cl.spd) % (W + 260)) - 130;
      ctx.fillStyle = phaseBlend > 2.2 ? 'rgba(244, 178, 166, 0.14)' : 'rgba(246, 234, 212, 0.16)';
      ctx.beginPath();
      ctx.arc(cx - cl.w * 0.25, cl.y + 4, cl.h * 0.62, 0, Math.PI * 2);
      ctx.arc(cx, cl.y - 6, cl.h * 0.85, 0, Math.PI * 2);
      ctx.arc(cx + cl.w * 0.26, cl.y + 2, cl.h * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Sweeping theater spotlights behind skyline
    var spotCount = phaseBlend > 1.5 ? 3 : 2;
    var spotSpeed = phaseBlend > 2.2 ? 1.45 : (phaseBlend > 1.5 ? 1.05 : 0.65);
    var spotBaseAlpha = phaseBlend > 2.2 ? 0.11 : 0.08;
    for (var sp = 0; sp < spotCount; sp++) {
      var sx = sp === 0 ? 220 : (sp === 1 ? 1050 : 640);
      var swing = Math.sin(t * spotSpeed + sp * 2.1) * 0.42 + (sp === 0 ? 0.28 : (sp === 1 ? -0.28 : 0));
      ctx.save();
      ctx.translate(sx, GY - 110);
      ctx.rotate(swing);
      var beamG = ctx.createLinearGradient(0, 0, 0, -640);
      beamG.addColorStop(0, 'rgba(246, 234, 212, ' + (spotBaseAlpha * 1.4) + ')');
      beamG.addColorStop(1, 'rgba(246, 234, 212, 0)');
      ctx.fillStyle = beamG;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-135, -640);
      ctx.lineTo(135, -640);
      ctx.lineTo(22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Far Carnival Silhouettes: rotating Ferris Wheel + Big-Top Tent
    drawCarnivalBackdrop(ctx, GY, t, phaseBlend);

    // Mid-layer 1930s rubber-hose skyline buildings with thick black ink outlines & warm lit windows
    drawSkyline(ctx, GY, t, phaseBlend);

    // Waving vintage carnival pennant banner across mid-background
    drawPennantString(ctx, GY - 178, t, phaseBlend);

    // Phase 2 & 3 rising warm ember specks
    if (phaseBlend > 1.25) {
      var emberVis = clamp((phaseBlend - 1.2) * 0.85, 0, 0.9);
      ctx.save();
      for (var ei = 0; ei < EMBERS.length; ei++) {
        var em = EMBERS[ei];
        var ey = GY - ((em.yOffset + t * em.speed) % (GY - 40));
        var ex = em.x + Math.sin(t * em.swayFreq + em.phase) * em.swayAmp;
        ctx.globalAlpha = emberVis * clamp((ey / GY) * 1.15, 0.15, 1);
        ctx.fillStyle = (ei % 2 === 0) ? pal.gold : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, em.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle dark velvet proscenium side drapes (procedural fallback only when curtain WebP not loaded)
    if (!curtainReady) {
      drawTheaterDrapes(ctx, W, GY);
    }

    // Stage Floor: Vintage checkered/striped wooden theater stage deck + footlights
    drawStageFloor(ctx, W, H, GY, t, phaseBlend);
  }

  function drawPaintedArena(ctx, W, H, GY, t, blend) {
    var pal = getPalette();

    // Smooth crossfade ratio: Phase 1 -> 0.0, Phase 2 -> 0.68, Phase 3 -> 1.0
    var rageAlpha = blend <= 2
      ? clamp(blend - 1, 0, 1) * 0.68
      : (0.68 + clamp(blend - 2, 0, 1) * 0.32);

    var p1Source = bgCacheP1 || bgP1Img;
    var rageSource = bgCacheRage || bgRageImg;

    // 1 fast drawImage of pre-baked stage (backdrop + scrim + footing + vignette baked ONCE)
    if (bgP1Ready && p1Source) {
      ctx.drawImage(p1Source, 0, 0, W, H);
    } else if (bgRageReady && rageSource) {
      ctx.drawImage(rageSource, 0, 0, W, H);
    }

    // Smooth crossfade into pre-baked fiery crimson-amber rage stage across Phases 2 & 3
    if (bgRageReady && rageSource && bgP1Ready && rageAlpha > 0.004) {
      ctx.save();
      ctx.globalAlpha = clamp(rageAlpha, 0, 1);
      ctx.drawImage(rageSource, 0, 0, W, H);
      ctx.restore();
    }

    // 1) Soft animated moonlight shimmer over the painted full moon (zero gradient allocations!)
    var moonVis = clamp(1 - rageAlpha * 1.15, 0, 1);
    if (moonVis > 0.04) {
      var mx = W * 0.622;
      var my = H * 0.198;
      var mPulse = 0.88 + Math.sin(t * 2.1) * 0.12;
      ctx.save();
      ctx.fillStyle = 'rgba(246, 234, 212, ' + (0.06 * moonVis) + ')';
      ctx.beginPath();
      ctx.arc(mx, my, 152 * mPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 248, 220, ' + (0.12 * moonVis) + ')';
      ctx.beginPath();
      ctx.arc(mx, my, 82 * mPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2) Subtle sweeping spotlight breath over painted carnival sky (reuses cached spotlightGrad!)
    ctx.save();
    var spotAlpha = blend > 2.2 ? 0.072 : 0.052;
    ctx.globalAlpha = spotAlpha;
    ctx.fillStyle = spotlightGrad || 'rgba(255, 244, 214, 0.5)';
    for (var sp = 0; sp < 2; sp++) {
      var sx = sp === 0 ? W * 0.24 : W * 0.78;
      var sway = Math.sin(t * (0.55 + (blend - 1) * 0.35) + sp * 2.4) * 0.22 + (sp === 0 ? 0.22 : -0.22);
      ctx.save();
      ctx.translate(sx, GY - 90);
      ctx.rotate(sway);
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-115, -560);
      ctx.lineTo(115, -560);
      ctx.lineTo(24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 3) Phase 3 animated inkwell storm lightning glow + bolt in upper clouds
    if (blend > 2.15) {
      var p3Factor = clamp(blend - 2, 0, 1);
      var cycle = (t * 0.88) % 2.5;
      if (cycle < 0.24) {
        var boltAlpha = (cycle < 0.08 ? 0.85 : (cycle < 0.14 ? 0.22 : 0.65)) * p3Factor;
        var boltX = (Math.floor(t * 0.4) % 2 === 0) ? 895 : 405;
        ctx.save();
        // Soft sky storm illumination behind clouds
        ctx.fillStyle = 'rgba(255, 232, 195, ' + (0.12 * boltAlpha) + ')';
        ctx.fillRect(0, 0, W, GY - 48);

        ctx.globalAlpha = boltAlpha;
        ctx.beginPath();
        ctx.moveTo(boltX, 76);
        ctx.lineTo(boltX - 34, 170);
        ctx.lineTo(boltX + 12, 182);
        ctx.lineTo(boltX - 42, 295);
        ctx.lineTo(boltX + 8, 304);
        ctx.lineTo(boltX - 20, 412);
        ctx.lineWidth = 8;
        ctx.strokeStyle = pal.ink;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.strokeStyle = pal.cream;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4) Phase 2 & 3 rising warm ember specks across carnival atmosphere
    if (blend > 1.2) {
      var emberVis = clamp((blend - 1.2) * 0.85, 0, 0.92);
      ctx.save();
      for (var ei = 0; ei < EMBERS.length; ei++) {
        var em = EMBERS[ei];
        var ey = GY - ((em.yOffset + t * em.speed) % (GY - 85));
        var ex = em.x + Math.sin(t * em.swayFreq + em.phase) * em.swayAmp;
        ctx.globalAlpha = emberVis * clamp((ey / GY) * 1.15, 0.18, 1);
        ctx.fillStyle = (ei % 2 === 0) ? pal.gold : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, em.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 4-Edge Proscenium Curtain Strip Drawing: skips 61% pure-transparent center with 0 clipped pixels!
  // Verified opaque margins on 1280x720 stage_curtain.webp: top=0..108, bot=686..720, left=0..156, right=1124..1280
  function drawProsceniumCurtain(ctx) {
    if (!curtainReady || !curtainImg) return;
    var C = getConst();
    var W = C.CANVAS_W;
    var H = C.CANVAS_H;
    var iw = curtainImg.naturalWidth || W;
    var ih = curtainImg.naturalHeight || H;

    if (iw === W && ih === H) {
      // Top valance & gold fringe strip
      ctx.drawImage(curtainImg, 0, 0, 1280, 108, 0, 0, 1280, 108);
      // Bottom wood frame strip
      ctx.drawImage(curtainImg, 0, 686, 1280, 34, 0, 686, 1280, 34);
      // Left red velvet curtain & tieback strip
      ctx.drawImage(curtainImg, 0, 108, 156, 578, 0, 108, 156, 578);
      // Right red velvet curtain & tieback strip
      ctx.drawImage(curtainImg, 1124, 108, 156, 578, 1124, 108, 156, 578);
    } else {
      ctx.drawImage(curtainImg, 0, 0, W, H);
    }
  }

  function drawCarnivalBackdrop(ctx, GY, t, blend) {
    var pal = getPalette();
    var farFill = phaseColor([24, 38, 56], [58, 22, 26], [42, 12, 32], blend);

    // Distant rotating Ferris Wheel (right side)
    var fx = 1042;
    var fy = GY - 210;
    var fr = 122;
    ctx.save();
    ctx.strokeStyle = farFill;
    ctx.lineWidth = 6;
    // Support A-frame
    ctx.beginPath();
    ctx.moveTo(fx - 64, GY);
    ctx.lineTo(fx, fy);
    ctx.lineTo(fx + 64, GY);
    ctx.stroke();

    // Outer wheel rims
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(fx, fy, fr * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating spokes & gondola buckets
    var wheelRot = t * 0.22;
    for (var i = 0; i < 10; i++) {
      var a = wheelRot + (i * Math.PI * 2) / 10;
      var gx = fx + Math.cos(a) * fr;
      var gy = fy + Math.sin(a) * fr;
      ctx.strokeStyle = farFill;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(gx, gy);
      ctx.stroke();

      // Tiny gondola + warm bulb dot
      ctx.fillStyle = farFill;
      ctx.fillRect(gx - 7, gy, 14, 11);
      ctx.fillStyle = 'rgba(245, 184, 46, 0.65)';
      ctx.beginPath();
      ctx.arc(gx, gy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant Carnival Big-Top Tent (left side)
    var tx = 205;
    var ty = GY - 155;
    ctx.fillStyle = farFill;
    ctx.beginPath();
    ctx.moveTo(tx - 110, GY);
    ctx.quadraticCurveTo(tx - 55, ty + 20, tx, ty - 62);
    ctx.quadraticCurveTo(tx + 55, ty + 20, tx + 110, GY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Waving pennant atop the big-top spire
    var wave = Math.sin(t * 5.2) * 5;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 62);
    ctx.lineTo(tx, ty - 96);
    ctx.stroke();
    ctx.fillStyle = pal.crimson;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 96);
    ctx.lineTo(tx + 28, ty - 88 + wave);
    ctx.lineTo(tx, ty - 80);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawSkyline(ctx, GY, t, blend) {
    var pal = getPalette();
    var bFill = phaseColor([22, 30, 44], [46, 20, 24], [34, 12, 26], blend);
    var bHighlight = phaseColor([38, 52, 72], [74, 30, 30], [58, 20, 40], blend);

    ctx.save();
    for (var i = 0; i < BUILDINGS.length; i++) {
      var b = BUILDINGS[i];
      ctx.save();
      ctx.translate(b.x + b.w * 0.5, GY);
      ctx.rotate(b.tilt);

      // Building body
      ctx.fillStyle = (i % 2 === 0) ? bFill : bHighlight;
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.rect(-b.w * 0.5, -b.h, b.w, b.h + 8);
      ctx.fill();
      ctx.stroke();

      // 1930s stylized roofline
      if (b.roof === 'dome') {
        ctx.beginPath();
        ctx.arc(0, -b.h, b.w * 0.36, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (b.roof === 'spire') {
        ctx.beginPath();
        ctx.moveTo(-b.w * 0.32, -b.h);
        ctx.lineTo(0, -b.h - 42);
        ctx.lineTo(b.w * 0.32, -b.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (b.roof === 'arch') {
        ctx.beginPath();
        ctx.moveTo(-b.w * 0.48, -b.h);
        ctx.quadraticCurveTo(0, -b.h - 24, b.w * 0.48, -b.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Warm vintage lit arched windows
      var cols = 2;
      var rows = Math.min(3, Math.ceil(b.wins / 2));
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var wx = (c === 0 ? -b.w * 0.22 : b.w * 0.22);
          var wy = -b.h + 26 + r * 36;
          if (wy > -36) continue;
          var flicker = 0.72 + 0.22 * Math.sin(t * 2.1 + i * 1.7 + r * 3 + c);
          ctx.fillStyle = (i + r + c) % 4 === 0
            ? 'rgba(245, 184, 46, ' + (0.35 * flicker) + ')'
            : 'rgba(246, 234, 212, ' + (0.58 * flicker) + ')';
          ctx.beginPath();
          ctx.arc(wx, wy, 7, Math.PI, 0);
          ctx.lineTo(wx + 7, wy + 14);
          ctx.lineTo(wx - 7, wy + 14);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawPennantString(ctx, baseY, t, blend) {
    var pal = getPalette();
    var colors = [pal.cream, pal.crimson, pal.gold];
    ctx.save();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.5;
    // Two swooping festoon arcs
    var spans = [
      { x0: 40, x1: 640, sag: 46 },
      { x0: 640, x1: 1240, sag: 46 }
    ];
    for (var s = 0; s < spans.length; s++) {
      var sp = spans[s];
      var mx = (sp.x0 + sp.x1) * 0.5;
      var my = baseY + sp.sag;
      ctx.beginPath();
      ctx.moveTo(sp.x0, baseY);
      ctx.quadraticCurveTo(mx, my, sp.x1, baseY);
      ctx.stroke();

      var flags = 11;
      for (var f = 1; f < flags; f++) {
        var u = f / flags;
        var inv = 1 - u;
        var fx = inv * inv * sp.x0 + 2 * inv * u * mx + u * u * sp.x1;
        var fy = inv * inv * baseY + 2 * inv * u * my + u * u * baseY;
        var sway = Math.sin(t * 4.2 + f * 0.8 + s * 2) * 3.5;
        ctx.fillStyle = colors[(f + s) % colors.length];
        ctx.globalAlpha = blend > 2.2 ? 0.72 : 0.85;
        ctx.beginPath();
        ctx.moveTo(fx - 8, fy);
        ctx.lineTo(fx + 8, fy);
        ctx.lineTo(fx + sway, fy + 17);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTheaterDrapes(ctx, W, GY) {
    var pal = getPalette();
    ctx.save();
    ctx.fillStyle = '#3b0f18';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;

    // Left narrow proscenium edge
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(34, 0);
    ctx.quadraticCurveTo(18, GY * 0.45, 28, GY);
    ctx.lineTo(0, GY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right narrow proscenium edge
    ctx.beginPath();
    ctx.moveTo(W, 0);
    ctx.lineTo(W - 34, 0);
    ctx.quadraticCurveTo(W - 18, GY * 0.45, W - 28, GY);
    ctx.lineTo(W, GY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawStageFloor(ctx, W, H, GY, t, blend) {
    var pal = getPalette();
    var deckH = 44;

    // Wooden stage deck base gradient
    var deckGrad = ctx.createLinearGradient(0, GY, 0, GY + deckH);
    deckGrad.addColorStop(0, phaseColor([154, 96, 56], [148, 76, 44], [122, 48, 48], blend));
    deckGrad.addColorStop(1, phaseColor([102, 58, 34], [98, 44, 28], [76, 26, 30], blend));
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, GY, W, deckH);

    // Vintage checkered/striped wooden perspective theater planks
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, GY, W, deckH);
    ctx.clip();

    var tiles = 16;
    var topStep = W / tiles;
    var botSpread = 1.24;
    for (var i = -2; i <= tiles + 2; i++) {
      var xTop0 = i * topStep;
      var xTop1 = (i + 1) * topStep;
      var xBot0 = W * 0.5 + (xTop0 - W * 0.5) * botSpread;
      var xBot1 = W * 0.5 + (xTop1 - W * 0.5) * botSpread;

      if (i % 2 === 0) {
        ctx.fillStyle = 'rgba(20, 13, 10, 0.14)';
        ctx.beginPath();
        ctx.moveTo(xTop0, GY);
        ctx.lineTo(xTop1, GY);
        ctx.lineTo(xBot1, GY + deckH);
        ctx.lineTo(xBot0, GY + deckH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(20, 13, 10, 0.36)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xTop0, GY);
      ctx.lineTo(xBot0, GY + deckH);
      ctx.stroke();
    }

    // Horizontal plank mid-seam
    ctx.strokeStyle = 'rgba(20, 13, 10, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, GY + 20);
    ctx.lineTo(W, GY + 20);
    ctx.stroke();
    ctx.restore();

    // Front stage apron (below deck)
    var apronY = GY + deckH;
    var apronGrad = ctx.createLinearGradient(0, apronY, 0, H);
    apronGrad.addColorStop(0, '#442018');
    apronGrad.addColorStop(0.35, '#2b1310');
    apronGrad.addColorStop(1, '#140b09');
    ctx.fillStyle = apronGrad;
    ctx.fillRect(0, apronY, W, H - apronY);

    // Subtle vintage brass trim stripe on stage apron
    ctx.fillStyle = '#c28135';
    ctx.fillRect(0, apronY, W, 6);
    ctx.fillStyle = pal.ink;
    ctx.fillRect(0, apronY - 2, W, 3);
    ctx.fillRect(0, apronY + 6, W, 3);

    // Warm cream bevel highlight + bold 4px #140d0a ink horizon line on GROUND_Y
    ctx.fillStyle = 'rgba(246, 234, 212, 0.42)';
    ctx.fillRect(0, GY + 3, W, 3);
    ctx.fillStyle = pal.ink;
    ctx.fillRect(0, GY - 2, W, 4);

    // Vintage theater stage footlights along front apron
    var footCount = 7;
    for (var fi = 0; fi < footCount; fi++) {
      var lx = 110 + fi * ((W - 220) / (footCount - 1));
      var ly = apronY + 12;
      var glowFlicker = 0.85 + Math.sin(t * 6 + fi * 1.4) * 0.15;

      // Soft warm upward glow onto stage floor
      var lGrad = ctx.createRadialGradient(lx, ly - 10, 4, lx, ly - 16, 62);
      lGrad.addColorStop(0, 'rgba(253, 224, 138, ' + (0.24 * glowFlicker) + ')');
      lGrad.addColorStop(1, 'rgba(253, 224, 138, 0)');
      ctx.fillStyle = lGrad;
      ctx.beginPath();
      ctx.arc(lx, ly - 14, 62, 0, Math.PI * 2);
      ctx.fill();

      // Footlight glowing bulb
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(lx, ly - 4, 8, Math.PI, 0);
      ctx.fill();

      // Brass/ink arched footlight shell hood
      ctx.fillStyle = '#b4712d';
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(lx, ly + 2, 16, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // =========================================================================
  // 2. BOSS 13-FRAME PIXEL-FAITHFUL SPRITE + NORMALIZATION, AURAS & TELEGRAPHS
  // =========================================================================
  function drawBossFrame(ctx, col, x, y, size, scaleX, scaleY, angle, alpha, whiteFlashAlpha, opts) {
    var C = getConst();
    var F = C.FRAME_SIZE;
    var sx = scaleX !== undefined ? scaleX : 1;
    var sy = scaleY !== undefined ? scaleY : 1;
    var ang = angle || 0;
    var a = alpha !== undefined ? alpha : 1;
    var o = opts || {};
    var useMetrics = o.useMetrics !== false;
    var flipX = (o.flipX === -1) ? -1 : 1;
    var m = useMetrics ? getBossMetric(col) : DEFAULT_FRAME_METRIC;
    var visScale = useMetrics ? ((typeof o.visScale === 'number' && o.visScale > 0) ? o.visScale : (m.scale || 1)) : 1;
    var drawSize = size * visScale;

    ctx.save();
    ctx.globalAlpha = a;

    if (!sheetReady) {
      // Clean placeholder while sprite sheet is loading
      ctx.translate(x, y - drawSize * 0.45);
      ctx.rotate(ang);
      ctx.scale(sx * flipX, sy);
      ctx.fillStyle = '#291c18';
      ctx.beginPath();
      ctx.arc(0, 0, drawSize * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f5b82e';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Source image: either original sprite sheet (100% pixel-faithful)
    // or offscreen flashCanvas ONLY during brief transient damage hit-flash
    var drawSource = bossSheet;
    var srcX = col * F;
    var srcY = 0;
    var srcW = F;
    var srcH = F;

    if (whiteFlashAlpha > 0 && flashCtx && flashCanvas) {
      flashCtx.clearRect(0, 0, F, F);
      flashCtx.globalCompositeOperation = 'source-over';
      flashCtx.drawImage(bossSheet, col * F, 0, F, F, 0, 0, F, F);
      flashCtx.globalCompositeOperation = 'source-atop';
      flashCtx.fillStyle = 'rgba(255, 255, 255, ' + clamp(whiteFlashAlpha, 0, 0.72) + ')';
      flashCtx.fillRect(0, 0, F, F);
      flashCtx.globalCompositeOperation = 'source-over';
      drawSource = flashCanvas;
      srcX = 0;
      srcY = 0;
    }

    if (ang !== 0) {
      if (useMetrics) {
        // Rotate cleanly around exact sphere center (anchorX, centerY) with bottom flush on y (GROUND_Y)
        var footFromCenter = Math.max(0.18, (m.footY - m.centerY)) * drawSize * Math.abs(sy);
        ctx.translate(x, y - footFromCenter);
        ctx.rotate(ang);
        ctx.scale(sx, sy);
        ctx.drawImage(drawSource, srcX, srcY, srcW, srcH, -m.anchorX * drawSize, -m.centerY * drawSize, drawSize, drawSize);
      } else {
        ctx.translate(x, y - drawSize * 0.5);
        ctx.rotate(ang);
        ctx.scale(sx, sy);
        ctx.drawImage(drawSource, srcX, srcY, srcW, srcH, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
      }
    } else {
      // Anchor horizontal center on anchorX and feet flush on footY so feet stay glued to GROUND_Y
      ctx.translate(x, y);
      ctx.scale(sx * flipX, sy);
      ctx.drawImage(drawSource, srcX, srcY, srcW, srcH, -m.anchorX * drawSize, -m.footY * drawSize, drawSize, drawSize);
    }
    ctx.restore();
  }

  // Stage Floor & Wall Decals ('crack', 'scorch', 'wall_dent')
  function drawFloorDecals(ctx, state, t) {
    var list = state && state.floorDecals;
    if (!list || list.length === 0) return;

    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;

    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      if (!d) continue;
      var kind = d.type || d.kind || 'crack';
      var maxL = d.maxLife || 3.0;
      var life = (d.life !== undefined) ? d.life : maxL;
      var ratio = clamp(life / maxL, 0, 1);
      var fade = clamp(ratio * 2.4, 0, 1);
      var sc = d.scale || 1;
      var dx = d.x || 640;
      var dy = (typeof d.y === 'number') ? d.y : GY;

      ctx.save();
      ctx.globalAlpha = fade;

      if (kind === 'crack') {
        // Bold inked cartoon wood-fissure cracks radiating along stage floor + tiny splinters
        var crackSc = d.w ? clamp(d.w / 145, 0.72, 1.45) : sc;
        ctx.translate(dx, dy + 2);
        ctx.scale(crackSc, crackSc);

        // Dark floor impact pit shadow
        ctx.fillStyle = 'rgba(20, 13, 10, 0.42)';
        ctx.beginPath();
        ctx.ellipse(0, 1, 68, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Warm tan wood-splinter highlight rim behind fissures
        var branches = [
          [[-6, 0], [-28, -5], [-52, 2], [-78, -2]],
          [[6, 0], [32, -4], [58, 3], [82, -1]],
          [[-4, 2], [-22, 9], [-44, 15]],
          [[4, 2], [24, 10], [48, 14]],
          [[0, 0], [-8, -10], [-18, -15]],
          [[2, 0], [16, -9], [30, -14]]
        ];
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (var b = 0; b < branches.length; b++) {
          var pts = branches[b];
          ctx.strokeStyle = 'rgba(216, 186, 147, 0.55)';
          ctx.lineWidth = b < 2 ? 6.5 : 4.5;
          ctx.beginPath();
          for (var p = 0; p < pts.length; p++) {
            if (p === 0) ctx.moveTo(pts[p][0], pts[p][1] + 1.5);
            else ctx.lineTo(pts[p][0], pts[p][1] + 1.5);
          }
          ctx.stroke();

          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = b < 2 ? 4.2 : 2.8;
          ctx.beginPath();
          for (var p2 = 0; p2 < pts.length; p2++) {
            if (p2 === 0) ctx.moveTo(pts[p2][0], pts[p2][1]);
            else ctx.lineTo(pts[p2][0], pts[p2][1]);
          }
          ctx.stroke();
        }

        // Tiny tilted wooden splinters
        ctx.fillStyle = '#c89b6e';
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.8;
        var splinters = [[-42, -3, -0.4], [38, -2, 0.35], [-16, 7, 0.2], [22, 8, -0.3]];
        for (var sp = 0; sp < splinters.length; sp++) {
          ctx.save();
          ctx.translate(splinters[sp][0], splinters[sp][1]);
          ctx.rotate(splinters[sp][2]);
          ctx.beginPath();
          ctx.moveTo(-7, 0);
          ctx.lineTo(0, -3.5);
          ctx.lineTo(7, 1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      } else if (kind === 'scorch') {
        // Glowing molten amber-red laser scorch groove + rising smoke wisps
        var rW = (d.radius || (d.w ? d.w * 0.5 : 34)) * sc;
        var glow = 0.72 + Math.sin(t * 14 + i) * 0.28;

        ctx.fillStyle = 'rgba(20, 13, 10, 0.62)';
        ctx.beginPath();
        ctx.ellipse(dx, dy + 1, rW * 1.18, 9 * sc, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(220, 38, 38, ' + (0.72 * glow) + ')';
        ctx.beginPath();
        ctx.ellipse(dx, dy + 1, rW * 0.85, 6.5 * sc, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(254, 240, 138, ' + (0.85 * glow * ratio) + ')';
        ctx.beginPath();
        ctx.ellipse(dx, dy + 1, rW * 0.45, 3.2 * sc, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rising cartoon smoke wisps
        for (var w = 0; w < 2; w++) {
          var wp = (t * 1.6 + i * 0.37 + w * 0.5) % 1;
          var wx = dx + (w === 0 ? -8 : 8) + Math.sin(wp * Math.PI * 2 + i) * 8;
          var wy = dy - 6 - wp * 42;
          var wr = (4 + wp * 9) * sc;
          ctx.globalAlpha = fade * (1 - wp) * 0.45;
          ctx.fillStyle = '#d6d3d1';
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(wx, wy, wr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (kind === 'wall_dent') {
        // Expanding concentric cartoon impact ripple rings & fracture lines on left/right wall
        var isLeft = (d.side === 'left' || d.side === -1) || (d.dir < 0) || (dx < C.CANVAS_W * 0.5);
        var wallX = isLeft ? 48 : (C.CANVAS_W - 48);
        var wallY = (typeof d.y === 'number' && d.y < GY - 10) ? d.y : (GY - 105);
        var age = 1 - ratio;
        var inward = isLeft ? 1 : -1;

        ctx.translate(wallX, wallY);
        // Expanding concentric comic ripple arcs
        for (var ri = 0; ri < 3; ri++) {
          var rad = (24 + ri * 20 + age * 42) * sc;
          ctx.strokeStyle = (ri === 0) ? pal.ink : (ri === 1 ? pal.gold : pal.crimson);
          ctx.lineWidth = (ri === 0) ? 5 : 3;
          ctx.beginPath();
          if (isLeft) ctx.arc(0, 0, rad, -Math.PI * 0.46, Math.PI * 0.46);
          else ctx.arc(0, 0, rad, Math.PI * 0.54, Math.PI * 1.46);
          ctx.stroke();
        }
        // Starburst impact crack lines
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (var rj = -2; rj <= 2; rj++) {
          var ra = (isLeft ? 0 : Math.PI) + rj * 0.34;
          ctx.beginPath();
          ctx.moveTo(inward * 4, rj * 6);
          ctx.lineTo(Math.cos(ra) * 44 * sc, Math.sin(ra) * 44 * sc);
          ctx.stroke();
        }
      }

      ctx.restore();
    }
  }

  // Behind-BOSS Phase Auras (drawn strictly BEHIND BOSS sprite, never tinting/obscuring BOSS!)
  function drawBossPhaseAura(ctx, boss, drawSize, m, t) {
    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;
    var phase = boss.phase || 1;
    var bodyH = Math.max(0.45, m.footY - m.bodyTopY) * drawSize;
    var cx = boss.x;
    var cy = boss.y - bodyH * 0.52;
    var auraR = drawSize * 0.62;

    ctx.save();
    // Phase 1/2/3: Fast layered cel-shaded theater rim glow tracking boss.x (zero per-frame radial gradient!)
    var outerRim = phase >= 3 ? 'rgba(245, 184, 46, 0.10)' : (phase === 2 ? 'rgba(220, 38, 38, 0.09)' : 'rgba(246, 234, 212, 0.07)');
    var innerRim = phase >= 3 ? 'rgba(168, 85, 247, 0.19)' : (phase === 2 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(253, 224, 138, 0.14)');
    ctx.fillStyle = outerRim;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR * 1.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = innerRim;
    ctx.beginPath();
    ctx.arc(cx, cy, auraR * 0.72, 0, Math.PI * 2);
    ctx.fill();

    // Soft theater floor spotlight pool on GROUND_Y under BOSS
    var floorVis = clamp(boss.y / GY, 0.2, 1);
    ctx.fillStyle = phase >= 3
      ? 'rgba(192, 132, 252, ' + (0.14 * floorVis) + ')'
      : 'rgba(253, 224, 138, ' + (0.14 * floorVis) + ')';
    ctx.beginPath();
    ctx.ellipse(cx, GY + 2, 132 * floorVis, 22 * floorVis, 0, 0, Math.PI * 2);
    ctx.fill();

    // Phase 2+: Rising inked vintage cartoon steam puffs & amber fury sparks escaping behind shoulders
    if (phase >= 2 && boss.y > -40) {
      var steamCount = phase >= 3 ? 6 : 4;
      for (var si = 0; si < steamCount; si++) {
        var prog = (t * 1.35 + si / steamCount) % 1;
        var side = (si % 2 === 0) ? -1 : 1;
        var sx = cx + side * (drawSize * 0.26 + prog * 28) + Math.sin(prog * 6 + si) * 7;
        var sy = boss.y - bodyH * 0.74 - prog * 78;
        var sr = 8 + prog * 14;

        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.72;
        ctx.fillStyle = (si % 2 === 0) ? pal.cream : '#fed7aa';
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Lively amber fury spark rising alongside steam
        var sparkY = boss.y - bodyH * 0.55 - ((t * 1.9 + si * 0.29) % 1) * 110;
        var sparkX = cx + side * (drawSize * 0.34 + Math.sin(t * 7 + si) * 14);
        ctx.globalAlpha = 0.85;
        drawFourPointSparkle(ctx, sparkX, sparkY, 7.5, t * 6 + si, pal.gold, pal.ink, 1.5);
      }
      ctx.globalAlpha = 1;
    }

    // Phase 3: Dramatic tilted spinning inkwell purple-gold gravity orbit rings + crackling radial speedlines
    if (phase >= 3 && boss.y > -40) {
      ctx.save();
      ctx.translate(cx, cy);

      // Crackling radial speedlines behind BOSS
      for (var rl = 0; rl < 12; rl++) {
        var rAng = (rl * Math.PI * 2) / 12 + t * 1.4;
        var rPulse = 0.78 + Math.sin(t * 18 + rl * 1.7) * 0.22;
        ctx.strokeStyle = (rl % 2 === 0) ? 'rgba(245, 184, 46, 0.55)' : 'rgba(192, 132, 252, 0.50)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(rAng) * auraR * 0.72, Math.sin(rAng) * auraR * 0.72);
        ctx.lineTo(Math.cos(rAng) * auraR * (1.06 * rPulse), Math.sin(rAng) * auraR * (1.06 * rPulse));
        ctx.stroke();
      }

      // Two crossed tilted spinning gravity orbit rings
      var tilts = [-0.28, 0.32];
      for (var ti = 0; ti < 2; ti++) {
        ctx.save();
        ctx.rotate(tilts[ti] + Math.sin(t * 1.8 + ti) * 0.08);
        var rx = auraR * (0.98 + ti * 0.12);
        var ry = auraR * (0.30 + ti * 0.06);

        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = (ti === 0) ? '#9333ea' : pal.gold;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        // Orbiting gravity sparkle nodes on each ring
        for (var oi = 0; oi < 2; oi++) {
          var oa = t * (ti === 0 ? 3.2 : -2.6) + oi * Math.PI;
          var ox = Math.cos(oa) * rx;
          var oy = Math.sin(oa) * ry;
          drawFourPointSparkle(ctx, ox, oy, 10, oa * 2, (ti === 0) ? pal.gold : '#e9d5ff', pal.ink, 1.8);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawPinballTrails(ctx, boss, t) {
    if (!boss.trails || boss.trails.length === 0) return;
    var pal = getPalette();
    var m10 = getBossMetric(10);
    var trailSize = boss.size * (m10.scale || 1);
    var centerOff = Math.max(0.18, m10.footY - m10.centerY) * trailSize;
    var n = boss.trails.length;

    ctx.save();
    // Fiery gold-crimson inked comet streaks connecting rolling trail path
    if (n >= 2) {
      var tail = boss.trails[0];
      var headX = boss.x;
      var headY = boss.y - centerOff;
      var tailX = tail.x;
      var tailY = tail.y - centerOff;
      var ang = Math.atan2(headY - tailY, headX - tailX);
      var dist = Math.hypot(headX - tailX, headY - tailY);
      if (dist > 14) {
        ctx.save();
        ctx.translate(headX, headY);
        ctx.rotate(ang);
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = pal.crimson;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3.2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -trailSize * 0.34);
        ctx.lineTo(-dist * 1.18, -trailSize * 0.10);
        ctx.lineTo(-dist * 0.92, 0);
        ctx.lineTo(-dist * 1.24, trailSize * 0.10);
        ctx.lineTo(0, trailSize * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pal.gold;
        ctx.beginPath();
        ctx.moveTo(0, -trailSize * 0.18);
        ctx.lineTo(-dist * 0.96, 0);
        ctx.lineTo(0, trailSize * 0.18);
        ctx.closePath();
        ctx.fill();

        // Speed rings trailing behind rolling BOSS
        for (var sr = 1; sr <= 2; sr++) {
          var sx = -dist * (0.35 * sr);
          var ry = trailSize * (0.36 - sr * 0.07);
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(sx, 0, 8, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = (sr === 1) ? pal.gold : pal.cream;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(sx, 0, 8, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.restore();

    // Original pixel-faithful frame-10 afterimages with clean fading opacity
    for (var i = 0; i < n; i++) {
      var tr = boss.trails[i];
      drawBossFrame(
        ctx,
        tr.frame !== undefined ? tr.frame : 10,
        tr.x,
        tr.y,
        boss.size,
        1,
        1,
        tr.angle,
        (tr.alpha || 0.35) * 0.55,
        0,
        { visScale: m10.scale || 1, useMetrics: true }
      );
    }
  }

  function drawBossTelegraphs(ctx, boss, drawSize, m, t) {
    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;
    var tele = boss.telegraph;

    // 1) Slam telegraph (METEOR_SLAM / SKY_SLAM)
    var isSlamTele = (tele && tele.type === 'slam') ||
      ((boss.skillName === 'SKY_SLAM' || boss.skillName === 'METEOR_SLAM') &&
        (boss.state === 'TELEGRAPH' || boss.state === 'ASCEND' || boss.state === 'LOCK' || boss.state === 'FALLING'));

    if (isSlamTele) {
      var tx = (tele && typeof tele.x === 'number')
        ? tele.x
        : ((boss.state === 'FALLING' || boss.state === 'LOCK') ? boss.x : (boss.targetX || boss.x));
      var pulse = (tele && typeof tele.pulse === 'number')
        ? tele.pulse
        : (0.78 + Math.sin(t * 22) * 0.22);

      ctx.save();
      // Pulsing vertical vintage warning beam (reuses cached slamBeamGrad)
      ctx.globalAlpha = pulse;
      ctx.fillStyle = slamBeamGrad || 'rgba(220, 38, 38, 0.16)';
      ctx.fillRect(tx - 78, 0, 156, GY);
      ctx.globalAlpha = 1;

      // Dashed vintage ink borders on vertical beam
      ctx.strokeStyle = 'rgba(246, 234, 212, ' + (0.55 * pulse) + ')';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -t * 120;
      ctx.beginPath();
      ctx.moveTo(tx - 78, 0);
      ctx.lineTo(tx - 78, GY);
      ctx.moveTo(tx + 78, 0);
      ctx.lineTo(tx + 78, GY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Cascading bold cartoon downward chevron arrows
      for (var c = 0; c < 3; c++) {
        var cy = ((t * 260 + c * 150) % (GY - 160)) + 110;
        var ca = clamp(1 - Math.abs(cy - (GY * 0.55)) / (GY * 0.55), 0.2, 1);
        ctx.save();
        ctx.globalAlpha = ca;
        ctx.beginPath();
        ctx.moveTo(tx - 34, cy - 16);
        ctx.lineTo(tx, cy + 14);
        ctx.lineTo(tx + 34, cy - 16);
        ctx.lineTo(tx + 22, cy - 26);
        ctx.lineTo(tx, cy - 6);
        ctx.lineTo(tx - 22, cy - 26);
        ctx.closePath();
        ctx.fillStyle = (c % 2 === 0) ? pal.crimson : pal.cream;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }

      // Vintage red-and-cream inked target bullseye on floor
      var rx = 104 * (0.94 + pulse * 0.08);
      var ry = 22 * (0.94 + pulse * 0.08);
      var rings = [
        { k: 1.0, fill: pal.crimson },
        { k: 0.72, fill: pal.cream },
        { k: 0.42, fill: pal.crimson },
        { k: 0.18, fill: pal.gold }
      ];
      for (var ri = 0; ri < rings.length; ri++) {
        ctx.fillStyle = rings[ri].fill;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(tx, GY + 1, rx * rings[ri].k, ry * rings[ri].k, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2) Roll telegraph (PINBALL_RICOCHET / ROLL_BALL)
    var isRollTele = (tele && tele.type === 'roll') ||
      ((boss.skillName === 'ROLL_BALL' || boss.skillName === 'PINBALL_RICOCHET') && boss.state === 'CHARGE');

    if (isRollTele) {
      var dir = (tele && tele.dir) || boss.dir || -1;
      var laneY = ((tele && tele.y) || GY) - 18;
      var startX = boss.x + dir * 70;
      var endX = dir > 0 ? C.CANVAS_W - 40 : 40;
      var leftX = Math.min(startX, endX);
      var laneW = Math.abs(endX - startX);

      ctx.save();
      if (laneW > 20) {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
        ctx.fillRect(leftX, laneY - 18, laneW, 34);
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(leftX, laneY - 18, laneW, 34);

        var spacing = 84;
        var shift = (t * 280) % spacing;
        var count = Math.ceil(laneW / spacing) + 1;
        for (var ai = 0; ai < count; ai++) {
          var ax = dir > 0
            ? (startX + ai * spacing + shift)
            : (startX - ai * spacing - shift);
          if (ax < leftX + 18 || ax > leftX + laneW - 18) continue;

          ctx.beginPath();
          ctx.moveTo(ax - dir * 16, laneY - 12);
          ctx.lineTo(ax + dir * 12, laneY - 1);
          ctx.lineTo(ax - dir * 16, laneY + 10);
          ctx.lineTo(ax - dir * 24, laneY + 4);
          ctx.lineTo(ax - dir * 2, laneY - 1);
          ctx.lineTo(ax - dir * 24, laneY - 6);
          ctx.closePath();
          ctx.fillStyle = (ai % 2 === 0) ? pal.gold : pal.cream;
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 2.5;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      }

      // Animated cartoon dust clouds kicking up behind spinning boss
      for (var d = 0; d < 4; d++) {
        var prog = ((t * 3.4 + d * 0.25) % 1);
        var dx = boss.x - dir * (65 + prog * 95);
        var dy = GY - 14 - Math.sin(prog * Math.PI) * 34 - d * 5;
        var dr = (12 + prog * 18) * (1 - prog * 0.35);
        ctx.globalAlpha = (1 - prog) * 0.85;
        ctx.fillStyle = pal.cream;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(dx, dy, dr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3) Hop Arc telegraph (BELLY_BOUNCE_BLITZ): animated parabolic trajectory + pulsing landing target
    if (tele && tele.type === 'hop_arc') {
      var fx = (typeof tele.fromX === 'number') ? tele.fromX : boss.x;
      var fy = (typeof tele.fromY === 'number') ? tele.fromY : GY;
      var toX = (typeof tele.toX === 'number') ? tele.toX : (boss.targetX || 640);
      var toY = (typeof tele.toY === 'number') ? tele.toY : GY;
      var peakY = (typeof tele.peakY === 'number') ? tele.peakY : 240;
      var ctrlX = (fx + toX) * 0.5;
      // Quadratic Bezier control point so midpoint at u=0.5 hits peakY cleanly
      var ctrlY = 2 * peakY - 0.5 * (fy + toY);
      var hPulse = 0.8 + Math.sin(t * 20) * 0.2;

      ctx.save();
      // Ink outline behind dashed arc
      ctx.strokeStyle = 'rgba(20, 13, 10, 0.55)';
      ctx.lineWidth = 8;
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -t * 170;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 42);
      ctx.quadraticCurveTo(ctrlX, ctrlY - 42, toX, toY - 12);
      ctx.stroke();

      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 42);
      ctx.quadraticCurveTo(ctrlX, ctrlY - 42, toX, toY - 12);
      ctx.stroke();
      ctx.setLineDash([]);

      // Marching glowing trajectory beads along the parabola
      for (var hb = 0; hb < 5; hb++) {
        var u = ((t * 1.15 + hb * 0.2) % 1);
        var inv = 1 - u;
        var bx = inv * inv * fx + 2 * inv * u * ctrlX + u * u * toX;
        var by = inv * inv * (fy - 42) + 2 * inv * u * (ctrlY - 42) + u * u * (toY - 12);
        ctx.fillStyle = (hb % 2 === 0) ? pal.cream : pal.gold;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Pulsing landing target ring on stage floor
      var lrX = 86 * (0.92 + hPulse * 0.1);
      var lrY = 18 * (0.92 + hPulse * 0.1);
      ctx.fillStyle = 'rgba(245, 184, 46, 0.28)';
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(toX, toY + 1, lrX, lrY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = pal.crimson;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(toX, toY + 1, lrX * 0.65, lrY * 0.65, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = pal.gold;
      ctx.beginPath();
      ctx.ellipse(toX, toY + 1, lrX * 0.28, lrY * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Foreground glasses prism charge starburst (drawn AFTER BOSS so lens glint sits cleanly at glasses level)
  function drawBossForegroundGlint(ctx, boss, drawSize, m, t) {
    var pal = getPalette();
    var tele = boss.telegraph;
    var bodyH = Math.max(0.45, m.footY - m.bodyTopY) * drawSize;
    var glassY = (tele && typeof tele.y === 'number') ? tele.y : (boss.y - bodyH * 0.87);
    var glassX = (tele && typeof tele.x === 'number') ? tele.x : boss.x;

    if (tele && tele.type === 'prism') {
      var pProg = (typeof tele.progress === 'number')
        ? clamp(tele.progress, 0, 1)
        : ((typeof tele.pulse === 'number') ? clamp(tele.pulse, 0, 1) : ((t * 2.2) % 1));
      var gp = 0.78 + Math.sin(t * 30) * 0.22;

      ctx.save();
      // Converging cyan/gold/crimson prism charge rings around twin glasses
      var pColors = [pal.cyan, pal.gold, pal.crimson];
      for (var pr = 0; pr < 3; pr++) {
        var rPhase = (1 - ((pProg + pr * 0.33) % 1));
        var rad = 14 + rPhase * 52;
        ctx.globalAlpha = clamp((1 - rPhase) * 1.4, 0.15, 0.85);
        ctx.strokeStyle = pColors[pr];
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(glassX, glassY, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Iconic flashing twin-lens 4-point glasses glint starbursts
      var lensSpread = drawSize * 0.048;
      drawFourPointSparkle(ctx, glassX - lensSpread, glassY, 22 * gp, t * 4.5, '#ffffff', pal.ink, 2.2);
      drawFourPointSparkle(ctx, glassX + lensSpread, glassY, 22 * gp, -t * 4.5, pal.cyan, pal.ink, 2.2);
      drawFourPointSparkle(ctx, glassX - lensSpread, glassY, 10 * gp, 0, pal.gold, null, 0);
      drawFourPointSparkle(ctx, glassX + lensSpread, glassY, 10 * gp, 0, '#ffffff', null, 0);
      ctx.restore();
    } else if (boss.state === 'TELEGRAPH' || boss.state === 'MOVE_SIDE') {
      var gx = boss.x + (boss.facing || -1) * 10;
      var gp2 = 0.7 + Math.sin(t * 24) * 0.3;
      drawFourPointSparkle(ctx, gx, glassY, 18 * gp2, t * 3.5, pal.cream, pal.ink, 2);
    }
  }

  function drawBoss(ctx, state, t) {
    var boss = state && state.boss;
    if (!boss) return;

    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;
    var anims = getAnims();

    // Active animation frame from 13-frame sprite sheet
    var anim = anims[boss.anim] || anims.idle;
    var animTime = boss.animTime || 0;
    var frameIdx = anim.loop
      ? Math.floor(animTime * anim.fps) % anim.frames.length
      : Math.min(Math.floor(animTime * anim.fps), anim.frames.length - 1);
    var col = anim.frames[frameIdx];
    var m = getBossMetric(col);

    // Smoothly spring-damped scale normalization across all 13 frames
    var targetScale = m.scale || 1.0;
    if (typeof boss._visScale !== 'number' || !isFinite(boss._visScale)) {
      boss._visScale = targetScale;
    } else {
      boss._visScale += (targetScale - boss._visScale) * 0.24;
    }
    var visScale = boss._visScale;
    var drawSize = boss.size * visScale;

    // 1) Floor & sky telegraphs behind boss
    drawBossTelegraphs(ctx, boss, drawSize, m, t);

    // 2) Behind-BOSS Phase Aura (strictly behind sprite, never tinting BOSS!)
    drawBossPhaseAura(ctx, boss, drawSize, m, t);

    // 3) Contact shadow on GROUND_Y scaled dynamically with height & body width
    var heightRatio = clamp(boss.y / GY, 0.16, 1.0);
    var shadowRx = clamp((m.wNorm || 0.7) * drawSize * 0.48, 66, 128) * heightRatio;
    ctx.save();
    ctx.fillStyle = 'rgba(20, 13, 10, ' + (0.44 * heightRatio) + ')';
    ctx.beginPath();
    ctx.ellipse(boss.x, GY + 3, shadowRx, 17 * heightRatio, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4) Fiery pinball comet streaks + fading pixel-faithful rolling afterimages
    drawPinballTrails(ctx, boss, t);

    // 5) Main pixel-faithful 13-frame BOSS sprite
    var jitterX = (boss.anim === 'charge' || boss.state === 'CHARGE' || boss.state === 'TELEGRAPH' || boss.state === 'TELEGRAPH_SLAM')
      ? Math.sin(t * 72) * 5
      : 0;

    // Subtle directional flip ONLY on directional roll/prism skills (symmetric poses stay crisp!)
    var allowFlip = (boss.skillName === 'PINBALL_RICOCHET' || boss.skillName === 'PRISM_GLASSES_BEAM');
    var flipX = (allowFlip && boss.angle === 0 && boss.facing < 0) ? -1 : 1;

    // Only apply brief transient white hit-flash on damage (boss stays 100% pixel-faithful otherwise)
    var flashAlpha = (boss.hitFlash && boss.hitFlash > 0)
      ? clamp(0.45 + boss.hitFlash * 3.5, 0.45, 0.68)
      : 0;

    drawBossFrame(
      ctx,
      col,
      boss.x + jitterX,
      boss.y,
      boss.size,
      boss.scaleX,
      boss.scaleY,
      boss.angle,
      1,
      flashAlpha,
      { visScale: visScale, flipX: flipX, useMetrics: true }
    );

    // 6) External cartoon accents (NEVER altering BOSS body):
    // Orbiting cartoon dizzy stars above normalized head crown during STUN
    if (boss.state === 'STUN' || boss.anim === 'stun') {
      var crownY = boss.y - (m.footY - 0.02) * drawSize;
      ctx.save();
      for (var s = 0; s < 3; s++) {
        var sa = t * 4.5 + (s * Math.PI * 2) / 3;
        var sx = boss.x + Math.cos(sa) * 58;
        var sy = crownY + Math.sin(sa) * 14;
        var sc = 0.78 + Math.sin(sa) * 0.24;
        drawFourPointSparkle(ctx, sx, sy, 12 * sc, t * 4 + s, pal.gold, pal.ink, 2.2);
      }
      ctx.restore();
    }

    // Twin-lens prism charge or telegraph glasses glint
    drawBossForegroundGlint(ctx, boss, drawSize, m, t);
  }

  // =========================================================================
  // 3. CUPHEAD-STYLE 1930s RUBBER-HOSE PROTAGONIST
  // =========================================================================
  function drawPlayer(ctx, state, t) {
    var p = state && state.player;
    if (!p) return;

    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;
    var facing = p.facing || 1;

    // Fading Smoke-Dash trails behind player
    if (p.trails && p.trails.length > 0) {
      ctx.save();
      for (var ti = 0; ti < p.trails.length; ti++) {
        var tr = p.trails[ti];
        var ta = clamp(tr.alpha || 0.4, 0, 1);
        ctx.globalAlpha = ta * 0.65;
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 2.5;
        var rad = 14 + (1 - ta) * 12;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y - 28, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Ground contact shadow
    var airDist = Math.max(0, GY - p.y);
    var shScale = clamp(1 - airDist / 340, 0.35, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(20, 13, 10, ' + (0.38 * shScale) + ')';
    ctx.beginPath();
    ctx.ellipse(p.x, GY + 2, (p.ducking ? 26 : 22) * shScale, 6 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Smoke Bomb Dash: hero vanishes into an iconic swirling cluster of inked white-and-cyan smoke clouds!
    if (p.dashTime > 0) {
      drawSmokeDashCluster(ctx, p.x, p.y - 28, facing, t);
      return;
    }

    // Classic invulnerability blink (dims to 0.32 instead of vanishing so player stays trackable on mobile)
    var blinkAlpha = 1;
    if (p.invuln > 0 && Math.floor(p.invuln * 18) % 2 === 0) {
      blinkAlpha = 0.34;
    }

    ctx.save();
    ctx.globalAlpha = blinkAlpha;

    // Mid-Air Parry Slap pose: tucked spinning somersault + unmistakable Parry Pink ring!
    if (p.parryTimer > 0) {
      drawPlayerParryPose(ctx, p, t);
      ctx.restore();
      return;
    }

    // Compute normalized 8-way aim vector
    var aimX = (typeof p.aimX === 'number') ? p.aimX : facing;
    var aimY = (typeof p.aimY === 'number') ? p.aimY : 0;
    var aimLen = Math.hypot(aimX, aimY);
    if (aimLen < 0.01) {
      aimX = facing;
      aimY = 0;
    } else {
      aimX /= aimLen;
      aimY /= aimLen;
    }
    var aimAngle = Math.atan2(aimY, aimX);

    var runCycle = (typeof p.runPhase === 'number') ? p.runPhase : (p.runCycle || 0);
    var baseScaleX = (typeof p.squashX === 'number') ? p.squashX : (p.scaleX || 1);
    var baseScaleY = (typeof p.squashY === 'number') ? p.squashY : (p.scaleY || 1);

    var isMoving = Math.abs(p.vx || 0) > 25 && p.onGround && !p.ducking;
    var isSuper = (p.superTimer > 0) || (state.superBeam && state.superBeam.active !== false);
    var isExPose = p.exPoseTimer > 0 || isSuper;

    // Iconic 1930s Cuphead rhythmic idle bounce vs running bob
    var idleBeat = Math.sin(t * 8.5);
    var bob = p.ducking
      ? 0
      : (isMoving ? Math.abs(Math.sin(runCycle)) * -5.5 : (p.onGround ? idleBeat * 2.2 : 0));
    var sx = baseScaleX * (p.onGround && !isMoving && !p.ducking ? (1 - idleBeat * 0.03) : 1);
    var sy = baseScaleY * (p.onGround && !isMoving && !p.ducking ? (1 + idleBeat * 0.035) : 1);

    // Brief pink parry-success shimmer ring after a crisp parry bounce
    if (p.parryFlash > 0) {
      var pfRatio = clamp(p.parryFlash / 0.35, 0, 1);
      ctx.save();
      ctx.globalAlpha = pfRatio * 0.85;
      ctx.strokeStyle = pal.parryPink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 32, 26 + (1 - pfRatio) * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Radial ink speedlines behind hero during EX / Super recoil pose
    if (isExPose) {
      ctx.save();
      ctx.translate(p.x, p.y - 32);
      for (var ri = 0; ri < 10; ri++) {
        var ra = (ri * Math.PI * 2) / 10 + t * 8;
        ctx.strokeStyle = (ri % 2 === 0) ? pal.gold : pal.cyan;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ra) * 28, Math.sin(ra) * 28);
        ctx.lineTo(Math.cos(ra) * 56, Math.sin(ra) * 56);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.translate(p.x, p.y + bob);
    if (isExPose) {
      // Dramatic Cuphead arched-back recoil tilt
      ctx.rotate(-facing * 0.22);
    } else if (!p.ducking) {
      ctx.rotate(clamp((p.vx || 0) * 0.00032, -0.14, 0.14));
    }
    ctx.scale(sx, sy);

    if (p.ducking) {
      drawDuckingPlayer(ctx, p, facing, aimX, aimY, aimAngle, t);
    } else {
      drawStandingPlayer(ctx, p, facing, aimX, aimY, aimAngle, isMoving, isExPose, runCycle, t);
    }

    // Brief cartoon dizzy/hit lines right after taking damage
    if ((p.hurtAnim && p.hurtAnim > 0) || p.invuln > 0.85) {
      ctx.strokeStyle = pal.crimson;
      ctx.lineWidth = 2.5;
      for (var hz = 0; hz < 3; hz++) {
        var ha = -Math.PI * 0.75 + hz * 0.5 + Math.sin(t * 20) * 0.1;
        var hy = p.ducking ? -40 : -72;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ha) * 18, hy + Math.sin(ha) * 10);
        ctx.lineTo(Math.cos(ha) * 30, hy + Math.sin(ha) * 18);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawSmokeDashCluster(ctx, x, y, facing, t) {
    var pal = getPalette();
    ctx.save();
    ctx.translate(x, y);

    // Speed dash lines trailing behind
    ctx.strokeStyle = pal.cyan;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (var s = 0; s < 4; s++) {
      var ly = -18 + s * 12;
      ctx.beginPath();
      ctx.moveTo(-facing * 18, ly);
      ctx.lineTo(-facing * (44 + (s % 2) * 16), ly);
      ctx.stroke();
    }

    // Swirling cluster of white-and-cyan inked cartoon smoke puffs
    var puffs = [
      { ox: -14, oy: 6, r: 16, col: '#bae6fd' },
      { ox: 14, oy: 8, r: 15, col: '#f8fafc' },
      { ox: -10, oy: -12, r: 15, col: '#f8fafc' },
      { ox: 12, oy: -10, r: 16, col: '#e0f2fe' },
      { ox: 0, oy: 0, r: 21, col: '#fdf7ec' }
    ];
    for (var i = 0; i < puffs.length; i++) {
      var pf = puffs[i];
      var ang = t * 14 + i * 1.25;
      var px = pf.ox + Math.cos(ang) * 4;
      var py = pf.oy + Math.sin(ang) * 4;
      ctx.fillStyle = pf.col;
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, pf.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp cartoon sparkle inside smoke cloud
    drawFourPointSparkle(ctx, facing * 8, -4, 11, t * 10, pal.cyan, pal.ink, 2);
    ctx.restore();
  }

  function drawPlayerParryPose(ctx, p, t) {
    var pal = getPalette();
    var cx = p.x;
    var cy = p.y - 30;
    var spin = t * 24 * (p.facing || 1);

    ctx.save();
    ctx.translate(cx, cy);

    // Bright Parry Pink spinning slap ring + outer comic arcs
    var ringR = 36 + Math.sin(t * 32) * 3;
    ctx.fillStyle = 'rgba(255, 94, 168, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, ringR + 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.parryPink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.parryCore;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([14, 14]);
    ctx.lineDashOffset = -t * 160;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4 popping pink comic sparks around slap ring
    for (var i = 0; i < 4; i++) {
      var a = spin * 0.45 + (i * Math.PI) / 2;
      drawFourPointSparkle(ctx, Math.cos(a) * (ringR + 8), Math.sin(a) * (ringR + 8), 10, a, pal.parryCore, pal.ink, 2);
    }

    // Tucked spinning cartoon somersault body
    ctx.rotate(spin);
    // Shorts ball
    ctx.fillStyle = pal.crimson;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tucked boots
    ctx.fillStyle = '#c97b2c';
    ctx.beginPath();
    ctx.ellipse(-10, 14, 8, 6, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(10, 14, 8, 6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tucked cup head
    ctx.fillStyle = '#fdf7ec';
    ctx.beginPath();
    ctx.arc(0, -7, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Striped straw sticking out
    ctx.fillStyle = pal.crimson;
    ctx.fillRect(-3, -27, 6, 10);
    ctx.strokeRect(-3, -27, 6, 10);

    // Tucked white cartoon glove slapping outward
    ctx.fillStyle = '#fdf7ec';
    ctx.beginPath();
    ctx.arc(17, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawCupHead(ctx, cx, cy, facing, lookX, lookY, isExPose) {
    var pal = getPalette();

    ctx.save();
    ctx.translate(cx, cy);

    // 1) Bent red-and-white striped straw behind/top of cup
    ctx.save();
    ctx.translate(-facing * 5, -14);
    ctx.rotate(-facing * 0.25);
    // Lower straw stem
    ctx.fillStyle = '#fdf7ec';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.rect(-3.5, -14, 7, 15);
    ctx.fill();
    ctx.stroke();
    // Red stripe on stem
    ctx.fillStyle = pal.crimson;
    ctx.fillRect(-2.5, -9, 5, 4);
    // Bent upper straw tip
    ctx.translate(0, -14);
    ctx.rotate(facing * 0.65);
    ctx.fillStyle = '#fdf7ec';
    ctx.beginPath();
    ctx.rect(-3.5, -10, 7, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.crimson;
    ctx.fillRect(-2.5, -8, 5, 4);
    ctx.restore();

    // 2) Cup handle on back side
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(-facing * 15, 0, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fdf7ec';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-facing * 15, 0, 7.5, 0, Math.PI * 2);
    ctx.stroke();

    // 3) Main cup-shaped head (slightly wider rounded mug silhouette)
    ctx.fillStyle = '#fdf7ec';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, -11);
    ctx.lineTo(16, -11);
    ctx.quadraticCurveTo(17, 14, 0, 15);
    ctx.quadraticCurveTo(-17, 14, -16, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cyan liquid rim peeking inside the top of the cup
    ctx.fillStyle = pal.cyan;
    ctx.beginPath();
    ctx.ellipse(0, -11, 15.5, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 4) Expressive 1930s Fleischer pie-cut cartoon eyes
    var eyeBaseX = facing * 4.5;
    var eyeY = 0;
    var pupilOffX = clamp(lookX * 2.4, -2.5, 2.5);
    var pupilOffY = clamp(lookY * 2.2, -2.5, 2.5);

    // Back eye
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(eyeBaseX - facing * 4.5, eyeY, 5.2, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Front eye
    ctx.beginPath();
    ctx.ellipse(eyeBaseX + facing * 4.2, eyeY, 5.6, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pie-cut black pupils (classic 1930s triangular wedge cutout!)
    var eyeCenters = [eyeBaseX - facing * 4.5, eyeBaseX + facing * 4.2];
    for (var ei = 0; ei < 2; ei++) {
      var ex = eyeCenters[ei] + pupilOffX;
      var ey = eyeY + pupilOffY;
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      var wedgeStart = facing > 0 ? -0.45 : Math.PI - 0.35;
      var wedgeEnd = facing > 0 ? 0.35 : Math.PI + 0.45;
      ctx.arc(ex, ey, 3.1, wedgeEnd, wedgeStart + Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }

    // Cute crimson cartoon button nose
    ctx.fillStyle = pal.crimson;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(facing * 9.5, 5, 3.6, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Confident cartoon grin (or open shout during EX/Super)
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2;
    if (isExPose) {
      ctx.fillStyle = pal.crimson;
      ctx.beginPath();
      ctx.ellipse(facing * 3, 10, 4.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(facing * 3.5, 8.5, 4.2, 0.15, Math.PI - 0.15);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAimingArmAndMuzzle(ctx, shoulderX, shoulderY, aimAngle, muzzleFlash, isExPose, t) {
    var pal = getPalette();
    var armLen = isExPose ? 24 : 21;
    var handX = shoulderX + Math.cos(aimAngle) * armLen;
    var handY = shoulderY + Math.sin(aimAngle) * armLen;

    // Rubber-hose black ink arm
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // White cartoon finger-gun glove
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(aimAngle);

    ctx.fillStyle = '#fdf7ec';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    // Palm + pointing finger silhouette
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pointing index finger barrel
    traceRoundedRect(ctx, 2, -3.5, 11, 5.2, 2.5);
    ctx.fill();
    ctx.stroke();

    // Raised thumb hammer
    traceRoundedRect(ctx, -2, -9, 4.5, 6.5, 2);
    ctx.fill();
    ctx.stroke();

    // Lively cyan/white cartoon muzzle-flash star when shooting
    if (muzzleFlash > 0) {
      var mfScale = clamp(muzzleFlash * 10, 0.65, 1.35);
      ctx.save();
      ctx.translate(18, -1);
      drawStarPolygon(ctx, 0, 0, 6, 15 * mfScale, 5.5 * mfScale, t * 24);
      ctx.fillStyle = pal.cyan;
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      drawStarPolygon(ctx, 0, 0, 6, 8.5 * mfScale, 3.5 * mfScale, -t * 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawStandingPlayer(ctx, p, facing, aimX, aimY, aimAngle, isMoving, isExPose, runCycle, t) {
    var pal = getPalette();
    var legPhase = isMoving ? runCycle : 0;
    var leftStride = isMoving ? Math.sin(legPhase) * 14 : (p.onGround ? -5 : -9);
    var rightStride = isMoving ? -Math.sin(legPhase) * 14 : (p.onGround ? 5 : 9);
    var leftLift = isMoving ? Math.max(0, -Math.cos(legPhase)) * 9 : (p.onGround ? 0 : 7);
    var rightLift = isMoving ? Math.max(0, Math.cos(legPhase)) * 9 : (p.onGround ? 0 : 4);

    // 1) Back rubber-hose arm swinging
    var backArmSwing = isMoving ? -Math.sin(legPhase) * 10 : Math.sin(t * 8.5) * 3;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-facing * 6, -30);
    ctx.quadraticCurveTo(-facing * 14, -22 + backArmSwing * 0.4, -facing * 16 + backArmSwing * 0.4, -15);
    ctx.stroke();

    // Back white cartoon glove
    ctx.fillStyle = '#fdf7ec';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-facing * 16 + backArmSwing * 0.4, -15, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2) Rubber-hose legs & chunky 1930s boots
    var legs = [
      { hipX: -4, footX: leftStride, footY: -leftLift },
      { hipX: 4, footX: rightStride, footY: -rightLift }
    ];
    for (var li = 0; li < legs.length; li++) {
      var lg = legs[li];
      // Noodle leg
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lg.hipX, -15);
      ctx.quadraticCurveTo(lg.hipX + lg.footX * 0.35, -7 - lg.footY * 0.5, lg.footX, lg.footY - 5);
      ctx.stroke();

      // Oversized vintage cartoon boot
      ctx.fillStyle = '#c97b2c';
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(lg.footX + facing * 3, lg.footY - 4.5, 9.5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3) Black rubber-hose torso + vintage crimson/navy shorts
    ctx.fillStyle = '#1d1512';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;
    traceRoundedRect(ctx, -10, -35, 20, 18, 6);
    ctx.fill();
    ctx.stroke();

    // Classic vibrant Cuphead shorts with two cream buttons
    ctx.fillStyle = pal.crimson;
    traceRoundedRect(ctx, -11.5, -22, 23, 12, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.cream;
    ctx.beginPath();
    ctx.arc(-3.5, -17, 2.2, 0, Math.PI * 2);
    ctx.arc(4.5, -17, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 4) Cup head with angled striped straw & pie-cut eyes
    drawCupHead(ctx, 0, -47, facing, aimX, aimY, isExPose);

    // 5) EX/Super chest energy flare
    if (isExPose) {
      drawFourPointSparkle(ctx, facing * 8, -28, 16 + Math.sin(t * 36) * 4, t * 12, pal.cyan, pal.ink, 2);
    }

    // 6) Front aiming finger-gun arm + muzzle flash
    drawAimingArmAndMuzzle(ctx, facing * 5, -28, aimAngle, p.muzzleFlash || 0, isExPose, t);
  }

  function drawDuckingPlayer(ctx, p, facing, aimX, aimY, aimAngle, t) {
    var pal = getPalette();

    // Low crouched chunky boots tucked directly under body
    ctx.fillStyle = '#c97b2c';
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(-9, -5, 9.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(9, -5, 9.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Squashed crimson shorts close to ground
    ctx.fillStyle = pal.crimson;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -12, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Low tucked cup head (total top around y = -36 so high laser cleanly sails overhead!)
    ctx.save();
    ctx.scale(1.06, 0.92);
    drawCupHead(ctx, facing * 2, -26, facing, aimX, 0, false);
    ctx.restore();

    // Aiming arm straight forward from crouched height
    var duckAngle = facing > 0 ? 0 : Math.PI;
    drawAimingArmAndMuzzle(ctx, facing * 9, -18, duckAngle, p.muzzleFlash || 0, false, t);
  }

  // =========================================================================
  // 4. CUPHEAD WEAPONS: PEASHOOTER, EX MEGA BLAST & SUPER ART I BEAM
  // (Fallback renderers used only if window.SGB.CupheadHero is unavailable)
  // =========================================================================
  function drawFallbackBullets(ctx, state, t) {
    var bullets = state && state.bullets;
    if (bullets && bullets.length > 0) {
      for (var i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        if (!b) continue;
        if (b.kind === 'ex') {
          drawExMegaBlast(ctx, b, t);
        } else {
          drawPeashooterDart(ctx, b);
        }
      }
    }
  }

  function drawFallbackSuperBeam(ctx, state, t) {
    var sb = state && state.superBeam;
    if (sb && sb.active !== false && (sb.life === undefined || sb.life > 0)) {
      drawSuperArtBeam(ctx, sb, state, t);
    }
  }

  function drawPeashooterDart(ctx, b) {
    var pal = getPalette();
    var ang = (typeof b.angle === 'number') ? b.angle : Math.atan2(b.vy || 0, b.vx || 1);

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);

    // Subtle trailing energy wake
    ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-8, -5.5);
    ctx.lineTo(-8, 5.5);
    ctx.closePath();
    ctx.fill();

    // Iconic Cuphead cyan teardrop energy dart with crisp black ink outline
    ctx.fillStyle = pal.cyan;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.quadraticCurveTo(6, -9, -13, -4);
    ctx.lineTo(-17, 0);
    ctx.lineTo(-13, 4);
    ctx.quadraticCurveTo(6, 9, 15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright white inner core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(3, 0, 7.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawExMegaBlast(ctx, b, t) {
    var pal = getPalette();
    var r = b.r || 32;
    var ang = Math.atan2(b.vy || 0, b.vx || 1);
    var spin = t * 14;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Outer cyan-gold aura glow
    ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
    ctx.fill();

    // Swept flame tail behind fireball
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = pal.cyan;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.lineTo(-r * 1.9, -r * 0.25);
    ctx.lineTo(-r * 1.35, 0);
    ctx.lineTo(-r * 2.05, r * 0.28);
    ctx.lineTo(0, r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Spinning inked jagged cyan-gold comic star fireball
    drawStarPolygon(ctx, 0, 0, 10, r * 1.18, r * 0.74, spin);
    ctx.fillStyle = pal.cyan;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Counter-rotating gold flame core
    drawStarPolygon(ctx, 0, 0, 8, r * 0.82, r * 0.46, -spin * 1.3);
    ctx.fillStyle = pal.gold;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Blazing white center
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSuperArtBeam(ctx, sb, state, t) {
    var C = getConst();
    var pal = getPalette();
    var p = state.player || { x: 240, y: C.GROUND_Y, facing: 1 };
    var ox = (sb.x !== undefined) ? sb.x : ((sb.ox !== undefined) ? sb.ox : p.x);
    var oy = (sb.y !== undefined) ? sb.y : ((sb.oy !== undefined) ? sb.oy : (p.y - 34));
    var dir = sb.dir || sb.facing || (typeof sb.angle === 'number' ? (Math.cos(sb.angle) >= 0 ? 1 : -1) : (p.facing || 1));

    // Super Art I dramatic charge-up flash sphere before torrent erupts
    if (sb.flashTimer && sb.flashTimer > 0) {
      var fp = clamp(1 - sb.flashTimer / 0.14, 0, 1);
      ctx.save();
      ctx.translate(ox, oy);
      // Converging comic speedlines
      for (var fl = 0; fl < 12; fl++) {
        var fa = (fl * Math.PI * 2) / 12 + t * 12;
        ctx.strokeStyle = (fl % 2 === 0) ? pal.cyan : pal.gold;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(fa) * (95 - fp * 45), Math.sin(fa) * (95 - fp * 45));
        ctx.lineTo(Math.cos(fa) * (42 - fp * 14), Math.sin(fa) * (42 - fp * 14));
        ctx.stroke();
      }
      drawStarPolygon(ctx, 0, 0, 10, 48 * (0.65 + fp * 0.65), 24 * (0.65 + fp * 0.65), t * 18);
      ctx.fillStyle = pal.cyan;
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 20 * (0.7 + fp * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // Smooth open/close height envelope
    var env = 1;
    if (typeof sb.timer === 'number' && sb.duration) {
      var prog = clamp(sb.timer / sb.duration, 0, 1);
      env = prog < 0.1 ? (prog / 0.1) : (prog > 0.85 ? (1 - prog) / 0.15 : 1);
    } else if (typeof sb.life === 'number' && sb.maxLife) {
      var rem = clamp(sb.life / sb.maxLife, 0, 1);
      env = rem < 0.15 ? (rem / 0.15) : (rem > 0.88 ? (1 - rem) / 0.12 : 1);
    }
    env = clamp(env, 0.18, 1);

    var beamLen = C.CANVAS_W + 100;
    var baseHalfH = (sb.halfHeight || ((sb.height || sb.h || 112) * 0.5)) * env;

    // Detect impact point on boss (show sparkling impact cloud when hitX is inside the stage)
    var impactX;
    var impactY = sb.hitY !== undefined ? sb.hitY : oy;
    if (typeof sb.hitX === 'number' && sb.hitX > 24 && sb.hitX < C.CANVAS_W - 24) {
      impactX = sb.hitX;
    } else if (sb.hitX === undefined && state.boss) {
      var boss = state.boss;
      var inFront = dir > 0 ? (boss.x > ox - 40) : (boss.x < ox + 40);
      var bossMidY = boss.y - boss.size * 0.46;
      if (inFront && Math.abs(bossMidY - oy) < boss.size * 0.65) {
        impactX = boss.x;
        impactY = oy;
      }
    }

    ctx.save();
    ctx.translate(ox, oy);
    if (dir < 0) ctx.scale(-1, 1);

    // 1) Outer luminous cyan aura
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(0, -baseHalfH * 1.45, beamLen, baseHalfH * 2.9);

    // 2) Undulating 1930s inked outer cartoon wave torrent
    var segs = 28;
    var step = beamLen / segs;
    ctx.beginPath();
    ctx.moveTo(0, -baseHalfH * 0.55);
    for (var i = 1; i <= segs; i++) {
      var bx = i * step;
      var waveTop = -baseHalfH + Math.sin(i * 0.9 - t * 34) * (8 * env);
      ctx.lineTo(bx, waveTop);
    }
    for (var j = segs; j >= 0; j--) {
      var bx2 = j * step;
      var waveBot = baseHalfH + Math.cos(j * 0.9 - t * 34) * (8 * env);
      ctx.lineTo(bx2, waveBot);
    }
    ctx.closePath();
    ctx.fillStyle = pal.cyan;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 3) Inner bright cream-cyan layer
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(0, -baseHalfH * 0.64, beamLen, baseHalfH * 1.28);

    // 4) Pulsing sizzling white-gold core
    var coreH = baseHalfH * (0.36 + Math.sin(t * 48) * 0.08);
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(0, -coreH, beamLen, coreH * 2);

    // 5) Traveling comic energy rings along beam
    var ringSpan = 135;
    var ringShift = (t * 980) % ringSpan;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 3.5;
    for (var rx = ringShift; rx < beamLen; rx += ringSpan) {
      ctx.beginPath();
      ctx.ellipse(rx, 0, 12, baseHalfH * 0.88, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 6) Origin flared cartoon energy burst at player chest/hands
    drawStarPolygon(ctx, 8, 0, 10, baseHalfH * 1.35, baseHalfH * 0.65, t * 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.restore();

    // 7) Sparkling cartoon impact cloud where Super Beam strikes the BOSS
    if (impactX !== undefined) {
      ctx.save();
      ctx.translate(impactX, impactY);
      drawStarPolygon(ctx, 0, 0, 12, (62 + Math.sin(t * 42) * 10) * env, 32 * env, -t * 10);
      ctx.fillStyle = pal.gold;
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      drawStarPolygon(ctx, 0, 0, 8, 36 * env, 18 * env, t * 16);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }
  }

  // =========================================================================
  // 5. UNMISTAKABLE PARRY PINK, GRAVITY VORTEX, GEYSERS & 1930s HAZARDS
  // =========================================================================
  function drawVortex(ctx, state, t) {
    var v = state && state.vortex;
    if (!v || !v.active) return;

    var pal = getPalette();
    var vx = (typeof v.x === 'number') ? v.x : 640;
    var vy = (typeof v.y === 'number') ? v.y : 365;
    var rad = v.radius || 190;
    var intensity = (typeof v.intensity === 'number')
      ? clamp(v.intensity, 0.12, 1)
      : clamp((v.timer || 0.25) / Math.max(0.1, v.duration || 1.0), 0.18, 1);

    ctx.save();
    ctx.translate(vx, vy);

    // 1) Deep swirling plum-purple layered gravity field aura (zero per-frame radial gradient!)
    ctx.fillStyle = 'rgba(245, 184, 46, ' + (0.11 * intensity) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 1.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(126, 34, 206, ' + (0.26 * intensity) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 12, 48, ' + (0.52 * intensity) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // 2) Inward-pulling cartoon gravity wind streaks rushing toward center
    ctx.lineCap = 'round';
    for (var wi = 0; wi < 10; wi++) {
      var wProg = (t * 1.9 + wi * 0.1) % 1;
      var wAng = (wi * Math.PI * 2) / 10 + t * 0.8;
      var rOuter = rad * (1.28 - wProg * 0.96);
      var rInner = Math.max(20, rOuter - 34 * (1 - wProg * 0.5));
      ctx.globalAlpha = Math.sin(wProg * Math.PI) * 0.85 * intensity;
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(wAng) * rOuter, Math.sin(wAng) * rOuter);
      ctx.lineTo(Math.cos(wAng) * rInner, Math.sin(wAng) * rInner);
      ctx.stroke();

      ctx.strokeStyle = (wi % 2 === 0) ? pal.gold : '#e9d5ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(wAng) * rOuter, Math.sin(wAng) * rOuter);
      ctx.lineTo(Math.cos(wAng) * rInner, Math.sin(wAng) * rInner);
      ctx.stroke();
    }
    ctx.globalAlpha = intensity;

    // 3) 3 multi-layered inked purple-gold cartoon spiral arms
    var spin = -t * 5.2;
    for (var arm = 0; arm < 3; arm++) {
      var baseA = spin + (arm * Math.PI * 2) / 3;
      ctx.beginPath();
      for (var st = 0; st <= 18; st++) {
        var u = st / 18;
        var a = baseA + u * Math.PI * 1.45;
        var sr = (14 + u * rad * 0.78) * (0.8 + intensity * 0.25);
        var px = Math.cos(a) * sr;
        var py = Math.sin(a) * sr;
        if (st === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = (arm % 2 === 0) ? '#a855f7' : pal.gold;
      ctx.lineWidth = 5.2;
      ctx.stroke();
    }

    // 4) Orbiting vintage cartoon stars around gravity horizon
    for (var os = 0; os < 5; os++) {
      var oa = -t * 3.8 + (os * Math.PI * 2) / 5;
      var orad = rad * (0.42 + (os % 2) * 0.26) * (0.75 + intensity * 0.25);
      drawFourPointSparkle(
        ctx,
        Math.cos(oa) * orad,
        Math.sin(oa) * orad,
        10 + (os % 2) * 4,
        oa * 2,
        (os % 2 === 0) ? pal.gold : pal.cream,
        pal.ink,
        2
      );
    }

    // 5) Pulsing inked black-hole singularity core
    var coreR = (20 + Math.sin(t * 28) * 3.5) * (0.75 + intensity * 0.35);
    ctx.fillStyle = pal.ink;
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#e9d5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.58, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawGeysers(ctx, state, t) {
    var list = state && state.geysers;
    if (!list || list.length === 0) return;

    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;

    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (!g) continue;
      var gx = g.x || 640;
      var gy = (typeof g.y === 'number') ? g.y : GY;
      var gw = g.w || 64;
      var warnDur = (typeof g.warnDur === 'number') ? g.warnDur : 0.6;
      var activeDur = (typeof g.activeDur === 'number') ? g.activeDur : 0.52;
      var fadeDur = (typeof g.fadeDur === 'number') ? g.fadeDur : 0.25;
      var timer = g.timer || 0;
      var mainCol = g.color || pal.crimson;

      ctx.save();
      if (timer < warnDur) {
        // Telegraph: bubbling glowing floor crack + subtle vertical danger rails
        var wp = clamp(timer / Math.max(0.01, warnDur), 0, 1);
        var pulse = 0.72 + Math.sin(t * 32) * 0.28;

        // Vertical dashed warning rails showing exact eruption column
        ctx.strokeStyle = 'rgba(245, 184, 46, ' + (0.45 * wp + 0.2) + ')';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 9]);
        ctx.lineDashOffset = t * 140;
        ctx.beginPath();
        ctx.moveTo(gx - gw * 0.48, gy - (g.maxH || 270));
        ctx.lineTo(gx - gw * 0.48, gy);
        ctx.moveTo(gx + gw * 0.48, gy - (g.maxH || 270));
        ctx.lineTo(gx + gw * 0.48, gy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Widening glowing magma crack on stage floor
        ctx.fillStyle = pal.ink;
        ctx.beginPath();
        ctx.ellipse(gx, gy + 1, gw * (0.45 + wp * 0.25), 11, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = mainCol;
        ctx.beginPath();
        ctx.ellipse(gx, gy + 1, gw * (0.36 + wp * 0.2), 7.5 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = pal.gold;
        ctx.beginPath();
        ctx.ellipse(gx, gy + 1, gw * (0.2 + wp * 0.14), 4, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bubbling energy/magma blisters popping out of crack
        for (var b = 0; b < 4; b++) {
          var bp = (t * 3.8 + b * 0.25 + i * 0.17) % 1;
          var bx = gx + (b - 1.5) * (gw * 0.22);
          var by = gy - 4 - bp * (28 + wp * 34);
          var br = (4.5 + (b % 2) * 3) * (1 - bp * 0.55);
          ctx.fillStyle = (b % 2 === 0) ? pal.gold : mainCol;
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Active eruption & fade: towering inked crimson-gold cartoon energy pillar!
        var actT = timer - warnDur;
        var alpha = actT > activeDur ? clamp(1 - (actT - activeDur) / Math.max(0.01, fadeDur), 0, 1) : 1;
        var h = (typeof g.curH === 'number' && g.curH > 0) ? g.curH : (g.maxH || 270);
        if (h < 8 || alpha <= 0.02) {
          ctx.restore();
          continue;
        }
        var halfW = gw * 0.5 * (0.72 + alpha * 0.28);

        ctx.globalAlpha = alpha;
        // Soft fiery glow behind pillar
        ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
        ctx.fillRect(gx - halfW * 1.45, gy - h - 18, halfW * 2.9, h + 22);

        // Undulating 1930s cartoon outer crimson-inked wave column
        var segs = 12;
        var stepY = h / segs;
        ctx.beginPath();
        ctx.moveTo(gx - halfW * 1.1, gy + 2);
        for (var s1 = 1; s1 <= segs; s1++) {
          var py1 = gy - s1 * stepY;
          var waveL = Math.sin(s1 * 1.15 - t * 32 + i) * 7;
          ctx.lineTo(gx - halfW + waveL, py1);
        }
        for (var s2 = segs; s2 >= 0; s2--) {
          var py2 = gy - s2 * stepY;
          var waveR = Math.cos(s2 * 1.15 - t * 32 + i) * 7;
          ctx.lineTo(gx + halfW + waveR, py2);
        }
        ctx.closePath();
        ctx.fillStyle = mainCol;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Inner amber-gold torrent
        ctx.fillStyle = pal.gold;
        ctx.fillRect(gx - halfW * 0.62, gy - h + 6, halfW * 1.24, Math.max(0, h - 4));

        // Sizzling cream-white core
        var coreW = halfW * (0.34 + Math.sin(t * 48 + i) * 0.07);
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(gx - coreW, gy - h + 10, coreW * 2, Math.max(0, h - 8));

        // Churning scalloped cartoon cap burst cloud at top of geyser
        drawStarPolygon(ctx, gx, gy - h, 10, halfW * 1.38, halfW * 0.78, t * 8 + i);
        ctx.fillStyle = pal.gold;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        drawStarPolygon(ctx, gx, gy - h, 6, halfW * 0.78, halfW * 0.42, -t * 10);
        ctx.fillStyle = '#fffbeb';
        ctx.fill();

        // Glowing inked floor base ring
        ctx.fillStyle = pal.gold;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.ellipse(gx, gy + 1, halfW * 1.28, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawHazards(ctx, state, t) {
    if (!state) return;
    drawGeysers(ctx, state, t);
    drawShockwaves(ctx, state.shockwaves, t);
    drawProjectiles(ctx, state.projectiles, t);
    drawParryObjects(ctx, state.parryObjects, t);
    drawLasers(ctx, state.lasers, t);
    drawCounterOrbs(ctx, state.orbs, t);
  }

  function drawShockwaves(ctx, list, t) {
    if (!list || list.length === 0) return;
    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;

    for (var i = 0; i < list.length; i++) {
      var sw = list[i];
      if (sw.parried) continue;
      var w = sw.w || 38;
      var h = sw.h || 46;
      var dir = (sw.vx || 0) >= 0 ? 1 : -1;
      var yBase = sw.y || GY;
      var isPink = !!sw.parryable;

      if (isPink) {
        drawParryPinkAura(ctx, sw.x, yBase - h * 0.55, Math.max(w, h) * 0.62, t);
      }

      ctx.save();
      ctx.translate(sw.x, yBase);
      if (dir < 0) ctx.scale(-1, 1);

      // Stylized 1930s curled comic wave crest (crisp 2-tone cel-shaded fill, zero per-wave gradient!)
      ctx.beginPath();
      ctx.moveTo(-w * 0.68, 0);
      ctx.quadraticCurveTo(-w * 0.15, -h * 1.15, w * 0.52, -h * 1.05);
      ctx.quadraticCurveTo(w * 0.85, -h * 0.92, w * 0.44, -h * 0.48);
      ctx.quadraticCurveTo(w * 0.62, -h * 0.2, w * 0.58, 0);
      ctx.closePath();

      ctx.fillStyle = isPink ? pal.parryPink : pal.crimson;
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Upper cel-shaded crest band
      ctx.fillStyle = isPink ? '#f472b6' : pal.amber;
      ctx.beginPath();
      ctx.moveTo(-w * 0.34, -h * 0.32);
      ctx.quadraticCurveTo(0, -h * 0.96, w * 0.46, -h * 0.92);
      ctx.quadraticCurveTo(w * 0.62, -h * 0.78, w * 0.30, -h * 0.42);
      ctx.closePath();
      ctx.fill();

      // Inner stylized comic foam curl accent
      ctx.fillStyle = isPink ? pal.parryCore : pal.cream;
      ctx.beginPath();
      ctx.arc(w * 0.36, -h * 0.84, w * 0.16, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawProjectiles(ctx, list, t) {
    if (!list || list.length === 0) return;
    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;

    for (var i = 0; i < list.length; i++) {
      var pr = list[i];
      if (pr.parried) continue;
      var r = pr.r || 34;
      var isPink = !!pr.parryable;

      // Ground landing telegraph shadow ellipse (skip low floor-skimmers so they stay clean)
      if (pr.kind !== 'floor_spark' && (pr.warnTime > 0 || pr.y < GY - 24)) {
        ctx.save();
        ctx.fillStyle = isPink ? 'rgba(255, 94, 168, 0.28)' : 'rgba(245, 158, 11, 0.24)';
        ctx.beginPath();
        ctx.ellipse(pr.x, GY + 1, r * 0.9, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Top-of-screen cartoon warning badge + dashed drop line while warnTime > 0
      if (pr.warnTime > 0) {
        // Position cleanly below top HUD and foreground curtain gold-fringed valance
        var badgeY = 128;
        var pulse = 1 + Math.sin(t * 28) * 0.1;

        ctx.save();
        // Vertical dashed drop path
        ctx.strokeStyle = isPink ? 'rgba(255, 94, 168, 0.72)' : 'rgba(245, 184, 46, 0.72)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 9]);
        ctx.lineDashOffset = -t * 140;
        ctx.beginPath();
        ctx.moveTo(pr.x, badgeY + 24);
        ctx.lineTo(pr.x, GY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Cartoon warning badge circle + downward pointer
        ctx.translate(pr.x, badgeY);
        ctx.scale(pulse, pulse);

        ctx.fillStyle = isPink ? pal.parryPink : pal.crimson;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-12, 16);
        ctx.lineTo(0, 29);
        ctx.lineTo(12, 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isPink ? pal.parryPink : pal.gold;
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Crisp "!" glyph inside badge (zero emoji)
        ctx.fillStyle = isPink ? pal.parryCore : pal.ink;
        ctx.font = '900 22px "Arial Black", Impact, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, 1);
        ctx.restore();
        continue;
      }

      // Active projectile
      if (isPink) {
        // UNMISTAKABLE CUPHEAD PARRY PINK for ALL parryable: true projectiles
        drawParryPinkAura(ctx, pr.x, pr.y, r, t);
        ctx.save();
        ctx.translate(pr.x, pr.y);

        if (pr.kind === 'prism_shard') {
          var pAng = Math.atan2(pr.vy || 0, pr.vx || 1);
          ctx.rotate(pAng);
          ctx.beginPath();
          ctx.moveTo(r * 1.45, 0);
          ctx.lineTo(0, -r * 0.75);
          ctx.lineTo(-r * 1.25, 0);
          ctx.lineTo(0, r * 0.75);
          ctx.closePath();
          ctx.fillStyle = pal.parryPink;
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 3.2;
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.fillStyle = pal.parryCore;
          ctx.beginPath();
          ctx.moveTo(r * 0.9, 0);
          ctx.lineTo(0, -r * 0.35);
          ctx.lineTo(-r * 0.65, 0);
          ctx.lineTo(0, r * 0.35);
          ctx.closePath();
          ctx.fill();
        } else if (pr.kind === 'star' || pr.kind === 'ring_orb') {
          ctx.rotate(pr.rot || t * 5);
          drawStarPolygon(ctx, 0, 0, 5, r * 1.15, r * 0.56, 0);
          ctx.fillStyle = pal.parryPink;
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 3.2;
          ctx.lineJoin = 'round';
          ctx.stroke();

          drawStarPolygon(ctx, 0, 0, 5, r * 0.58, r * 0.28, 0);
          ctx.fillStyle = pal.parryCore;
          ctx.fill();
        } else if (pr.kind === 'floor_spark' || pr.kind === 'debris') {
          ctx.rotate(pr.rot || t * 9);
          drawStarPolygon(ctx, 0, 0, 7, r * 1.18, r * 0.62, 0);
          ctx.fillStyle = pal.parryPink;
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 3.2;
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.fillStyle = pal.parryCore;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.rotate(pr.rot || t * 5);
          drawStarPolygon(ctx, 0, 0, 10, r * 1.06, r * 0.88, 0);
          ctx.fillStyle = pal.parryPink;
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 3.4;
          ctx.stroke();

          ctx.fillStyle = pal.parryCore;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-r * 0.2, -r * 0.2, r * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (pr.kind === 'ring_orb') {
        // Faceted rotating glowing crimson-gold star-orb
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.fillStyle = 'rgba(245, 184, 46, 0.28)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(pr.rot || t * 6);
        drawStarPolygon(ctx, 0, 0, 8, r * 1.14, r * 0.66, 0);
        ctx.fillStyle = pal.crimson;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();

        drawStarPolygon(ctx, 0, 0, 4, r * 0.72, r * 0.34, Math.PI * 0.25);
        ctx.fillStyle = pal.gold;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (pr.kind === 'debris') {
        // Spinning cartoon jagged bolt/spark debris from wall crash
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(pr.rot || t * 11);

        ctx.fillStyle = 'rgba(245, 158, 11, 0.26)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r * 1.15, -r * 0.2);
        ctx.lineTo(r * 0.25, -r * 1.05);
        ctx.lineTo(-r * 0.95, -r * 0.55);
        ctx.lineTo(-r * 1.1, r * 0.45);
        ctx.lineTo(r * 0.1, r * 1.05);
        ctx.lineTo(r * 0.85, r * 0.65);
        ctx.closePath();
        ctx.fillStyle = pal.amber;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();

        drawFourPointSparkle(ctx, 0, 0, r * 0.62, -t * 8, '#fffbeb', pal.ink, 1.5);
        ctx.restore();
      } else if (pr.kind === 'floor_spark') {
        // Crackling ground-skimming amber-gold electric lightning ball
        ctx.save();
        ctx.translate(pr.x, pr.y);

        ctx.fillStyle = 'rgba(250, 204, 21, 0.30)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.55, 0, Math.PI * 2);
        ctx.fill();

        drawStarPolygon(ctx, 0, 0, 6, r * 1.28, r * 0.56, t * 16);
        ctx.fillStyle = pal.gold;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (pr.kind === 'prism_shard') {
        // Elongated diamond prism crystal dart aligned with velocity
        var sAng = Math.atan2(pr.vy || 0, pr.vx || 1);
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(sAng);

        ctx.beginPath();
        ctx.moveTo(r * 1.5, 0);
        ctx.lineTo(0, -r * 0.72);
        ctx.lineTo(-r * 1.25, 0);
        ctx.lineTo(0, r * 0.72);
        ctx.closePath();
        ctx.fillStyle = pal.crimson;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Bright faceted cream-gold crystal upper edge
        ctx.beginPath();
        ctx.moveTo(r * 1.35, 0);
        ctx.lineTo(0, -r * 0.58);
        ctx.lineTo(-r * 0.85, 0);
        ctx.closePath();
        ctx.fillStyle = pal.gold;
        ctx.fill();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.ellipse(r * 0.2, -r * 0.14, r * 0.42, r * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // Regular non-parryable barrage ball: pixel-faithful mini roll-ball (frame 10) framed with warm amber inked ring
        ctx.save();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 1.02, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = pal.amber;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, r * 1.02, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (sheetReady) {
          drawBossFrame(ctx, 10, pr.x, pr.y + r, r * 2.02, 1, 1, pr.rot || 0, 0.98, 0, { useMetrics: false });
        } else {
          ctx.save();
          ctx.fillStyle = pal.amber;
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(pr.x, pr.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  function drawParryObjects(ctx, list, t) {
    if (!list || list.length === 0) return;
    var pal = getPalette();

    for (var i = 0; i < list.length; i++) {
      var po = list[i];
      if (po.parried) continue;
      var r = po.r || 22;

      drawParryPinkAura(ctx, po.x, po.y, r, t);

      ctx.save();
      ctx.translate(po.x, po.y);
      ctx.rotate(po.rot || t * 3.5);

      if (po.kind === 'pink_orb') {
        ctx.fillStyle = pal.parryPink;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = pal.parryCore;
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.25, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Default: iconic 5-point Cuphead Parry Pink cartoon star
        drawStarPolygon(ctx, 0, 0, 5, r * 1.15, r * 0.54, 0);
        ctx.fillStyle = pal.parryPink;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.stroke();

        drawStarPolygon(ctx, 0, 0, 5, r * 0.58, r * 0.26, 0);
        ctx.fillStyle = pal.parryCore;
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawLasers(ctx, list, t) {
    if (!list || list.length === 0) return;
    var C = getConst();
    var pal = getPalette();
    var GY = C.GROUND_Y;

    for (var i = 0; i < list.length; i++) {
      var ls = list[i];
      var ang = (typeof ls.curAngle === 'number') ? ls.curAngle : (ls.angle || 0);
      var dx = Math.cos(ang);
      var dy = Math.sin(ang);
      var beamDist = 1650;
      if (dy > 0.03 && ls.oy < GY) {
        beamDist = Math.min(1650, (GY - ls.oy) / dy);
      }
      var ex = ls.ox + dx * beamDist;
      var ey = ls.oy + dy * beamDist;

      ctx.save();
      if (ls.timer < ls.warnDur) {
        // Animated warning aim ray
        var ratio = clamp(ls.timer / Math.max(0.01, ls.warnDur), 0, 1);
        var warnPulse = 0.65 + Math.sin(t * 36) * 0.35;

        ctx.strokeStyle = 'rgba(20, 13, 10, 0.55)';
        ctx.lineWidth = 7;
        ctx.setLineDash([16, 12]);
        ctx.lineDashOffset = -t * 220;
        ctx.beginPath();
        ctx.moveTo(ls.ox, ls.oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.strokeStyle = (Math.floor(t * 20) % 2 === 0) ? pal.crimson : pal.cream;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(ls.ox, ls.oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        // Charging lens star converging at origin
        var chargeR = 36 * (1 - ratio * 0.55);
        ctx.strokeStyle = pal.crimson;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ls.ox, ls.oy, chargeR, 0, Math.PI * 2);
        ctx.stroke();
        drawFourPointSparkle(ctx, ls.ox, ls.oy, 22 * warnPulse, t * 7, pal.cream, pal.ink, 2.2);
      } else {
        // Active firing laser: thick inked vermilion + gold middle + sizzling white core
        var fireProg = clamp((ls.timer - ls.warnDur) / Math.max(0.01, ls.fireDur), 0, 1);
        var widthEnv = fireProg < 0.08 ? (fireProg / 0.08) : (fireProg > 0.9 ? (1 - fireProg) / 0.1 : 1);
        var wobble = 1 + Math.sin(t * 52) * 0.08;
        // Keep high_duck beam slightly trimmer so ducking clearance underneath is visually unmistakable
        var modeScale = (ls.sweepMode === 'high_duck') ? 0.82 : 1.0;
        var scaleW = widthEnv * wobble * modeScale;

        ctx.lineCap = 'round';
        // Outer ink outline
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 46 * scaleW;
        ctx.beginPath();
        ctx.moveTo(ls.ox, ls.oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Vermilion outer beam
        ctx.strokeStyle = pal.crimson;
        ctx.lineWidth = 36 * scaleW;
        ctx.beginPath();
        ctx.moveTo(ls.ox, ls.oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Vintage gold middle layer
        ctx.strokeStyle = pal.gold;
        ctx.lineWidth = 22 * scaleW;
        ctx.beginPath();
        ctx.moveTo(ls.ox, ls.oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Sizzling cream-white core
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 10 * scaleW;
        ctx.beginPath();
        ctx.moveTo(ls.ox, ls.oy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Comic concentric rings rushing down the beam
        ctx.save();
        ctx.translate(ls.ox, ls.oy);
        ctx.rotate(ang);
        var ringGap = 118;
        var ringOff = (t * 880) % ringGap;
        ctx.strokeStyle = pal.cream;
        ctx.lineWidth = 3;
        var maxRingX = Math.min(1400, beamDist - 12);
        for (var rx = 44 + ringOff; rx < maxRingX; rx += ringGap) {
          ctx.beginPath();
          ctx.ellipse(rx, 0, 7, 23 * scaleW, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Animated 8-point lens flare star on origin
        drawStarPolygon(ctx, ls.ox, ls.oy, 8, 34 * scaleW, 13 * scaleW, t * 14);
        ctx.fillStyle = pal.gold;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3;
        ctx.stroke();
        drawFourPointSparkle(ctx, ls.ox, ls.oy, 20 * scaleW, -t * 10, '#ffffff', null, 0);

        // Blazing animated floor scorch fountain at exact GROUND_Y intersection
        if (dy > 0.03) {
          var hitDist = (GY - ls.oy) / dy;
          var gx = ls.ox + dx * hitDist;
          if (hitDist > 0 && gx > -20 && gx < C.CANVAS_W + 20) {
            // Molten floor hotspot glow
            ctx.fillStyle = 'rgba(245, 158, 11, 0.38)';
            ctx.beginPath();
            ctx.ellipse(gx, GY + 1, 46 * scaleW, 12 * scaleW, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#fffbeb';
            ctx.strokeStyle = pal.ink;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(gx, GY, 22 * scaleW, 6.5 * scaleW, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Twin comic starburst flares
            drawStarPolygon(ctx, gx, GY - 6, 8, 34 * scaleW, 14 * scaleW, t * 18);
            ctx.fillStyle = pal.crimson;
            ctx.fill();
            ctx.strokeStyle = pal.ink;
            ctx.lineWidth = 2.8;
            ctx.stroke();

            drawStarPolygon(ctx, gx, GY - 5, 6, 20 * scaleW, 9 * scaleW, -t * 14);
            ctx.fillStyle = pal.gold;
            ctx.fill();

            // 6 arcing molten cartoon sparks spraying upward from scorch fountain
            for (var spk = 0; spk < 6; spk++) {
              var spProg = (t * 4.4 + spk * 0.17) % 1;
              var spDir = (spk % 2 === 0 ? -1 : 1) * (18 + (spk % 3) * 16);
              var spX = gx + spDir * spProg;
              var spY = GY - 4 - (72 * spProg - 52 * spProg * spProg);
              var spR = (4.5 - spProg * 2.5) * scaleW;
              ctx.fillStyle = (spk % 2 === 0) ? '#fffbeb' : pal.gold;
              ctx.strokeStyle = pal.ink;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.arc(spX, spY, Math.max(1.2, spR), 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          }
        }
      }
      ctx.restore();
    }
  }

  function drawCounterOrbs(ctx, list, t) {
    if (!list || list.length === 0) return;
    var pal = getPalette();

    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      // Blink gently when close to expiring
      if (o.life < 1.6 && Math.floor(t * 14) % 2 === 0) continue;

      var r = o.r || 16;
      var pulse = 1 + Math.sin(t * 9 + i) * 0.1;

      ctx.save();
      ctx.translate(o.x, o.y);

      // Pulsing cream-gold shine halo
      ctx.fillStyle = 'rgba(245, 184, 46, 0.30)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Inked vintage golden star-coin
      ctx.fillStyle = pal.gold;
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner coin rim
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // Crisp 4-point star emblem in center
      drawFourPointSparkle(ctx, 0, 0, r * 0.56, t * 2.4, pal.cream, pal.ink, 1.8);

      ctx.restore();
    }
  }

  // =========================================================================
  // 6. CARTOON SMOKE PUFFS, COMIC PARTICLES & INKED POPUPS
  // =========================================================================
  function drawEffects(ctx, state, t) {
    if (!state) return;
    var pal = getPalette();

    // Cartoon smoke puffs (state.smokePuffs or state.smokes)
    var smokes = state.smokePuffs || state.smokes;
    if (smokes && smokes.length > 0) {
      ctx.save();
      for (var si = 0; si < smokes.length; si++) {
        var sm = smokes[si];
        var maxL = sm.maxLife || 0.5;
        var ratio = clamp((sm.life || 0) / maxL, 0, 1);
        var baseR = sm.r || sm.size || 16;
        var endR = sm.maxR || (baseR * 1.65);
        var rad = lerp(baseR, endR, 1 - ratio);
        ctx.globalAlpha = ratio * (sm.alpha !== undefined ? sm.alpha : 0.85);
        ctx.fillStyle = sm.color || pal.cream;
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Comic burst & Cuphead 4-petal impact cross-spark particles
    var particles = state.particles;
    var hero = SGB.CupheadHero;
    var hasHitSpark = !!(hero && typeof hero.drawHitSpark === 'function');
    if (particles && particles.length > 0) {
      ctx.save();
      for (var pi = 0; pi < particles.length; pi++) {
        var pt = particles[pi];
        var pMax = pt.maxLife || 0.65;
        var pRatio = clamp((pt.life || 0) / pMax, 0, 1);
        var pr = (pt.r || pt.size || 4.5) * (0.45 + pRatio * 0.65);

        if ((pt.shape === 'spark' || pt.kind === 'spark') && hasHitSpark) {
          hero.drawHitSpark(ctx, pt.x, pt.y, pRatio, pt.color || pal.cyan);
        } else if (pt.shape === 'star' || pt.kind === 'star') {
          if (hasHitSpark && pRatio > 0.35 && (pt.color === '#38bdf8' || pt.color === '#f5b82e' || pt.color === '#ff5ea8')) {
            ctx.save();
            ctx.translate(pt.x, pt.y);
            ctx.scale(0.68, 0.68);
            hero.drawHitSpark(ctx, 0, 0, pRatio, pt.color);
            ctx.restore();
          } else {
            ctx.globalAlpha = pRatio;
            drawFourPointSparkle(ctx, pt.x, pt.y, pr * 1.9, (pt.rot || 0) + t * 8, pt.color || pal.gold, pal.ink, 1.8);
            drawFourPointSparkle(ctx, pt.x, pt.y, pr * 0.9, (pt.rot || 0) + t * 8, '#ffffff', null, 0);
          }
        } else {
          ctx.globalAlpha = pRatio;
          ctx.fillStyle = pt.color || pal.cream;
          ctx.strokeStyle = pal.ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Inked pop-up callouts (state.floatTexts + optional state.comicBursts)
    drawCalloutList(ctx, state.floatTexts, false);
    drawCalloutList(ctx, state.comicBursts, true);
  }

  function drawCalloutList(ctx, list, forceBurst) {
    if (!list || list.length === 0) return;
    var pal = getPalette();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (var i = 0; i < list.length; i++) {
      var ft = list[i];
      var maxL = ft.maxLife || 0.85;
      var life = ft.life !== undefined ? ft.life : maxL;
      var age = maxL - life;
      var alpha = clamp(life / (maxL * 0.35), 0, 1);
      var pop = age < 0.14 ? easeOutBack(age / 0.14) : 1;
      var scale = (ft.scale || 1) * pop;
      var rawText = String(ft.text || '');
      var upperKey = rawText.trim().toUpperCase();
      var isBurst = !!(forceBurst || ft.burst || ft.big || COMIC_SFX_WORDS[upperKey]);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.x, ft.y);
      ctx.rotate(isBurst ? -0.095 : -0.04);
      ctx.scale(scale, scale);

      if (isBurst) {
        // Bold tilted vintage comic starburst backing for onomatopoeia (WHAM!, BOING!, CRASH!, ZAP!, BOOM!, PARRY!)
        var burstRx = Math.max(46, rawText.length * 9.5 + 16);
        drawStarPolygon(ctx, 0, 0, 10, burstRx, burstRx * 0.56, 0.22);
        ctx.fillStyle = (upperKey === 'PARRY!') ? pal.parryCore : pal.cream;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 3.6;
        ctx.lineJoin = 'round';
        ctx.stroke();

        drawStarPolygon(ctx, 0, 0, 10, burstRx * 0.78, burstRx * 0.44, 0.22);
        ctx.strokeStyle = (upperKey === 'PARRY!') ? pal.parryPink : pal.gold;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      var fontSize = isBurst ? 27 : 22;
      var font = '900 ' + fontSize + 'px "Arial Black", "PingFang SC", "Microsoft YaHei", sans-serif';
      drawInkedText(ctx, rawText, 0, 0, font, ft.color || pal.gold, isBurst ? 6.5 : 5.5, 2.8);
      ctx.restore();
    }
    ctx.restore();
  }

  // =========================================================================
  // 7. FULL-SCREEN CUPHEAD BANNERS (INTRO, PHASE CUT-IN, KNOCKOUT!)
  // =========================================================================
  function drawIntroBanner(ctx, state, t) {
    var intro = state && state.intro;
    if (!intro || !intro.active) return;

    var C = getConst();
    var pal = getPalette();
    var dur = intro.duration || 1.6;
    var timer = intro.timer || 0;
    var p = clamp(timer / dur, 0, 1);

    var isSecondHalf = (intro.stage === 2) || (p >= 0.52);
    var localP = isSecondHalf ? clamp((p - 0.52) / 0.48, 0, 1) : clamp(p / 0.52, 0, 1);

    var mainText = intro.text || (isSecondHalf ? '准备... 开打！' : '好戏开场！');
    var subText = intro.subText || (isSecondHalf ? 'WALLOP!' : 'A SWELL BATTLE IS SURELY BREWING');

    var scaleIn = localP < 0.28 ? easeOutBack(localP / 0.28) : (localP > 0.85 ? clamp((1 - localP) / 0.15, 0, 1) : 1);
    var alpha = localP > 0.85 ? clamp((1 - localP) / 0.15, 0, 1) : 1;

    ctx.save();
    ctx.translate(C.CANVAS_W * 0.5, C.CANVAS_H * 0.43);
    ctx.globalAlpha = alpha;

    // Radial vintage ink burst lines behind banner
    ctx.save();
    ctx.rotate(t * 0.65);
    var rays = 16;
    for (var i = 0; i < rays; i++) {
      var a = (i * Math.PI * 2) / rays;
      ctx.strokeStyle = (i % 2 === 0) ? 'rgba(246, 234, 212, 0.72)' : 'rgba(245, 184, 46, 0.65)';
      ctx.lineWidth = (i % 2 === 0) ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 145, Math.sin(a) * 90);
      ctx.lineTo(Math.cos(a) * 320, Math.sin(a) * 200);
      ctx.stroke();
    }
    ctx.restore();

    ctx.rotate(isSecondHalf ? -0.075 : -0.045);
    ctx.scale(scaleIn, scaleIn);

    // Vintage theater placard ribbon
    var bannerW = isSecondHalf ? 540 : 470;
    var bannerH = 122;
    ctx.fillStyle = pal.ink;
    traceRoundedRect(ctx, -bannerW * 0.5 + 8, -bannerH * 0.5 + 8, bannerW, bannerH, 16);
    ctx.fill();

    ctx.fillStyle = isSecondHalf ? pal.crimson : pal.cream;
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 5;
    traceRoundedRect(ctx, -bannerW * 0.5, -bannerH * 0.5, bannerW, bannerH, 16);
    ctx.fill();
    ctx.stroke();

    // Inner vintage pinstripe frame
    ctx.strokeStyle = isSecondHalf ? pal.gold : pal.crimson;
    ctx.lineWidth = 3;
    traceRoundedRect(ctx, -bannerW * 0.5 + 10, -bannerH * 0.5 + 10, bannerW - 20, bannerH - 20, 10);
    ctx.stroke();

    // Main comic title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var fillCol = isSecondHalf ? pal.gold : pal.crimson;
    drawInkedText(ctx, mainText, 0, -6, '900 62px "Arial Black", "PingFang SC", "Microsoft YaHei", sans-serif', fillCol, 9, 4);

    // Sub placard caption
    drawInkedText(ctx, subText, 0, 42, '900 18px "Arial Black", Impact, sans-serif', pal.cream, 4.5, 2);

    ctx.restore();
  }

  function drawCutInBanner(ctx, state, t) {
    var cutIn = state && state.cutIn;
    if (!cutIn || !cutIn.active) return;

    var C = getConst();
    var pal = getPalette();
    var dur = cutIn.duration || 1.5;
    var p = clamp((cutIn.timer || 0) / dur, 0, 1);
    var slide = p < 0.18 ? easeOutBack(p / 0.18) : (p > 0.82 ? clamp((1 - p) / 0.18, 0, 1) : 1);
    var alpha = p > 0.84 ? clamp((1 - p) / 0.16, 0, 1) : 1;

    var phase = cutIn.phase || (state.boss && state.boss.phase) || 2;
    var isP3 = phase >= 3;
    var title = cutIn.title || (isP3 ? 'PHASE III · 终极暴走' : 'PHASE II · 重力过载');
    var subtitle = cutIn.subtitle || (isP3
      ? '狂暴三连压顶 · 双重反弹滚压 · 弹幕终极过载'
      : '全技能提速 · 球形滚压反弹 · 连环压顶解锁');

    var cy = C.CANVAS_H * 0.36;
    var barH = 154;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Vintage dark cinema strip with bold gold & crimson edges
    ctx.fillStyle = 'rgba(20, 13, 10, 0.90)';
    ctx.fillRect(0, cy - barH * 0.5, C.CANVAS_W, barH);

    // Animated diagonal comic stripes inside strip
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, cy - barH * 0.5, C.CANVAS_W, barH);
    ctx.clip();
    ctx.fillStyle = isP3 ? 'rgba(220, 38, 38, 0.18)' : 'rgba(245, 184, 46, 0.12)';
    var stShift = (t * 160) % 72;
    for (var sx = -100 + stShift; sx < C.CANVAS_W + 120; sx += 72) {
      ctx.beginPath();
      ctx.moveTo(sx, cy - barH * 0.5);
      ctx.lineTo(sx + 30, cy - barH * 0.5);
      ctx.lineTo(sx - 20, cy + barH * 0.5);
      ctx.lineTo(sx - 50, cy + barH * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Jagged comic starburst edges top & bottom of cinema strip
    ctx.fillStyle = isP3 ? pal.crimson : pal.gold;
    ctx.fillRect(0, cy - barH * 0.5, C.CANVAS_W, 7);
    ctx.fillRect(0, cy + barH * 0.5 - 7, C.CANVAS_W, 7);
    ctx.fillStyle = pal.ink;
    ctx.fillRect(0, cy - barH * 0.5 - 3, C.CANVAS_W, 3);
    ctx.fillRect(0, cy + barH * 0.5, C.CANVAS_W, 3);

    // Inked vintage medallion framing pixel-faithful boss_avatar.webp (NO filters/tints!)
    var avX = lerp(-90, 260, clamp(slide, 0, 1.06));
    ctx.save();
    ctx.translate(avX, cy);

    // Rotating comic starburst backing behind medallion
    drawStarPolygon(ctx, 0, 0, 14, 78, 63, t * 1.4);
    ctx.fillStyle = isP3 ? pal.crimson : pal.gold;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Cream ring border
    ctx.fillStyle = pal.cream;
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pixel-faithful boss avatar inside clip circle
    if (avatarReady && bossAvatar) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(bossAvatar, -56, -56, 112, 112);
      ctx.restore();
    }

    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Phase callout text sliding from right
    var textX = lerp(C.CANVAS_W + 60, 362, clamp(slide, 0, 1.04));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    drawInkedText(
      ctx,
      title,
      textX,
      cy - 16,
      '900 46px "Arial Black", "PingFang SC", "Microsoft YaHei", sans-serif',
      isP3 ? '#fda4af' : pal.gold,
      8,
      4
    );
    drawInkedText(
      ctx,
      subtitle,
      textX + 2,
      cy + 34,
      '800 22px "PingFang SC", "Microsoft YaHei", sans-serif',
      pal.cream,
      5,
      2
    );

    ctx.restore();
  }

  function drawKnockoutBanner(ctx, state, t) {
    var ko = state && state.knockout;
    if (!ko || !ko.active) return;

    var C = getConst();
    var pal = getPalette();
    var timer = ko.timer || 0;
    var dur = ko.duration || 1.7;
    var p = clamp(timer / dur, 0, 1);

    ctx.save();

    // 1) Brief dramatic camera flash on instant knockout
    if (timer < 0.16) {
      ctx.fillStyle = 'rgba(255, 252, 240, ' + (1 - timer / 0.16) * 0.72 + ')';
      ctx.fillRect(0, 0, C.CANVAS_W, C.CANVAS_H);
    }

    // 2) Screen-wide rotating Cuphead vintage sunburst
    ctx.save();
    ctx.translate(C.CANVAS_W * 0.5, C.CANVAS_H * 0.5);
    ctx.rotate(t * 0.55);
    var wedges = 16;
    var sunburstAlpha = clamp(p * 4, 0, 1) * 0.22;
    for (var i = 0; i < wedges; i++) {
      var a0 = (i / wedges) * Math.PI * 2;
      var a1 = a0 + (Math.PI / wedges);
      ctx.fillStyle = (i % 2 === 0)
        ? 'rgba(245, 184, 46, ' + sunburstAlpha + ')'
        : 'rgba(246, 234, 212, ' + (sunburstAlpha * 0.85) + ')';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 920, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3) Giant tilted inked "完胜！" + "KNOCKOUT!" comic stamp with punch-in bounce
    var punch = timer < 0.32 ? easeOutBack(timer / 0.32) : (1 + Math.sin(timer * 10) * 0.025);
    ctx.translate(C.CANVAS_W * 0.5, C.CANVAS_H * 0.46);
    ctx.rotate(-0.085);
    ctx.scale(punch, punch);

    // Comic starburst plate behind stamp
    drawStarPolygon(ctx, 0, 4, 16, 295, 225, t * 0.35);
    ctx.fillStyle = pal.crimson;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.stroke();

    drawStarPolygon(ctx, 0, 4, 16, 265, 200, t * 0.35);
    ctx.fillStyle = pal.cream;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    var mainStamp = ko.text || '完胜！';
    var subStamp = ko.subText || 'KNOCKOUT!';
    drawInkedText(ctx, mainStamp, 0, -24, '900 102px "Arial Black", "PingFang SC", "Microsoft YaHei", sans-serif', pal.gold, 13, 6);
    drawInkedText(ctx, subStamp, 0, 56, '900 54px "Arial Black", Impact, sans-serif', pal.crimson, 10, 4);

    // Twinkling comic victory stars around stamp
    var starCoords = [[-250, -90], [260, -82], [-235, 95], [248, 88], [0, -142]];
    for (var si = 0; si < starCoords.length; si++) {
      var sc = starCoords[si];
      drawFourPointSparkle(ctx, sc[0], sc[1], 18 + Math.sin(t * 10 + si) * 4, t * 3 + si, pal.gold, pal.ink, 2.5);
    }

    ctx.restore();
  }

  // =========================================================================
  // 8. OPTIMIZED 1930s FILM GRAIN, SUBTLE VIGNETTE & OCCASIONAL SCRATCH
  // =========================================================================
  function drawFilmOverlay(ctx, t) {
    var C = getConst();
    var W = C.CANVAS_W;
    var H = C.CANVAS_H;

    // 1) Pre-generated tileable 128x128 film grain (skipped on mobile/low-fill mode for locked 60fps!)
    if (!isLowFillMode && grainPattern) {
      var frame24 = Math.floor(t * 24);
      var ox = (frame24 * 47) % 128;
      var oy = (frame24 * 83) % 128;
      ctx.save();
      ctx.globalAlpha = 0.036;
      ctx.translate(-ox, -oy);
      ctx.fillStyle = grainPattern;
      ctx.fillRect(ox, oy, W + 128, H + 128);
      ctx.restore();
    }

    // 2) Subtle outer-edge radial vignette (already baked into bgCacheP1/bgCacheRage when painted stage active!)
    if (vignetteGrad && !bgCacheP1 && !bgCacheRage) {
      ctx.fillStyle = vignetteGrad;
      ctx.fillRect(0, 0, W, H);
    }

    // 3) Occasional 1-2px vertical vintage film scratch line flickering briefly (near-zero cost)
    var scratchSlot = Math.floor(t * 18);
    if (scratchSlot % 43 === 0) {
      var sx = ((scratchSlot * 271) % (W - 160)) + 80;
      ctx.fillStyle = 'rgba(246, 234, 212, 0.14)';
      ctx.fillRect(sx, 0, 1.5, H);
    } else if (scratchSlot % 67 === 0) {
      var sx2 = ((scratchSlot * 193) % (W - 160)) + 80;
      ctx.fillStyle = 'rgba(20, 13, 10, 0.14)';
      ctx.fillRect(sx2, 0, 1.5, H);
    }
  }

  // =========================================================================
  // ADAPTIVE SHARP BACKING RESOLUTION & PUBLIC API
  // =========================================================================
  function acquire2dContext(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    var ctx = null;
    try {
      ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    } catch (e) {
      ctx = null;
    }
    if (!ctx) {
      try {
        ctx = canvas.getContext('2d', { alpha: false });
      } catch (e2) {
        ctx = null;
      }
    }
    if (!ctx) {
      ctx = canvas.getContext('2d');
    }
    return ctx;
  }

  function syncResolution(stageEl) {
    var C = getConst();
    var targetEl = stageEl || (mainCanvas && mainCanvas.parentElement) || mainCanvas;
    var cssW = C.CANVAS_W;

    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      var rect = targetEl.getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        // Use max(w, h) so CSS rotate(90deg) forced-landscape correctly uses its full visual stage width!
        cssW = Math.max(rect.width, rect.height);
      }
    } else if (typeof global !== 'undefined' && typeof global.innerWidth === 'number') {
      cssW = global.innerWidth;
    }

    var minWin = (typeof global !== 'undefined' && typeof global.innerWidth === 'number' && typeof global.innerHeight === 'number')
      ? Math.min(global.innerWidth, global.innerHeight)
      : cssW;

    // Portrait phones (<=520px CSS stage width) render at crisp 960x540 (0.75x = >2.4x retina sharp, -44% fill-rate!)
    var nextScale = (cssW <= 520) ? 0.75 : 1.0;
    var targetW = Math.round(C.CANVAS_W * nextScale);
    var targetH = Math.round(C.CANVAS_H * nextScale);

    renderScale = nextScale;
    isLowFillMode = (nextScale < 1.0) || (minWin <= 520);

    if (mainCanvas && (mainCanvas.width !== targetW || mainCanvas.height !== targetH)) {
      mainCanvas.width = targetW;
      mainCanvas.height = targetH;
      // Rebuild context pattern/gradients cleanly after backing-store resize
      if (mainCtx) {
        buildVignette(mainCtx);
        buildCachedGradients(mainCtx);
        if (grainCanvas && typeof mainCtx.createPattern === 'function') {
          grainPattern = mainCtx.createPattern(grainCanvas, 'repeat');
        }
      }
    }

    return {
      width: targetW,
      height: targetH,
      renderScale: renderScale,
      lowFill: isLowFillMode
    };
  }

  function getRenderScale() {
    return renderScale;
  }

  function init(canvasOrCtx) {
    var C = getConst();
    if (canvasOrCtx && typeof canvasOrCtx.getContext === 'function') {
      mainCanvas = canvasOrCtx;
      mainCtx = acquire2dContext(mainCanvas);
    } else if (canvasOrCtx && typeof canvasOrCtx.save === 'function') {
      mainCtx = canvasOrCtx;
      mainCanvas = canvasOrCtx.canvas || null;
    } else if (typeof document !== 'undefined') {
      mainCanvas = document.getElementById('gameCanvas');
      mainCtx = acquire2dContext(mainCanvas);
    }

    if (mainCanvas) {
      if (mainCanvas.width !== C.CANVAS_W) mainCanvas.width = C.CANVAS_W;
      if (mainCanvas.height !== C.CANVAS_H) mainCanvas.height = C.CANVAS_H;
    }

    initOffscreenFlash();
    buildFilmGrain(mainCtx);
    buildVignette(mainCtx);
    buildCachedGradients(mainCtx);
    syncResolution(mainCanvas && mainCanvas.parentElement);
    loadImages();

    phaseBlend = 1;
    lastRenderTime = 0;
    return !!mainCtx;
  }

  function isReady() {
    return !!(sheetReady && bossSheet && bossSheet.complete && bossSheet.naturalWidth > 0);
  }

  function render(arg1, arg2) {
    var C = getConst();
    var ctx = mainCtx;
    var state = arg1;
    var customCtx = false;

    // Support both Renderer.render(state) and Renderer.render(ctx, state)
    if (arg2 !== undefined && arg1 && typeof arg1.save === 'function') {
      ctx = arg1;
      state = arg2;
      customCtx = (ctx !== mainCtx);
      if (!vignetteGrad) buildVignette(ctx);
      if (!spotlightGrad || !slamBeamGrad) buildCachedGradients(ctx);
      if (!grainPattern && grainCanvas && typeof ctx.createPattern === 'function') {
        grainPattern = ctx.createPattern(grainCanvas, 'repeat');
      }
    }

    if (!ctx) {
      init();
      ctx = mainCtx;
      if (!ctx) return;
    }

    // Apply adaptive backing-resolution transform so all drawing stays strictly in 1280x720 logical space
    var effScale = renderScale;
    if (customCtx && ctx.canvas && ctx.canvas.width > 0) {
      effScale = ctx.canvas.width / C.CANVAS_W;
    }
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(effScale, 0, 0, effScale, 0, 0);
    }

    state = state || {};
    var nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
    var t = (typeof state.elapsed === 'number' && state.elapsed > 0)
      ? state.elapsed
      : ((typeof state.time === 'number' && state.time > 0) ? state.time : nowSec);
    if (state.gameState === 'START' || state.gameState === 'INTRO') {
      // Keep idle carnival animation smooth even while elapsed is 0 on START screen
      t = nowSec;
    }
    lastRenderTime = t;

    // Camera shake support (handles both flat shakeTime/shakeMag and nested state.shake)
    var shakeX = 0;
    var shakeY = 0;
    if (state.shakeTime > 0 && state.shakeMag > 0) {
      shakeX = (Math.random() - 0.5) * state.shakeMag * 2;
      shakeY = (Math.random() - 0.5) * state.shakeMag * 2;
    } else if (state.shake) {
      if (typeof state.shake.x === 'number' || typeof state.shake.y === 'number') {
        shakeX = state.shake.x || 0;
        shakeY = state.shake.y || 0;
      } else if (state.shake.time > 0 && state.shake.mag > 0) {
        shakeX = (Math.random() - 0.5) * state.shake.mag * 2;
        shakeY = (Math.random() - 0.5) * state.shake.mag * 2;
      }
    }

    ctx.save();
    if (shakeX !== 0 || shakeY !== 0) {
      ctx.translate(shakeX, shakeY);
    }

    // Layered 1930s Cuphead render order (delegating Cuphead hero & weapons to SGB.CupheadHero)
    var hero = SGB.CupheadHero;
    var isDyingOrLost = (state.gameState === 'DYING' || state.gameState === 'LOSE');

    drawArena(ctx, state, t);
    drawFloorDecals(ctx, state, t);
    drawVortex(ctx, state, t);
    drawBoss(ctx, state, t);
    drawHazards(ctx, state, t);

    if (hero && typeof hero.drawBullets === 'function') {
      hero.drawBullets(ctx, state, t);
    } else {
      drawFallbackBullets(ctx, state, t);
    }

    if (hero && typeof hero.drawSuperBeam === 'function') {
      hero.drawSuperBeam(ctx, state, t);
    } else {
      drawFallbackSuperBeam(ctx, state, t);
    }

    if (isDyingOrLost) {
      if (hero && typeof hero.drawDeathGhost === 'function') {
        hero.drawDeathGhost(ctx, state, t);
      }
    } else if (hero && typeof hero.drawPlayer === 'function') {
      hero.drawPlayer(ctx, state, t);
    } else {
      drawPlayer(ctx, state, t);
    }

    drawEffects(ctx, state, t);

    // Foreground theater proscenium curtain (4-edge strips skipping 61% transparent interior)
    drawProsceniumCurtain(ctx);

    // Lightweight vintage film finish (skips grain fill on mobile; vignette pre-baked in bgCache)
    drawFilmOverlay(ctx, t);

    // Brief dramatic screen flash (Phase Shift, Super Art, Hurt, Knockout)
    if (state.screenFlash && state.screenFlash > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(state.screenFlash * 1.85, 0, 0.36);
      ctx.fillStyle = state.screenFlashColor || '#fff7e6';
      ctx.fillRect(0, 0, C.CANVAS_W, C.CANVAS_H);
      ctx.restore();
    }

    // Full-screen Cuphead theatrical banners
    drawIntroBanner(ctx, state, t);
    drawCutInBanner(ctx, state, t);
    drawKnockoutBanner(ctx, state, t);

    ctx.restore();
  }

  SGB.Renderer = {
    init: init,
    render: render,
    isReady: isReady,
    preloadAll: preloadAll,
    syncResolution: syncResolution,
    getRenderScale: getRenderScale
  };
})(window);
