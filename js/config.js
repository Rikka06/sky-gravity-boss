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
    barrage: '“漫天空投暗藏玄机，盯紧安全缺口，顺手拍碎粉色球攒牌！”'
  };

  SGB.STORAGE_KEY = 'sgb_cuphead_best_v1';
})(window);
