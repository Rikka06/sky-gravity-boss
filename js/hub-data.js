window.HUB_DATA = {
  STORAGE_KEY: 'inkwell_arcade_hub_v1',
  GAMES: [
    {
      id: 'sky-gravity-boss',
      title: '天降重力霸主',
      subtitle: '1930s 复古卡通横版弹幕 BOSS 战',
      genre: '动作 BOSS 战',
      badge: '热门主打',
      players: '单人硬核',
      path: 'games/sky-gravity-boss/index.html',
      accent: '#dc2626',
      thumbType: 'boss',
      desc: '化身橡皮管茶杯英雄，迎战三阶段 7 大招式重力霸主。支持虚拟摇杆、粉色招架、烟雾瞬移与五牌必杀洪流。'
    },
    {
      id: 'neon-dodge',
      title: '霓虹弹幕生存',
      subtitle: '高密度激光矩阵极速穿梭挑战',
      genre: '生存躲避',
      badge: '新上架',
      players: '单人竞速',
      path: 'games/neon-dodge/index.html',
      accent: '#38bdf8',
      thumbType: 'neon',
      desc: '指尖滑控穿梭密集霓虹弹幕与激光预警线，利用相位闪避穿越火网，收集金色能量核心冲击全服高分。'
    },
    {
      id: 'parry-rush',
      title: '粉色招架狂潮',
      subtitle: '四向节拍精准招架连击挑战',
      genre: '节奏反应',
      badge: '手速考验',
      players: '连击街机',
      path: 'games/parry-rush/index.html',
      accent: '#ff5ea8',
      thumbType: 'parry',
      desc: '看准粉色与金色能量球进入中心圆环的瞬间果断招架，避开红色尖刺炸弹，冲击最高连击倍率。'
    }
  ],
  RANKS: [
    { id: 'bronze', name: '青铜新星', minXp: 0, color: '#cd7f32', desc: '踏入墨水岛游乐大厅的第一步' },
    { id: 'silver', name: '白银探索者', minXp: 300, color: '#cbd5e1', desc: '熟练掌握躲避与基础招架技巧' },
    { id: 'gold', name: '黄金挑战者', minXp: 800, color: '#f5b82e', desc: '游刃有余穿梭弹幕的进阶玩家' },
    { id: 'platinum', name: '铂金守望者', minXp: 1600, color: '#38bdf8', desc: '在多款沙盒街机中稳居前列' },
    { id: 'diamond', name: '钻石战神', minXp: 2800, color: '#818cf8', desc: '兼具反应速度与极限操作的精英' },
    { id: 'master', name: '大师宗师', minXp: 4500, color: '#f43f5e', desc: '统治墨水岛排行榜的顶尖高手' },
    { id: 'legend', name: '墨水王者', minXp: 7000, color: '#facc15', desc: '站在全服巅峰的传奇街机之王' }
  ],
  ACHIEVEMENTS: [
    { id: 'first_play', title: '初入墨水岛', desc: '完成任意 1 局沙盒游戏', xp: 60 },
    { id: 'all_three', title: '全能试玩官', desc: '体验大厅全部 3 款隔离沙盒游戏', xp: 150 },
    { id: 'boss_clear', title: '重力征服者', desc: '击败《天降重力霸主》任意难度', xp: 280 },
    { id: 'boss_s_rank', title: 'S 级传说', desc: '在标准难度以 S 级评价通关霸主', xp: 450 },
    { id: 'boss_parry_3', title: '粉光捕手', desc: '单局《天降重力霸主》招架至少 3 次', xp: 160 },
    { id: 'neon_500', title: '霓虹行者', desc: '《霓虹弹幕生存》单局达到 500 分', xp: 150 },
    { id: 'neon_1500', title: '光束幽灵', desc: '《霓虹弹幕生存》单局达到 1500 分', xp: 320 },
    { id: 'parry_combo_10', title: '节奏大师', desc: '《粉色招架狂潮》达成 10 连击', xp: 160 },
    { id: 'parry_rush_1500', title: '粉红狂潮', desc: '《粉色招架狂潮》单局达到 1500 分', xp: 320 },
    { id: 'rank_gold', title: '黄金荣耀', desc: '大厅段位晋升至黄金挑战者', xp: 180 },
    { id: 'rank_diamond', title: '璀璨钻石', desc: '大厅段位晋升至钻石战神', xp: 280 },
    { id: 'xp_5000', title: '街机收藏家', desc: '大厅总经验累计达到 5000 XP', xp: 400 }
  ]
};
