(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  SGB.CONST = {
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

  SGB.BOSS_ANIMS = {
    idle: { frames: [0, 1, 0, 2], fps: 5, loop: true },
    charge: { frames: [3, 4], fps: 8, loop: true },
    air_drop: { frames: [5, 6, 5, 7], fps: 12, loop: true },
    smash: { frames: [8, 9], fps: 10, loop: false },
    roll: { frames: [10], fps: 1, loop: true },
    stun: { frames: [11, 12], fps: 5, loop: true }
  };

  // Pixel-exact 13-frame normalization metrics measured from assets/boss_sheet.webp (320x320 tiles, alpha > 20).
  // Stun frames (11, 12) isolate the main sitting body excluding detached overhead stars/halo.
  SGB.BOSS_FRAME_METRICS = [
    { anchorX: 0.4953, footY: 0.9688, bodyTopY: 0.0781, centerY: 0.5234, scale: 1.00, wNorm: 0.8313, hNorm: 0.8938 }, // 0: idle_1
    { anchorX: 0.4953, footY: 0.9688, bodyTopY: 0.0781, centerY: 0.5234, scale: 1.00, wNorm: 0.8344, hNorm: 0.8938 }, // 1: idle_2
    { anchorX: 0.4953, footY: 0.9688, bodyTopY: 0.0781, centerY: 0.5234, scale: 1.00, wNorm: 0.8406, hNorm: 0.8938 }, // 2: idle_3
    { anchorX: 0.4891, footY: 0.9469, bodyTopY: 0.1219, centerY: 0.5344, scale: 1.03, wNorm: 0.7625, hNorm: 0.8281 }, // 3: charge_1
    { anchorX: 0.4891, footY: 0.9469, bodyTopY: 0.1219, centerY: 0.5344, scale: 1.03, wNorm: 0.7625, hNorm: 0.8281 }, // 4: charge_2
    { anchorX: 0.4969, footY: 0.9406, bodyTopY: 0.1031, centerY: 0.5219, scale: 1.09, wNorm: 0.7906, hNorm: 0.8406 }, // 5: air_drop_1
    { anchorX: 0.4953, footY: 0.9406, bodyTopY: 0.1156, centerY: 0.5281, scale: 1.10, wNorm: 0.8094, hNorm: 0.8281 }, // 6: air_drop_2
    { anchorX: 0.4984, footY: 0.9281, bodyTopY: 0.1031, centerY: 0.5156, scale: 1.10, wNorm: 0.8063, hNorm: 0.8281 }, // 7: air_drop_3
    { anchorX: 0.4953, footY: 0.9375, bodyTopY: 0.1594, centerY: 0.5484, scale: 1.06, wNorm: 0.8594, hNorm: 0.7813 }, // 8: smash_1
    { anchorX: 0.4984, footY: 0.9344, bodyTopY: 0.2656, centerY: 0.6000, scale: 1.08, wNorm: 0.8781, hNorm: 0.6719 }, // 9: smash_2
    { anchorX: 0.4938, footY: 0.9031, bodyTopY: 0.0969, centerY: 0.5000, scale: 1.11, wNorm: 0.7156, hNorm: 0.8094 }, // 10: roll_ball
    { anchorX: 0.4844, footY: 0.9344, bodyTopY: 0.1625, centerY: 0.5484, scale: 1.18, wNorm: 0.8063, hNorm: 0.7750 }, // 11: stun_1
    { anchorX: 0.4844, footY: 0.9344, bodyTopY: 0.1625, centerY: 0.5484, scale: 1.18, wNorm: 0.8063, hNorm: 0.7750 }  // 12: stun_2
  ];

  SGB.DIFFICULTY = {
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

  SGB.QUOTES = {
    phase1: '“刚拉开大幕就吃瘪？我的重力好戏才刚热身呢！”',
    phase2: '“二阶段刚把发条拧紧，你的小茶杯怎么就开始冒烟了？”',
    phase3: '“离谢幕只差半步之遥——可惜天降霸主绝不手软！”',
    slam: '“泰山压顶滋味如何？粉色冲击波可是用来起跳招架的！”',
    roll: '“全速滚压从不踩刹车，空中轻拍粉色星星才能华丽越过！”',
    laser: '“眼镜死光专治发呆！高光束记得下蹲，低光束快起跳！”',
    barrage: '“漫天空投暗藏玄机，盯紧安全缺口，顺手拍碎粉色球攒牌！”',
    vortex: '“连引力漩涡都挣不脱？星爆里的粉色星星拍一下就能翻盘！”',
    bounce: '“弹球连环大跳可不讲道理！盯紧落点弧线，趁弹起时从底下钻过！”',
    geyser: '“地缝冒泡就快闪开！裂地喷泉冲天的时候可没有落脚处！”',
    finale: '“三阶段引力过载就是压轴大戏——稳住节奏，连拍粉色星就能通关！”'
  };

  SGB.STORAGE_KEY = 'sgb_cuphead_best_v1';

  // Resilient asset loader: bounded concurrency, Cache API persistence, multi-CDN failover
  var NET_CACHE_NAME = 'sgb-assets-v6';
  var NET_BACKOFF_MS = [0, 350, 900, 1800, 3000];
  var GH_REPO_SLUG = 'Rikka06/sky-gravity-boss@main';

  function stripLeadingSlash(relPath) {
    return String(relPath || '').replace(/^\.?\//, '');
  }

  function guessMime(relPath) {
    var low = String(relPath || '').toLowerCase().split('?')[0];
    if (low.indexOf('.webp') === low.length - 5) return 'image/webp';
    if (low.indexOf('.png') === low.length - 4) return 'image/png';
    if (low.indexOf('.jpg') === low.length - 4 || low.indexOf('.jpeg') === low.length - 5) return 'image/jpeg';
    if (low.indexOf('.mp3') === low.length - 4) return 'audio/mpeg';
    if (low.indexOf('.ogg') === low.length - 4) return 'audio/ogg';
    return 'application/octet-stream';
  }

  function buildCandidates(relPath) {
    var clean = stripLeadingSlash(relPath);
    var sep = relPath.indexOf('?') === -1 ? '?' : '&';
    var isGhPages = typeof global.location !== 'undefined' &&
      global.location &&
      /github\.io$/i.test(String(global.location.hostname || ''));

    if (isGhPages) {
      return [
        relPath,
        'https://cdn.jsdelivr.net/gh/' + GH_REPO_SLUG + '/games/sky-gravity-boss/' + clean,
        'https://fastly.jsdelivr.net/gh/' + GH_REPO_SLUG + '/games/sky-gravity-boss/' + clean,
        relPath + sep + 'r=3',
        relPath + sep + 'r=4'
      ];
    }
    return [
      relPath,
      relPath + sep + 'r=1',
      relPath + sep + 'r=2',
      relPath + sep + 'r=3',
      relPath + sep + 'r=4'
    ];
  }

  function runPool(items, concurrency, fn) {
    var list = Array.isArray(items) ? items : [];
    var len = list.length;
    if (len === 0) return Promise.resolve([]);
    var limit = Math.max(1, Math.min(len, Number(concurrency) || 1));
    var results = new Array(len);
    var nextIdx = 0;

    function worker() {
      if (nextIdx >= len) return Promise.resolve();
      var idx = nextIdx++;
      return Promise.resolve()
        .then(function () { return fn(list[idx], idx); })
        .then(function (val) {
          results[idx] = val;
          return worker();
        });
    }

    var workers = [];
    for (var w = 0; w < limit; w++) {
      workers.push(worker());
    }
    return Promise.all(workers).then(function () {
      return results;
    });
  }

  function readFromCache(cacheKey) {
    if (!global.caches || typeof global.caches.open !== 'function') {
      return Promise.resolve(null);
    }
    try {
      return global.caches.open(NET_CACHE_NAME)
        .then(function (cache) { return cache.match(cacheKey); })
        .then(function (resp) {
          if (!resp || !resp.ok) return null;
          return resp.arrayBuffer();
        })
        .then(function (buf) {
          return (buf && buf.byteLength > 0) ? buf : null;
        })
        .catch(function () { return null; });
    } catch (_) {
      return Promise.resolve(null);
    }
  }

  function writeToCache(cacheKey, buf, relPath) {
    if (!global.caches || typeof global.caches.open !== 'function' || typeof global.Response !== 'function') {
      return;
    }
    try {
      var copy = buf.slice(0);
      var resp = new global.Response(copy, {
        status: 200,
        headers: { 'Content-Type': guessMime(relPath) }
      });
      global.caches.open(NET_CACHE_NAME)
        .then(function (cache) { return cache.put(cacheKey, resp); })
        .catch(function () {});
    } catch (_) {}
  }

  function fetchBufferOnce(url, timeoutMs) {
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
        reject(new Error('Fetch timeout: ' + url));
      }, timeoutMs);

      var isExternal = /^https?:\/\//i.test(url);
      var fetchOpts = { mode: isExternal ? 'cors' : 'same-origin' };
      if (controller) fetchOpts.signal = controller.signal;

      var p;
      try {
        p = global.fetch(url, fetchOpts);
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
          if (!buf || buf.byteLength === 0) throw new Error('Empty response');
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

  function delayMs(ms) {
    if (!ms || ms <= 0) return Promise.resolve();
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function fetchArrayBufferResilient(relPath, opts) {
    var o = opts || {};
    var retries = o.retries !== undefined ? o.retries : 4;
    var timeoutMs = o.timeoutMs !== undefined ? o.timeoutMs : 16000;
    var onRetry = typeof o.onRetry === 'function' ? o.onRetry : null;
    var cacheKey = stripLeadingSlash(relPath);

    return readFromCache(cacheKey).then(function (cachedBuf) {
      if (cachedBuf) return cachedBuf;
      if (typeof global.fetch !== 'function') {
        return Promise.reject(new Error('fetch unavailable'));
      }

      var candidates = buildCandidates(relPath);
      var attempt = 0;

      function tryNext() {
        var url = candidates[Math.min(attempt, candidates.length - 1)];
        var wait = attempt > 0
          ? NET_BACKOFF_MS[Math.min(attempt, NET_BACKOFF_MS.length - 1)]
          : 0;

        return delayMs(wait).then(function () {
          if (attempt > 0 && onRetry) {
            try { onRetry(attempt, url, relPath); } catch (_) {}
          }
          return fetchBufferOnce(url, timeoutMs);
        }).then(function (buf) {
          writeToCache(cacheKey, buf, relPath);
          return buf;
        }).catch(function (err) {
          attempt++;
          if (attempt <= retries) {
            return tryNext();
          }
          throw err;
        });
      }

      return tryNext();
    });
  }

  function decodeLoadedImage(img) {
    if (img && typeof img.decode === 'function') {
      return img.decode().catch(function () {}).then(function () { return img; });
    }
    return Promise.resolve(img);
  }

  function loadImageDirectFallback(relPath, retries, timeoutMs, onRetry) {
    var candidates = buildCandidates(relPath);
    var attempt = 0;

    function tryDirect() {
      var url = candidates[Math.min(attempt, candidates.length - 1)];
      var wait = attempt > 0
        ? NET_BACKOFF_MS[Math.min(attempt, NET_BACKOFF_MS.length - 1)]
        : 0;

      return delayMs(wait).then(function () {
        if (attempt > 0 && onRetry) {
          try { onRetry(attempt, url, relPath); } catch (_) {}
        }
        return new Promise(function (resolve, reject) {
          var img = new global.Image();
          var settled = false;
          var timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            img.onload = img.onerror = null;
            reject(new Error('Image timeout: ' + url));
          }, timeoutMs);

          if (/^https?:\/\//i.test(url)) {
            img.crossOrigin = 'anonymous';
          }
          img.onload = function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            decodeLoadedImage(img).then(resolve);
          };
          img.onerror = function () {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            reject(new Error('Image load error: ' + url));
          };
          img.src = url;
        });
      }).catch(function (err) {
        attempt++;
        if (attempt <= retries) return tryDirect();
        throw err;
      });
    }

    return tryDirect();
  }

  function loadImageResilient(relPath, opts) {
    var o = opts || {};
    var retries = o.retries !== undefined ? o.retries : 4;
    var timeoutMs = o.timeoutMs !== undefined ? o.timeoutMs : 18000;
    var onRetry = typeof o.onRetry === 'function' ? o.onRetry : null;
    var isFileProto = typeof global.location !== 'undefined' &&
      global.location &&
      global.location.protocol === 'file:';

    var canBlobFetch = !isFileProto &&
      typeof global.fetch === 'function' &&
      typeof global.Blob === 'function' &&
      global.URL &&
      typeof global.URL.createObjectURL === 'function';

    if (!canBlobFetch) {
      return loadImageDirectFallback(relPath, retries, timeoutMs, onRetry);
    }

    return fetchArrayBufferResilient(relPath, {
      retries: retries,
      timeoutMs: timeoutMs,
      onRetry: onRetry
    }).then(function (buf) {
      return new Promise(function (resolve, reject) {
        var blob = new global.Blob([buf], { type: guessMime(relPath) });
        var blobUrl = global.URL.createObjectURL(blob);
        var img = new global.Image();
        function cleanup() {
          try { global.URL.revokeObjectURL(blobUrl); } catch (_) {}
        }
        img.onload = function () {
          decodeLoadedImage(img).then(function (readyImg) {
            cleanup();
            resolve(readyImg);
          });
        };
        img.onerror = function () {
          cleanup();
          reject(new Error('Blob image decode error: ' + relPath));
        };
        img.src = blobUrl;
      });
    });
  }

  SGB.Net = {
    CACHE_NAME: NET_CACHE_NAME,
    buildCandidates: buildCandidates,
    runPool: runPool,
    fetchArrayBufferResilient: fetchArrayBufferResilient,
    loadImageResilient: loadImageResilient
  };
})(window);
