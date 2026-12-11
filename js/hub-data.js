window.HUB_DATA = {
  STORAGE_KEY: 'inkwell_arcade_hub_v1',
  GAMES: [
    {
      id: 'sky-gravity-boss',
      title: '天降重力霸主',
      creator: 'InkwellStudio',
      genre: '动作 BOSS',
      badge: '热门',
      rating: 97,
      playing: '1.8K',
      path: 'games/sky-gravity-boss/index.html',
      accent: '#dc2626',
      thumbType: 'boss',
      desc: '1930s 茶杯头卡通横版 BOSS 战：三阶段 7 大重力招式、真原声爵士配乐、虚拟摇杆、粉色招架与五牌必杀。'
    },
    {
      id: 'obby-tower',
      title: '墨水岛跑酷塔 Obby',
      creator: 'BlockCraftTeam',
      genre: 'Obby 跑酷',
      badge: '经典 Obby',
      rating: 95,
      playing: '2.4K',
      path: 'games/obby-tower/index.html',
      accent: '#00b06f',
      thumbType: 'obby',
      desc: '经典方块 Obby 向上攀登挑战！踏稳彩色浮台、跃过红色熔岩陷阱方块，不断突破检查点收集金币。'
    },
    {
      id: 'neon-dodge',
      title: '霓虹弹幕生存',
      creator: 'VectorWorks',
      genre: '生存躲避',
      badge: '竞速',
      rating: 92,
      playing: '940',
      path: 'games/neon-dodge/index.html',
      accent: '#38bdf8',
      thumbType: 'neon',
      desc: '指尖穿梭密集霓虹弹幕与激光预警线，利用相位闪避穿越火网，收集金色能量核心冲击高分榜。'
    },
    {
      id: 'parry-rush',
      title: '粉色招架狂潮',
      creator: 'InkwellStudio',
      genre: '节奏反应',
      badge: '高难',
      rating: 94,
      playing: '1.1K',
      path: 'games/parry-rush/index.html',
      accent: '#ff5ea8',
      thumbType: 'parry',
      desc: '看准粉色与金色能量球进入招架圈的瞬间果断出手，避开红色尖刺炸弹，冲击极限连击倍率。'
    }
  ],
  RANKS: [
    { id: 'bronze', name: '青铜新星', minXp: 0, color: '#cd7f32', desc: '踏入墨水岛体验大厅的第一步' },
    { id: 'silver', name: '白银探索者', minXp: 300, color: '#cbd5e1', desc: '熟练掌握躲避与基础招架技巧' },
    { id: 'gold', name: '黄金挑战者', minXp: 800, color: '#f5b82e', desc: '游刃有余穿梭弹幕的进阶玩家' },
    { id: 'platinum', name: '铂金守望者', minXp: 1600, color: '#38bdf8', desc: '在多款体验中稳居前列' },
    { id: 'diamond', name: '钻石战神', minXp: 2800, color: '#818cf8', desc: '兼具反应速度与极限操作的精英' },
    { id: 'master', name: '大师宗师', minXp: 4500, color: '#f43f5e', desc: '统治全服排行榜的顶尖高手' },
    { id: 'legend', name: '墨水王者', minXp: 7000, color: '#facc15', desc: '站在全服巅峰的传奇体验家' }
  ],
  ACHIEVEMENTS: [
    { id: 'first_play', gameId: 'all', title: '初入大厅', desc: '完成任意 1 局独立游戏体验', xp: 60 },
    { id: 'all_four', gameId: 'all', title: '全能玩家', desc: '玩遍大厅全部 4 款独立游戏', xp: 200 },
    { id: 'boss_clear', gameId: 'sky-gravity-boss', title: '重力征服者', desc: '击败《天降重力霸主》任意难度', xp: 280 },
    { id: 'boss_s_rank', gameId: 'sky-gravity-boss', title: 'S 级传说', desc: '标准难度以 S 级评价通关霸主', xp: 450 },
    { id: 'boss_parry_3', gameId: 'sky-gravity-boss', title: '粉光捕手', desc: '单局《天降重力霸主》招架至少 3 次', xp: 160 },
    { id: 'obby_stage_4', gameId: 'obby-tower', title: '高塔攀登者', desc: '《墨水岛跑酷塔》到达第 4 检查点', xp: 150 },
    { id: 'obby_score_1000', gameId: 'obby-tower', title: 'Obby 大师', desc: '《墨水岛跑酷塔》单局达到 1000 分', xp: 280 },
    { id: 'neon_500', gameId: 'neon-dodge', title: '霓虹行者', desc: '《霓虹弹幕生存》单局达到 500 分', xp: 150 },
    { id: 'neon_1500', gameId: 'neon-dodge', title: '光束幽灵', desc: '《霓虹弹幕生存》单局达到 1500 分', xp: 320 },
    { id: 'parry_combo_10', gameId: 'parry-rush', title: '节奏大师', desc: '《粉色招架狂潮》达成 10 连击', xp: 160 },
    { id: 'parry_rush_1500', gameId: 'parry-rush', title: '粉红狂潮', desc: '《粉色招架狂潮》单局达到 1500 分', xp: 320 },
    { id: 'rank_gold', gameId: 'all', title: '黄金荣耀', desc: '大厅段位晋升至黄金挑战者', xp: 180 },
    { id: 'rank_diamond', gameId: 'all', title: '璀璨钻石', desc: '大厅段位晋升至钻石战神', xp: 280 },
    { id: 'xp_5000', gameId: 'all', title: '体验收藏家', desc: '大厅总经验累计达到 5000 XP', xp: 400 }
  ],
  AVATAR_PARTS: {
    skins: [
      { id: 'cream', name: '经典奶油', color: '#fde68a' },
      { id: 'porcelain', name: '茶杯瓷白', color: '#f6ead4' },
      { id: 'sky', name: '酷蓝方块', color: '#7dd3fc' },
      { id: 'peach', name: '暖桃粉', color: '#fecdd3' }
    ],
    shirts: [
      { id: 'roblox_blue', name: '探险蓝衫', color: '#2563eb' },
      { id: 'emerald', name: '翠绿夹克', color: '#00b06f' },
      { id: 'crimson', name: '霸主赤红', color: '#dc2626' },
      { id: 'obsidian', name: '暗夜黑卫衣', color: '#27272a' },
      { id: 'gold', name: '王者金袍', color: '#d97706' }
    ],
    pants: [
      { id: 'slate', name: '深灰工装', color: '#334155' },
      { id: 'navy', name: '牛仔深蓝', color: '#1e3a8a' },
      { id: 'red_shorts', name: '茶杯红裤', color: '#b91c1c' },
      { id: 'charcoal', name: '碳黑长裤', color: '#18181b' }
    ],
    hats: [
      { id: 'none', name: '无头饰', minXp: 0 },
      { id: 'cap', name: '复古鸭舌帽', minXp: 0 },
      { id: 'straw', name: '茶杯红白吸管', minXp: 300 },
      { id: 'headphones', name: '街头霓虹耳机', minXp: 800 },
      { id: 'crown', name: '墨水王者皇冠', minXp: 2800 }
    ]
  }
};
