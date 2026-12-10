(function (global) {
  'use strict';

  var SGB = global.SGB = global.SGB || {};

  var BGM_BASE_GAIN = 0.072;
  var LOOKAHEAD_MS = 25;
  var SCHEDULE_AHEAD_SEC = 0.115;
  var PHASE_BPM = { 1: 124, 2: 138, 3: 152 };

  // 16-bar 1930s D-minor / F-major big-band swing walking bass (4 quarter notes per bar)
  var WALKING_BASS = [
    [38, 41, 45, 47], // Bar 0: Dm6
    [48, 45, 41, 44], // Bar 1: Dm6 -> chrom to G
    [43, 46, 50, 48], // Bar 2: Gm7
    [45, 49, 52, 46], // Bar 3: A7
    [38, 41, 45, 48], // Bar 4: Dm7
    [46, 50, 53, 46], // Bar 5: Bb7
    [40, 44, 45, 49], // Bar 6: E7 -> A7
    [38, 45, 46, 45], // Bar 7: Dm -> A7 turnaround
    [41, 45, 48, 50], // Bar 8: Fmaj7
    [38, 42, 45, 48], // Bar 9: D7
    [43, 46, 50, 49], // Bar 10: Gm7
    [48, 52, 46, 43], // Bar 11: C7
    [41, 45, 48, 46], // Bar 12: F6
    [46, 45, 43, 41], // Bar 13: Bb7 walkdown
    [40, 43, 45, 49], // Bar 14: Em7b5 -> A7
    [45, 48, 49, 46]  // Bar 15: A7 turnaround
  ];

  // Muted brass chord voicings aligned to each of the 16 bars
  var BRASS_CHORDS = [
    [62, 65, 69], // Dm6
    [62, 65, 71], // Dm6 (with B)
    [62, 65, 67], // Gm7
    [61, 64, 67], // A7
    [60, 65, 69], // Dm7
    [62, 65, 68], // Bb7
    [61, 64, 68], // E7/A7 tension
    [61, 67, 70], // A7b9
    [60, 64, 69], // Fmaj7
    [60, 62, 66], // D7
    [62, 65, 70], // Gm7
    [60, 64, 67], // C7
    [60, 62, 69], // F6
    [62, 65, 68], // Bb7
    [62, 64, 67], // Em7b5
    [61, 67, 70]  // A7b9
  ];

  // Playful ragtime clarinet/horn accent motif notes (MIDI) per bar (step -> note)
  var RAGTIME_RIFF = [
    { 3: 74, 6: 72 },
    { 2: 69, 5: 72, 7: 74 },
    { 3: 70, 6: 69 },
    { 2: 67, 5: 69, 7: 73 },
    { 3: 74, 6: 77 },
    { 2: 74, 5: 70, 7: 68 },
    { 3: 73, 6: 76 },
    { 0: 74, 4: 73, 7: 70 },
    { 3: 77, 6: 76 },
    { 2: 74, 5: 72, 7: 69 },
    { 3: 74, 6: 70 },
    { 2: 72, 5: 70, 7: 67 },
    { 3: 72, 6: 74 },
    { 2: 77, 5: 74, 7: 70 },
    { 3: 73, 6: 76 },
    { 0: 79, 3: 76, 6: 73 }
  ];

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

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

  function safeFreq(f) {
    return Math.max(20, Math.min(20000, f));
  }

  function safeGain(g) {
    return Math.max(0.0001, g);
  }

  var ctx = null;
  var masterGain = null;
  var bgmGain = null;
  var sfxGain = null;
  var compressor = null;
  var noiseBuffer = null;

  var muted = false;
  var bgmWanted = false;
  var bgmPaused = false;
  var bgmPhase = 1;
  var bgmTimer = null;
  var bgmStep = 0;
  var nextNoteTime = 0;
  var visibilityBound = false;
  var resumeGraceUntil = 0;

  var lastPeashootMs = 0;
  var lastHitBossMs = 0;
  var lastGrazeMs = 0;
  var lastScorchMs = 0;

  function buildNoiseBuffer(audioCtx) {
    var length = Math.floor(audioCtx.sampleRate * 1.5);
    var buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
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

  function bindVisibilityHandler() {
    if (visibilityBound || typeof document === 'undefined') return;
    visibilityBound = true;
    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) {
        clearScheduler();
        rampGain(bgmGain, 0.0001, 0.03);
        if (ctx.state === 'running') {
          ctx.suspend().catch(function () {});
        }
      } else {
        if (!muted && ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 260;
          ctx.resume().then(function () {
            if (bgmWanted && !bgmPaused && !muted && !isPageHidden()) {
              startScheduler();
            }
          }).catch(function () {});
        } else if (bgmWanted && !bgmPaused && !muted) {
          startScheduler();
        }
      }
    });
  }

  // --- Low-level synthesis helpers (all self-cleaning via explicit stop times) ---

  function playOsc(dest, opts) {
    if (!ctx || !dest) return;
    var start = opts.start !== undefined ? opts.start : ctx.currentTime;
    var dur = Math.max(0.015, opts.dur || 0.1);
    var vol = opts.vol !== undefined ? opts.vol : 0.15;
    var attack = Math.min(opts.attack || 0.005, dur * 0.4);
    var freq = safeFreq(opts.freq || 440);

    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    if (opts.slideTo !== undefined && opts.slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(safeFreq(opts.slideTo), start + dur);
    }
    if (opts.detune) {
      osc.detune.setValueAtTime(opts.detune, start);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(safeGain(vol), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    if (opts.filterFreq) {
      var filter = ctx.createBiquadFilter();
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(safeFreq(opts.filterFreq), start);
      if (opts.filterEndFreq) {
        filter.frequency.exponentialRampToValueAtTime(safeFreq(opts.filterEndFreq), start + dur);
      }
      if (opts.filterQ !== undefined) {
        filter.Q.setValueAtTime(opts.filterQ, start);
      }
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function playNoise(dest, opts) {
    if (!ctx || !dest || !noiseBuffer) return;
    var start = opts.start !== undefined ? opts.start : ctx.currentTime;
    var dur = Math.max(0.015, opts.dur || 0.08);
    var vol = opts.vol !== undefined ? opts.vol : 0.12;
    var attack = Math.min(opts.attack || 0.004, dur * 0.35);

    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    var filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(safeFreq(opts.filterFreq || 1200), start);
    if (opts.filterEndFreq) {
      filter.frequency.exponentialRampToValueAtTime(safeFreq(opts.filterEndFreq), start + dur);
    }
    filter.Q.setValueAtTime(opts.filterQ !== undefined ? opts.filterQ : 1.4, start);

    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(safeGain(vol), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    var offset = Math.random() * Math.max(0.05, noiseBuffer.duration - dur - 0.05);
    src.start(start, offset);
    src.stop(start + dur + 0.02);
  }

  function playBoxingBellHit(dest, start, vol, decay) {
    // Rich inharmonic vintage ring-bell partials
    var partials = [
      { f: 880,  a: 1.00, d: decay },
      { f: 1348, a: 0.72, d: decay * 0.85 },
      { f: 2116, a: 0.50, d: decay * 0.65 },
      { f: 2945, a: 0.32, d: decay * 0.45 },
      { f: 3820, a: 0.18, d: decay * 0.30 }
    ];
    for (var i = 0; i < partials.length; i++) {
      var p = partials[i];
      playOsc(dest, {
        start: start,
        dur: p.d,
        type: i === 0 ? 'triangle' : 'sine',
        freq: p.f,
        vol: vol * p.a,
        attack: 0.002
      });
    }
    // Crisp metal striker clack
    playNoise(dest, {
      start: start,
      dur: 0.025,
      vol: vol * 0.45,
      filterType: 'bandpass',
      filterFreq: 3600,
      filterQ: 2.5
    });
  }

  function playBrassChord(dest, notes, start, dur, vol, cutoffStart, cutoffEnd) {
    for (var i = 0; i < notes.length; i++) {
      var freq = midiToFreq(notes[i]);
      playOsc(dest, {
        start: start,
        dur: dur,
        type: 'sawtooth',
        freq: freq,
        detune: (i - 1) * 5,
        vol: vol / Math.sqrt(notes.length),
        attack: 0.014,
        filterType: 'bandpass',
        filterFreq: cutoffStart || 950,
        filterEndFreq: cutoffEnd || 1650,
        filterQ: 1.7
      });
    }
  }

  // --- Procedural 1930s Cuphead Big-Band Swing BGM Scheduler ---

  function scheduleBassNote(midi, time, beatDur, phase) {
    var freq = midiToFreq(midi);
    var dur = beatDur * (phase >= 3 ? 0.72 : 0.84);
    // Warm upright bass fundamental
    playOsc(bgmGain, {
      start: time,
      dur: dur,
      type: 'triangle',
      freq: freq * 1.04,
      slideTo: freq,
      vol: 0.92,
      attack: 0.006,
      filterType: 'lowpass',
      filterFreq: 420,
      filterEndFreq: 210
    });
    // Subtle plucked string grit
    playOsc(bgmGain, {
      start: time,
      dur: Math.min(0.11, dur * 0.35),
      type: 'sawtooth',
      freq: freq * 2,
      vol: 0.24,
      attack: 0.003,
      filterType: 'lowpass',
      filterFreq: 750,
      filterEndFreq: 260
    });
  }

  function scheduleSwingDrums(stepInBar, bar, time, phase) {
    // Classic jazz swing ride / hi-hat brush: beats 1, 2, &-of-2, 3, 4, &-of-4
    if (stepInBar === 0 || stepInBar === 2 || stepInBar === 3 ||
        stepInBar === 4 || stepInBar === 6 || stepInBar === 7) {
      var isBackbeat = (stepInBar === 2 || stepInBar === 6);
      var isSkip = (stepInBar === 3 || stepInBar === 7);
      var hatVol = isBackbeat ? 0.38 : (isSkip ? 0.20 : 0.26);
      var hatDur = isBackbeat ? 0.055 : (isSkip ? 0.032 : 0.045);

      playNoise(bgmGain, {
        start: time,
        dur: hatDur,
        vol: hatVol,
        filterType: 'highpass',
        filterFreq: isBackbeat ? 6200 : 7600,
        filterQ: 0.9
      });

      // Phase 2 & 3 add subtle metallic ride-bell shimmer on strong beats
      if (phase >= 2 && (stepInBar === 0 || stepInBar === 4 || (phase === 3 && isBackbeat))) {
        playOsc(bgmGain, {
          start: time,
          dur: 0.06,
          type: 'sine',
          freq: 3320,
          vol: phase === 3 ? 0.11 : 0.07,
          attack: 0.002
        });
      }
    }

    // Warm feathered jazz kick
    if (stepInBar === 0 || (phase >= 2 && stepInBar === 4) ||
        (phase === 3 && (bar === 7 || bar === 15) && stepInBar === 5)) {
      playOsc(bgmGain, {
        start: time,
        dur: 0.11,
        type: 'sine',
        freq: 112,
        slideTo: 42,
        vol: stepInBar === 0 ? 0.72 : 0.45,
        attack: 0.003
      });
    }

    // Crisp brush snare on 2 and 4, plus turnaround fill on bars 7 and 15
    var isTurnaroundFill = (bar === 7 || bar === 15) && (stepInBar === 5 || stepInBar === 7);
    if (stepInBar === 2 || stepInBar === 6 || isTurnaroundFill) {
      playNoise(bgmGain, {
        start: time,
        dur: isTurnaroundFill ? 0.05 : 0.075,
        vol: isTurnaroundFill ? 0.36 : (phase >= 2 ? 0.32 : 0.24),
        filterType: 'bandpass',
        filterFreq: 2100,
        filterEndFreq: 1400,
        filterQ: 1.3
      });
      playOsc(bgmGain, {
        start: time,
        dur: 0.045,
        type: 'triangle',
        freq: 215,
        slideTo: 135,
        vol: 0.22,
        attack: 0.002
      });
    }
  }

  function scheduleHornsAndRagtime(stepInBar, bar, time, beatDur, phase) {
    var chord = BRASS_CHORDS[bar];
    var bright = phase === 1 ? 1150 : (phase === 2 ? 1550 : 1950);

    // Syncopated muted brass stabs (Charleston swing pattern)
    var hitZero = (stepInBar === 0) && (phase >= 2 || bar % 2 === 0);
    var hitSync = (stepInBar === 3) && (phase >= 2 || bar % 2 === 0 || bar === 7 || bar === 15);
    var hitFinal = (stepInBar === 6) && (phase === 3 || bar === 7 || bar === 15);

    if (hitZero) {
      playBrassChord(bgmGain, chord, time, beatDur * 0.34, 0.34, bright * 0.7, bright);
    } else if (hitSync) {
      playBrassChord(bgmGain, chord, time, beatDur * 0.46, 0.38, bright * 0.85, bright * 1.15);
    } else if (hitFinal) {
      playBrassChord(bgmGain, chord, time, beatDur * 0.28, 0.36, bright, bright * 1.25);
    }

    // Cheeky 1930s ragtime clarinet / muted horn lead notes
    var riffMap = RAGTIME_RIFF[bar];
    if (riffMap && riffMap[stepInBar] !== undefined) {
      var midi = riffMap[stepInBar];
      var noteDur = beatDur * (stepInBar % 2 === 0 ? 0.42 : 0.32);
      var leadVol = phase === 1 ? 0.24 : (phase === 2 ? 0.30 : 0.34);
      playOsc(bgmGain, {
        start: time,
        dur: noteDur,
        type: phase === 3 ? 'sawtooth' : 'square',
        freq: midiToFreq(midi),
        vol: leadVol,
        attack: 0.008,
        filterType: 'bandpass',
        filterFreq: phase === 1 ? 1250 : 1750,
        filterQ: 2.2
      });
    }
  }

  function scheduleBgmStep(stepIndex, time) {
    var totalSteps = WALKING_BASS.length * 8; // 128 swung eighth steps
    var wrapped = stepIndex % totalSteps;
    var bar = Math.floor(wrapped / 8);
    var stepInBar = wrapped % 8;
    var bpm = PHASE_BPM[bgmPhase] || 124;
    var beatDur = 60 / bpm;

    // Walking bass plays on every quarter-note beat (even steps 0, 2, 4, 6)
    if (stepInBar % 2 === 0) {
      var beatIdx = stepInBar / 2;
      scheduleBassNote(WALKING_BASS[bar][beatIdx], time, beatDur, bgmPhase);
    }

    scheduleSwingDrums(stepInBar, bar, time, bgmPhase);
    scheduleHornsAndRagtime(stepInBar, bar, time, beatDur, bgmPhase);
  }

  function stepDurationSec(stepIndex) {
    var bpm = PHASE_BPM[bgmPhase] || 124;
    var beatDur = 60 / bpm;
    // 63% / 37% triplet-style swing ratio
    return (stepIndex % 2 === 0) ? (beatDur * 0.63) : (beatDur * 0.37);
  }

  function schedulerTick() {
    if (!ctx || !bgmWanted || bgmPaused || muted || isPageHidden()) return;
    if (ctx.state !== 'running') return;

    var now = ctx.currentTime;
    // Prevent catch-up burst if tab or event loop lagged
    if (nextNoteTime < now - 0.14) {
      nextNoteTime = now + 0.03;
    }

    while (nextNoteTime < now + SCHEDULE_AHEAD_SEC) {
      try {
        scheduleBgmStep(bgmStep, nextNoteTime);
      } catch (_) {}
      nextNoteTime += stepDurationSec(bgmStep);
      bgmStep = (bgmStep + 1) % 128;
    }
  }

  function clearScheduler() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function startScheduler() {
    clearScheduler();
    if (!ctx || !bgmWanted || bgmPaused || muted || isPageHidden()) return;
    nextNoteTime = ctx.currentTime + 0.04;
    rampGain(bgmGain, BGM_BASE_GAIN, 0.06);
    bgmTimer = setInterval(schedulerTick, LOOKAHEAD_MS);
  }

  // --- Public Audio API ---

  var AudioEngine = {
    init: function () {
      try {
        if (!ctx) {
          var AC = global.AudioContext || global.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();

          compressor = ctx.createDynamicsCompressor();
          compressor.threshold.setValueAtTime(-16, ctx.currentTime);
          compressor.knee.setValueAtTime(18, ctx.currentTime);
          compressor.ratio.setValueAtTime(5, ctx.currentTime);
          compressor.attack.setValueAtTime(0.004, ctx.currentTime);
          compressor.release.setValueAtTime(0.14, ctx.currentTime);

          masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(muted ? 0.0001 : 1.0, ctx.currentTime);

          bgmGain = ctx.createGain();
          bgmGain.gain.setValueAtTime(0.0001, ctx.currentTime);

          sfxGain = ctx.createGain();
          sfxGain.gain.setValueAtTime(0.92, ctx.currentTime);

          bgmGain.connect(masterGain);
          sfxGain.connect(masterGain);
          masterGain.connect(compressor);
          compressor.connect(ctx.destination);

          noiseBuffer = buildNoiseBuffer(ctx);

          ctx.onstatechange = function () {
            if (ctx && ctx.state === 'running' && bgmWanted && !bgmPaused && !muted && !isPageHidden()) {
              if (bgmTimer === null) {
                startScheduler();
              }
            }
          };

          bindVisibilityHandler();
        }

        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 260;
          ctx.resume().then(function () {
            if (bgmWanted && !bgmPaused && !muted && !isPageHidden() && bgmTimer === null) {
              startScheduler();
            }
          }).catch(function () {});
        } else if (ctx.state === 'running' && bgmWanted && !bgmPaused && !muted && !isPageHidden() && bgmTimer === null) {
          startScheduler();
        }
      } catch (_) {}
    },

    setMuted: function (flag) {
      muted = Boolean(flag);
      if (!ctx || !masterGain) return;
      if (muted) {
        clearScheduler();
        rampGain(masterGain, 0.0001, 0.02);
      } else {
        rampGain(masterGain, 1.0, 0.025);
        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 260;
          ctx.resume().catch(function () {});
        }
        if (bgmWanted && !bgmPaused && !isPageHidden()) {
          startScheduler();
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
      bgmStep = 0;
      if (ctx && !muted && !isPageHidden()) {
        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 260;
          ctx.resume().catch(function () {});
        }
        startScheduler();
      }
    },

    setBgmPhase: function (phase) {
      bgmPhase = clampPhase(phase);
    },

    stopBgm: function () {
      bgmWanted = false;
      bgmPaused = false;
      bgmStep = 0;
      clearScheduler();
      if (ctx && bgmGain) {
        rampGain(bgmGain, 0.0001, 0.05);
      }
    },

    pauseBgm: function () {
      bgmPaused = true;
      clearScheduler();
      if (ctx && bgmGain) {
        rampGain(bgmGain, 0.0001, 0.04);
      }
    },

    resumeBgm: function () {
      bgmPaused = false;
      if (ctx && bgmWanted && !muted && !isPageHidden()) {
        if (ctx.state === 'suspended') {
          resumeGraceUntil = nowMs() + 260;
          ctx.resume().catch(function () {});
        }
        startScheduler();
      }
    },

    // --- Cuphead 1930s Cartoon Synthesized SFX ---

    peashoot: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastPeashootMs < 68) return;
      lastPeashootMs = tMs;

      try {
        var t = ctx.currentTime;
        var jitter = 0.96 + Math.random() * 0.08;
        playOsc(sfxGain, {
          start: t,
          dur: 0.058,
          type: 'triangle',
          freq: 640 * jitter,
          slideTo: 240 * jitter,
          vol: 0.12,
          attack: 0.003
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.022,
          vol: 0.055,
          filterType: 'bandpass',
          filterFreq: 2400 * jitter,
          filterQ: 2.2
        });
      } catch (_) {}
    },

    hitBoss: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastHitBossMs < 58) return;
      lastHitBossMs = tMs;

      try {
        var t = ctx.currentTime;
        var jitter = 0.95 + Math.random() * 0.1;
        playOsc(sfxGain, {
          start: t,
          dur: 0.048,
          type: 'square',
          freq: 390 * jitter,
          slideTo: 150 * jitter,
          vol: 0.095,
          attack: 0.002,
          filterType: 'lowpass',
          filterFreq: 1400
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.028,
          vol: 0.075,
          filterType: 'bandpass',
          filterFreq: 1750,
          filterQ: 1.8
        });
      } catch (_) {}
    },

    parry: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Iconic Cuphead double-slap transient
        playNoise(sfxGain, {
          start: t,
          dur: 0.036,
          vol: 0.26,
          filterType: 'bandpass',
          filterFreq: 2500,
          filterEndFreq: 1200,
          filterQ: 1.4
        });
        playOsc(sfxGain, {
          start: t,
          dur: 0.055,
          type: 'triangle',
          freq: 540,
          slideTo: 920,
          vol: 0.24,
          attack: 0.002
        });
        // Second crisp slap echo + bright pink rising sparkle arpeggio
        playNoise(sfxGain, {
          start: t + 0.035,
          dur: 0.03,
          vol: 0.18,
          filterType: 'bandpass',
          filterFreq: 3200,
          filterQ: 1.8
        });
        var sparkle = [880, 1108.73, 1318.51, 1760];
        for (var i = 0; i < sparkle.length; i++) {
          playOsc(sfxGain, {
            start: t + 0.03 + i * 0.036,
            dur: 0.18 - i * 0.015,
            type: i % 2 === 0 ? 'sine' : 'triangle',
            freq: sparkle[i],
            vol: 0.22 - i * 0.025,
            attack: 0.003
          });
        }
      } catch (_) {}
    },

    jump: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Bouncy cartoon spring sweep
        playOsc(sfxGain, {
          start: t,
          dur: 0.135,
          type: 'triangle',
          freq: 230,
          slideTo: 640,
          vol: 0.18,
          attack: 0.005
        });
        playOsc(sfxGain, {
          start: t + 0.015,
          dur: 0.11,
          type: 'sine',
          freq: 360,
          slideTo: 780,
          vol: 0.10,
          attack: 0.006
        });
      } catch (_) {}
    },

    smokeDash: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Filtered white-noise cartoon poof + airy whoosh
        playNoise(sfxGain, {
          start: t,
          dur: 0.17,
          vol: 0.24,
          filterType: 'bandpass',
          filterFreq: 1800,
          filterEndFreq: 420,
          filterQ: 1.2
        });
        playOsc(sfxGain, {
          start: t,
          dur: 0.095,
          type: 'sine',
          freq: 260,
          slideTo: 92,
          vol: 0.16,
          attack: 0.003
        });
      } catch (_) {}
    },

    exShot: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Punchy cartoon cannon thump + blazing brass energy burst
        playOsc(sfxGain, {
          start: t,
          dur: 0.22,
          type: 'sine',
          freq: 195,
          slideTo: 52,
          vol: 0.30,
          attack: 0.004
        });
        playBrassChord(sfxGain, [62, 69, 74], t, 0.26, 0.24, 650, 2200);
        playNoise(sfxGain, {
          start: t + 0.01,
          dur: 0.24,
          vol: 0.16,
          filterType: 'bandpass',
          filterFreq: 1400,
          filterEndFreq: 520,
          filterQ: 1.1
        });
      } catch (_) {}
    },

    superBeam: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        var dur = 0.98;
        // Dramatic sustained cartoon laser-horn roar with LFO vibrato
        playBrassChord(sfxGain, [50, 57, 62, 66], t, 0.38, 0.28, 700, 2400);

        var carrier = ctx.createOscillator();
        var sub = ctx.createOscillator();
        var lfo = ctx.createOscillator();
        var lfoGain = ctx.createGain();
        var filter = ctx.createBiquadFilter();
        var gain = ctx.createGain();

        carrier.type = 'sawtooth';
        carrier.frequency.setValueAtTime(293.66, t);
        carrier.frequency.exponentialRampToValueAtTime(349.23, t + 0.22);
        carrier.frequency.exponentialRampToValueAtTime(220, t + dur);

        sub.type = 'triangle';
        sub.frequency.setValueAtTime(146.83, t);
        sub.frequency.exponentialRampToValueAtTime(110, t + dur);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(24, t);
        lfoGain.gain.setValueAtTime(18, t);
        lfo.connect(lfoGain);
        lfoGain.connect(carrier.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1250, t);
        filter.frequency.exponentialRampToValueAtTime(2200, t + 0.25);
        filter.frequency.exponentialRampToValueAtTime(620, t + dur);
        filter.Q.setValueAtTime(1.6, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.26, t + 0.04);
        gain.gain.setValueAtTime(0.24, t + dur - 0.18);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        carrier.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(sfxGain);

        carrier.start(t);
        sub.start(t);
        lfo.start(t);
        carrier.stop(t + dur + 0.02);
        sub.stop(t + dur + 0.02);
        lfo.stop(t + dur + 0.02);

        playNoise(sfxGain, {
          start: t,
          dur: dur * 0.92,
          vol: 0.15,
          filterType: 'bandpass',
          filterFreq: 2100,
          filterEndFreq: 850,
          filterQ: 1.5
        });
      } catch (_) {}
    },

    glint: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Vintage sparkling glasses shine chime
        playOsc(sfxGain, {
          start: t,
          dur: 0.22,
          type: 'sine',
          freq: 1318.51,
          slideTo: 1975.53,
          vol: 0.16,
          attack: 0.004
        });
        playOsc(sfxGain, {
          start: t + 0.035,
          dur: 0.24,
          type: 'triangle',
          freq: 1760,
          slideTo: 2637.02,
          vol: 0.13,
          attack: 0.004
        });
      } catch (_) {}
    },

    slam: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Heavy cartoon sub-bass thump + rubble noise crunch
        playOsc(sfxGain, {
          start: t,
          dur: 0.34,
          type: 'sine',
          freq: 135,
          slideTo: 32,
          vol: 0.36,
          attack: 0.003
        });
        playOsc(sfxGain, {
          start: t,
          dur: 0.22,
          type: 'sawtooth',
          freq: 98,
          slideTo: 38,
          vol: 0.20,
          attack: 0.003,
          filterType: 'lowpass',
          filterFreq: 380,
          filterEndFreq: 110
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.26,
          vol: 0.24,
          filterType: 'lowpass',
          filterFreq: 950,
          filterEndFreq: 220,
          filterQ: 0.9
        });
      } catch (_) {}
    },

    bounce: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Wall thud + rubbery cartoon boing wobble
        playOsc(sfxGain, {
          start: t,
          dur: 0.10,
          type: 'sine',
          freq: 150,
          slideTo: 52,
          vol: 0.26,
          attack: 0.003
        });

        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(175, t);
        osc.frequency.exponentialRampToValueAtTime(360, t + 0.055);
        osc.frequency.exponentialRampToValueAtTime(205, t + 0.115);
        osc.frequency.exponentialRampToValueAtTime(300, t + 0.17);
        osc.frequency.exponentialRampToValueAtTime(225, t + 0.23);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.24, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

        osc.connect(gain);
        gain.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.26);
      } catch (_) {}
    },

    laser: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        var dur = 0.42;
        // Buzzing 1930s retro raygun sweep with fast vibrato
        var osc = ctx.createOscillator();
        var lfo = ctx.createOscillator();
        var lfoGain = ctx.createGain();
        var filter = ctx.createBiquadFilter();
        var gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(480, t);
        osc.frequency.exponentialRampToValueAtTime(210, t + dur * 0.65);
        osc.frequency.exponentialRampToValueAtTime(280, t + dur);

        lfo.type = 'square';
        lfo.frequency.setValueAtTime(32, t);
        lfoGain.gain.setValueAtTime(28, t);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1600, t);
        filter.frequency.exponentialRampToValueAtTime(680, t + dur);
        filter.Q.setValueAtTime(2.6, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(sfxGain);

        osc.start(t);
        lfo.start(t);
        osc.stop(t + dur + 0.02);
        lfo.stop(t + dur + 0.02);

        playNoise(sfxGain, {
          start: t,
          dur: dur * 0.7,
          vol: 0.08,
          filterType: 'highpass',
          filterFreq: 3200
        });
      } catch (_) {}
    },

    playerHit: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Classic cartoon hurt crunch + descending trombone horn
        playNoise(sfxGain, {
          start: t,
          dur: 0.12,
          vol: 0.24,
          filterType: 'bandpass',
          filterFreq: 950,
          filterEndFreq: 320,
          filterQ: 1.0
        });
        playOsc(sfxGain, {
          start: t,
          dur: 0.29,
          type: 'sawtooth',
          freq: 330,
          slideTo: 138,
          vol: 0.22,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 1350,
          filterEndFreq: 420
        });
        playOsc(sfxGain, {
          start: t + 0.02,
          dur: 0.26,
          type: 'square',
          freq: 247,
          slideTo: 105,
          vol: 0.12,
          attack: 0.005,
          filterType: 'lowpass',
          filterFreq: 900,
          filterEndFreq: 300
        });
      } catch (_) {}
    },

    readyWallop: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Vintage boxing bell double ring ("DING-DING!") + upbeat brass stab
        playBoxingBellHit(sfxGain, t, 0.18, 0.34);
        playBoxingBellHit(sfxGain, t + 0.145, 0.21, 0.45);
        playBrassChord(sfxGain, [62, 66, 69, 74], t + 0.27, 0.22, 0.26, 900, 2200);
        playBrassChord(sfxGain, [64, 69, 73, 76], t + 0.44, 0.36, 0.30, 1100, 2500);
      } catch (_) {}
    },

    phaseShift: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Dramatic jazz stinger chord + rising cartoon siren + cymbal splash
        playBrassChord(sfxGain, [57, 61, 67, 70], t, 0.38, 0.30, 800, 2400);
        playOsc(sfxGain, {
          start: t + 0.05,
          dur: 0.48,
          type: 'triangle',
          freq: 390,
          slideTo: 1240,
          vol: 0.19,
          attack: 0.015
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.46,
          vol: 0.18,
          filterType: 'highpass',
          filterFreq: 4200,
          filterEndFreq: 2400
        });
      } catch (_) {}
    },

    knockout: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Iconic loud triple boxing bell!
        playBoxingBellHit(sfxGain, t, 0.24, 0.42);
        playBoxingBellHit(sfxGain, t + 0.125, 0.24, 0.42);
        playBoxingBellHit(sfxGain, t + 0.25, 0.27, 0.65);

        // Triumphant 1930s big-band fanfare arpeggio into D6 finale chord
        var arp = [62, 66, 69, 74, 78, 81];
        for (var i = 0; i < arp.length; i++) {
          playOsc(sfxGain, {
            start: t + 0.34 + i * 0.075,
            dur: 0.22,
            type: 'sawtooth',
            freq: midiToFreq(arp[i]),
            vol: 0.17,
            attack: 0.008,
            filterType: 'bandpass',
            filterFreq: 1600,
            filterQ: 1.5
          });
        }
        var finaleStart = t + 0.80;
        playBrassChord(sfxGain, [62, 66, 69, 71, 74], finaleStart, 0.68, 0.34, 1000, 2600);
        playOsc(sfxGain, {
          start: finaleStart,
          dur: 0.68,
          type: 'triangle',
          freq: midiToFreq(50),
          vol: 0.22,
          attack: 0.01
        });
        playNoise(sfxGain, {
          start: finaleStart,
          dur: 0.55,
          vol: 0.17,
          filterType: 'highpass',
          filterFreq: 4800
        });
      } catch (_) {}
    },

    gradeStamp: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Heavy vintage ink stamp thud
        playOsc(sfxGain, {
          start: t,
          dur: 0.15,
          type: 'sine',
          freq: 148,
          slideTo: 42,
          vol: 0.32,
          attack: 0.002
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.085,
          vol: 0.24,
          filterType: 'lowpass',
          filterFreq: 1100,
          filterEndFreq: 260
        });
        // Bright celebratory victory chime right on stamp rebound
        var chime = [880, 1108.73, 1318.51];
        for (var i = 0; i < chime.length; i++) {
          playOsc(sfxGain, {
            start: t + 0.055 + i * 0.032,
            dur: 0.32,
            type: 'sine',
            freq: chime[i],
            vol: 0.16,
            attack: 0.003
          });
        }
      } catch (_) {}
    },

    orb: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        var notes = [659.25, 880, 1318.51];
        for (var i = 0; i < notes.length; i++) {
          playOsc(sfxGain, {
            start: t + i * 0.048,
            dur: 0.15,
            type: i === 2 ? 'sine' : 'triangle',
            freq: notes[i],
            vol: 0.17 - i * 0.015,
            attack: 0.003
          });
        }
      } catch (_) {}
    },

    graze: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastGrazeMs < 85) return;
      lastGrazeMs = tMs;

      try {
        var t = ctx.currentTime;
        playOsc(sfxGain, {
          start: t,
          dur: 0.08,
          type: 'sine',
          freq: 920,
          slideTo: 1480,
          vol: 0.095,
          attack: 0.003
        });
      } catch (_) {}
    },

    vortexCharge: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        var dur = 0.85;
        // Swirling 1930s sci-fi cartoon gravity inhale with vibrato spiral
        var osc = ctx.createOscillator();
        var lfo = ctx.createOscillator();
        var lfoGain = ctx.createGain();
        var filter = ctx.createBiquadFilter();
        var gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(165, t);
        osc.frequency.exponentialRampToValueAtTime(440, t + dur);

        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(8, t);
        lfo.frequency.exponentialRampToValueAtTime(18, t + dur);
        lfoGain.gain.setValueAtTime(24, t);
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(320, t);
        filter.frequency.exponentialRampToValueAtTime(1650, t + dur);
        filter.Q.setValueAtTime(2.4, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(sfxGain);

        osc.start(t);
        lfo.start(t);
        osc.stop(t + dur + 0.02);
        lfo.stop(t + dur + 0.02);

        playOsc(sfxGain, {
          start: t,
          dur: dur * 0.9,
          type: 'sine',
          freq: 66,
          slideTo: 122,
          vol: 0.22,
          attack: 0.10
        });
        playNoise(sfxGain, {
          start: t,
          dur: dur,
          vol: 0.14,
          attack: 0.12,
          filterType: 'bandpass',
          filterFreq: 240,
          filterEndFreq: 1500,
          filterQ: 1.8
        });
      } catch (_) {}
    },

    ringBurst: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Explosive radial star-ring pop + dazzling vintage brass burst
        playOsc(sfxGain, {
          start: t,
          dur: 0.24,
          type: 'sine',
          freq: 175,
          slideTo: 42,
          vol: 0.34,
          attack: 0.003
        });
        playBrassChord(sfxGain, [69, 73, 76, 81], t, 0.30, 0.26, 950, 2600);
        playNoise(sfxGain, {
          start: t,
          dur: 0.26,
          vol: 0.20,
          filterType: 'bandpass',
          filterFreq: 3200,
          filterEndFreq: 720,
          filterQ: 1.2
        });
        var stars = [1046.5, 1318.51, 1567.98];
        for (var i = 0; i < stars.length; i++) {
          playOsc(sfxGain, {
            start: t + 0.02 + i * 0.028,
            dur: 0.17,
            type: 'sine',
            freq: stars[i],
            vol: 0.12,
            attack: 0.003
          });
        }
      } catch (_) {}
    },

    geyser: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Floor crack pop + towering roaring energy column
        playOsc(sfxGain, {
          start: t,
          dur: 0.14,
          type: 'sine',
          freq: 140,
          slideTo: 52,
          vol: 0.28,
          attack: 0.003
        });
        playOsc(sfxGain, {
          start: t + 0.015,
          dur: 0.34,
          type: 'sawtooth',
          freq: 185,
          slideTo: 540,
          vol: 0.16,
          attack: 0.012,
          filterType: 'bandpass',
          filterFreq: 680,
          filterEndFreq: 2100,
          filterQ: 1.6
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.38,
          vol: 0.24,
          attack: 0.015,
          filterType: 'bandpass',
          filterFreq: 420,
          filterEndFreq: 2200,
          filterQ: 1.1
        });
      } catch (_) {}
    },

    boingHop: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Classic oversized rubber-hose Goopy Le Grande spring hop
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(148, t);
        osc.frequency.exponentialRampToValueAtTime(480, t + 0.075);
        osc.frequency.exponentialRampToValueAtTime(310, t + 0.135);
        osc.frequency.exponentialRampToValueAtTime(610, t + 0.22);
        osc.frequency.exponentialRampToValueAtTime(490, t + 0.26);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.24, t + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);

        osc.connect(gain);
        gain.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.29);

        playOsc(sfxGain, {
          start: t,
          dur: 0.16,
          type: 'sine',
          freq: 296,
          slideTo: 760,
          vol: 0.11,
          attack: 0.004
        });
      } catch (_) {}
    },

    laserScorch: function () {
      if (!canPlaySfx()) return;
      var tMs = nowMs();
      if (tMs - lastScorchMs < 95) return;
      lastScorchMs = tMs;

      try {
        var t = ctx.currentTime;
        var jitter = 0.92 + Math.random() * 0.16;
        // Sizzling wooden-stage beam burn crackle
        playNoise(sfxGain, {
          start: t,
          dur: 0.11,
          vol: 0.14,
          attack: 0.004,
          filterType: 'bandpass',
          filterFreq: 3100 * jitter,
          filterEndFreq: 5200 * jitter,
          filterQ: 2.0
        });
        playOsc(sfxGain, {
          start: t,
          dur: 0.075,
          type: 'sawtooth',
          freq: 940 * jitter,
          slideTo: 380 * jitter,
          vol: 0.065,
          attack: 0.003,
          filterType: 'highpass',
          filterFreq: 1200
        });
      } catch (_) {}
    },

    pinballCrash: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Heavy wall dent slam + vintage pinball bumper double-chime + debris crunch
        playOsc(sfxGain, {
          start: t,
          dur: 0.22,
          type: 'sine',
          freq: 148,
          slideTo: 36,
          vol: 0.34,
          attack: 0.003
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.22,
          vol: 0.22,
          filterType: 'bandpass',
          filterFreq: 1650,
          filterEndFreq: 340,
          filterQ: 1.0
        });
        playOsc(sfxGain, {
          start: t + 0.015,
          dur: 0.24,
          type: 'triangle',
          freq: 1046.5,
          vol: 0.19,
          attack: 0.002
        });
        playOsc(sfxGain, {
          start: t + 0.065,
          dur: 0.28,
          type: 'sine',
          freq: 1567.98,
          vol: 0.17,
          attack: 0.002
        });
      } catch (_) {}
    },

    feintWhoosh: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Crisp directional cartoon air-whip + swift whistle flick
        playNoise(sfxGain, {
          start: t,
          dur: 0.18,
          vol: 0.20,
          attack: 0.01,
          filterType: 'bandpass',
          filterFreq: 520,
          filterEndFreq: 2100,
          filterQ: 1.5
        });
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.exponentialRampToValueAtTime(920, t + 0.07);
        osc.frequency.exponentialRampToValueAtTime(300, t + 0.17);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);

        osc.connect(gain);
        gain.connect(sfxGain);
        osc.start(t);
        osc.stop(t + 0.20);
      } catch (_) {}
    },

    click: function () {
      if (!canPlaySfx()) return;
      try {
        var t = ctx.currentTime;
        // Crisp vintage mechanical UI tick
        playOsc(sfxGain, {
          start: t,
          dur: 0.034,
          type: 'triangle',
          freq: 920,
          slideTo: 420,
          vol: 0.14,
          attack: 0.002
        });
        playNoise(sfxGain, {
          start: t,
          dur: 0.016,
          vol: 0.07,
          filterType: 'highpass',
          filterFreq: 3400
        });
      } catch (_) {}
    }
  };

  SGB.Audio = AudioEngine;
})(window);
