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
})(window);
