(() => {
  const DATA = window.HUB_DATA;
  if (!DATA) return;

  // Optional absolute API origin so standalone game sites on other origins
  // (e.g. https://granny-escape.pages.dev) still report to the hub KV APIs.
  const API_BASE = typeof window.HUB_API_BASE === 'string'
    ? window.HUB_API_BASE.replace(/\/+$/, '')
    : '';

  let toastQueue = [];
  let toastBusy = false;
  let toastEl = null;

  function defaultProfile() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return {
      nickname: '玩家' + num,
      xp: 0,
      coins: 100,
      unlocked: [],
      bestScores: {},
      playCounts: {},
      playedGames: [],
      likedGames: [],
      favoriteGames: [],
      avatar: {
        skin: '#fde68a',
        shirt: '#2563eb',
        pants: '#334155',
        hat: 'cap'
      },
      localLb: [],
      importedResultIds: []
    };
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(DATA.STORAGE_KEY);
      if (!raw) return defaultProfile();
      const parsed = JSON.parse(raw);
      const def = defaultProfile();
      return {
        ...def,
        ...parsed,
        coins: Number.isFinite(Number(parsed.coins)) ? Number(parsed.coins) : def.coins,
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : [],
        bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
        playCounts: parsed.playCounts && typeof parsed.playCounts === 'object' ? parsed.playCounts : {},
        playedGames: Array.isArray(parsed.playedGames) ? parsed.playedGames : [],
        likedGames: Array.isArray(parsed.likedGames) ? parsed.likedGames : [],
        favoriteGames: Array.isArray(parsed.favoriteGames) ? parsed.favoriteGames : [],
        avatar: parsed.avatar && typeof parsed.avatar === 'object' ? { ...def.avatar, ...parsed.avatar } : def.avatar,
        localLb: Array.isArray(parsed.localLb) ? parsed.localLb : [],
        importedResultIds: Array.isArray(parsed.importedResultIds) ? parsed.importedResultIds : []
      };
    } catch (_) {
      return defaultProfile();
    }
  }

  function saveProfile(profile) {
    try {
      localStorage.setItem(DATA.STORAGE_KEY, JSON.stringify(profile));
    } catch (_) {}
  }

  function getRankInfo(xp) {
    let current = DATA.RANKS[0];
    let next = null;
    for (let i = 0; i < DATA.RANKS.length; i++) {
      if (xp >= DATA.RANKS[i].minXp) {
        current = DATA.RANKS[i];
        next = DATA.RANKS[i + 1] || null;
      }
    }
    const base = current.minXp;
    const target = next ? next.minXp : current.minXp;
    const pct = next ? Math.min(100, Math.round(((xp - base) / (target - base)) * 100)) : 100;
    return { current, next, pct };
  }

  function ensureToastEl() {
    if (toastEl) return toastEl;
    const existing = document.getElementById('hubToast');
    if (existing) {
      toastEl = existing;
      return toastEl;
    }
    const el = document.createElement('div');
    el.id = 'hubSdkToast';
    el.style.cssText =
      'position:fixed;right:14px;bottom:14px;z-index:9999;max-width:min(320px,90vw);' +
      'padding:11px 14px;border-radius:10px;background:#232527;border:1.5px solid #00b06f;' +
      'box-shadow:0 10px 28px rgba(0,0,0,0.55);color:#ffffff;display:none;flex-direction:column;gap:2px;' +
      'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;pointer-events:none;';
    el.innerHTML =
      '<strong id="hubSdkToastTitle" style="font-size:13px;color:#00b06f;"></strong>' +
      '<span id="hubSdkToastDesc" style="font-size:12px;color:#e5e7eb;"></span>';
    document.body.appendChild(el);
    toastEl = el;
    return toastEl;
  }

  function pushToast(title, desc) {
    toastQueue.push({ title, desc });
    if (!toastBusy) drainToast();
  }

  function drainToast() {
    if (toastQueue.length === 0) {
      toastBusy = false;
      return;
    }
    toastBusy = true;
    const item = toastQueue.shift();
    const el = ensureToastEl();
    const tEl = el.querySelector('#hubToastTitle, #hubSdkToastTitle');
    const dEl = el.querySelector('#hubToastDesc, #hubSdkToastDesc');
    if (tEl) tEl.textContent = item.title;
    if (dEl) dEl.textContent = item.desc;
    if (el.id === 'hubToast') el.classList.remove('hidden');
    else el.style.display = 'flex';
    setTimeout(() => {
      if (el.id === 'hubToast') el.classList.add('hidden');
      else el.style.display = 'none';
      setTimeout(drainToast, 220);
    }, 2600);
  }

  function unlockAchievement(profile, id) {
    if (profile.unlocked.includes(id)) return false;
    const ach = DATA.ACHIEVEMENTS.find(a => a.id === id);
    if (!ach) return false;
    profile.unlocked.push(id);
    profile.xp += ach.xp;
    profile.coins += Math.round(ach.xp / 2);
    pushToast('徽章解锁 · ' + ach.title, ach.desc + ' (+' + ach.xp + ' XP)');
    return true;
  }

  function evaluateProgression(profile, prevRankId) {
    if (profile.playedGames.length >= 1) unlockAchievement(profile, 'first_play');
    if (profile.playedGames.length >= DATA.GAMES.length) unlockAchievement(profile, 'all_four');

    let changed = true;
    while (changed) {
      changed = false;
      const r = getRankInfo(profile.xp).current;
      if (r.minXp >= 800 && unlockAchievement(profile, 'rank_gold')) changed = true;
      if (r.minXp >= 2800 && unlockAchievement(profile, 'rank_diamond')) changed = true;
      if (profile.xp >= 5000 && unlockAchievement(profile, 'xp_5000')) changed = true;
    }

    const nextRank = getRankInfo(profile.xp).current;
    if (prevRankId && nextRank.id !== prevRankId) {
      pushToast('段位晋升 · ' + nextRank.name, nextRank.desc);
    }
  }

  async function submitLeaderboard(profile, gameId, score) {
    const rankName = getRankInfo(profile.xp).current.name;
    const entry = {
      nickname: profile.nickname,
      gameId,
      score: Math.round(score),
      rank: rankName
    };
    const existing = profile.localLb.find(e => e.nickname === entry.nickname && e.gameId === gameId);
    if (!existing) profile.localLb.push(entry);
    else if (entry.score > existing.score) {
      existing.score = entry.score;
      existing.rank = rankName;
    }
    saveProfile(profile);

    try {
      await fetch(API_BASE + '/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
    } catch (_) {}
  }

  async function fetchStats() {
    try {
      const res = await fetch(API_BASE + '/api/stats', { cache: 'no-store' });
      const data = await res.json();
      if (data && data.ok && data.stats) return { online: true, stats: data.stats };
    } catch (_) {}
    return { online: false, stats: null };
  }

  async function sendStatAction(gameId, action) {
    try {
      const res = await fetch(API_BASE + '/api/stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId, action })
      });
      const data = await res.json();
      if (data && data.ok && data.stats) return data.stats;
    } catch (_) {}
    return null;
  }

  async function fetchLeaderboard(gameId) {
    const profile = loadProfile();
    try {
      const res = await fetch(API_BASE + '/api/leaderboard?gameId=' + encodeURIComponent(gameId), { cache: 'no-store' });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.entries)) {
        return { online: true, entries: data.entries };
      }
    } catch (_) {}
    const local = profile.localLb
      .filter(e => gameId === 'all' || e.gameId === gameId)
      .sort((a, b) => b.score - a.score)
      .slice(0, 30);
    return { online: false, entries: local };
  }

  // Applies one finished run to the local profile (XP, coins, best score, badges).
  function applyResultToProfile(profile, game, event, payload) {
    profile.playedGames = [game.id, ...profile.playedGames.filter(id => id !== game.id)];

    const data = payload || {};
    const score = Math.max(0, Math.round(Number(data.score) || 0));
    const prevBest = profile.bestScores[game.id] || 0;
    if (score > prevBest) profile.bestScores[game.id] = score;
    profile.playCounts[game.id] = (profile.playCounts[game.id] || 0) + 1;

    let earnedXp = 40;
    if (game.id === 'sky-gravity-boss') {
      if (event === 'win') {
        earnedXp = data.difficulty === 'regular' ? 220 : 140;
        unlockAchievement(profile, 'boss_clear');
        if (data.difficulty === 'regular' && data.grade === 'S') unlockAchievement(profile, 'boss_s_rank');
      } else {
        earnedXp = 45 + Math.round((Number(data.progress) || 0) * 0.6);
      }
      if ((Number(data.parries) || 0) >= 3) unlockAchievement(profile, 'boss_parry_3');
    } else if (game.id === 'obby-tower') {
      earnedXp = Math.max(40, Math.min(240, Math.round(score / 8)));
      if ((Number(data.stage) || 1) >= 4) unlockAchievement(profile, 'obby_stage_4');
      if (score >= 1000) unlockAchievement(profile, 'obby_score_1000');
    } else if (game.id === 'neon-dodge') {
      earnedXp = Math.max(35, Math.min(260, Math.round(score / 8)));
      if (score >= 500) unlockAchievement(profile, 'neon_500');
      if (score >= 1500) unlockAchievement(profile, 'neon_1500');
    } else if (game.id === 'parry-rush') {
      earnedXp = Math.max(35, Math.min(260, Math.round(score / 8)));
      if ((Number(data.maxCombo) || 0) >= 10) unlockAchievement(profile, 'parry_combo_10');
      if (score >= 1500) unlockAchievement(profile, 'parry_rush_1500');
    } else if (game.id === 'granny-escape') {
      const won = event === 'win' || Number(data.escaped) === 1;
      const diff = Number(data.difficulty) || 0;
      const days = Math.max(1, Number(data.daysUsed) || 1);
      if (won) {
        earnedXp = diff === 3 ? 280 : (diff === 2 ? 220 : (diff === 0 ? 170 : 120));
        unlockAchievement(profile, 'granny_escape');
        if (days <= 2) unlockAchievement(profile, 'granny_speedrun');
        if (diff === 2 || diff === 3) unlockAchievement(profile, 'granny_hardcore');
      } else {
        earnedXp = Math.max(40, Math.min(110, 35 + days * 15));
      }
    }

    const earnedCoins = Math.max(10, Math.round(earnedXp * 0.6));
    profile.xp += earnedXp;
    profile.coins += earnedCoins;
    return { earnedXp, earnedCoins, score };
  }

  function reportResult(gameId, event, payload) {
    const game = DATA.GAMES.find(g => g.id === gameId);
    if (!game) return null;

    const profile = loadProfile();
    const prevRankId = getRankInfo(profile.xp).current.id;
    const { earnedXp, earnedCoins, score } = applyResultToProfile(profile, game, event, payload);
    evaluateProgression(profile, prevRankId);
    saveProfile(profile);

    if (score > 0) submitLeaderboard(profile, game.id, score);
    sendStatAction(game.id, 'play');
    pushToast('体验结算 · +' + earnedXp + ' XP / +' + earnedCoins + ' 墨水币', game.title + ' 得分 ' + score);
    return { earnedXp, earnedCoins, score, profile, rankInfo: getRankInfo(profile.xp) };
  }

  // Imports runs finished on a standalone game origin (localStorage is per-origin).
  // Stats and leaderboard were already sent by the game site, so only the local
  // profile is updated here. Each run id is applied at most once.
  function importExternalResults(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return 0;
    const profile = loadProfile();
    const prevRankId = getRankInfo(profile.xp).current.id;
    let imported = 0;
    let totalXp = 0;
    for (const item of entries.slice(0, 30)) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' ? item.id.slice(0, 40) : '';
      const game = DATA.GAMES.find(g => g.id === item.gameId);
      if (!id || !game || profile.importedResultIds.includes(id)) continue;
      const event = item.event === 'win' ? 'win' : 'lose';
      const res = applyResultToProfile(profile, game, event, item.payload || {});
      profile.importedResultIds.push(id);
      totalXp += res.earnedXp;
      imported++;
    }
    if (imported === 0) return 0;
    profile.importedResultIds = profile.importedResultIds.slice(-200);
    evaluateProgression(profile, prevRankId);
    saveProfile(profile);
    pushToast('战绩已同步 · +' + totalXp + ' XP', '已从独立游戏站点同步 ' + imported + ' 局战绩');
    return imported;
  }

  function renderAvatarSvg(avatar, size = 72) {
    const a = avatar || defaultProfile().avatar;
    let hatSvg = '';
    if (a.hat === 'cap') {
      hatSvg = '<rect x="26" y="10" width="48" height="10" rx="3" fill="#dc2626" stroke="#111214" stroke-width="2"/><rect x="24" y="17" width="60" height="5" rx="2" fill="#991b1b" stroke="#111214" stroke-width="2"/>';
    } else if (a.hat === 'straw') {
      hatSvg = '<path d="M58 20 L65 4 L78 2 L79 8 L69 10 L64 20 Z" fill="#f8fafc" stroke="#111214" stroke-width="2"/><line x1="63" y1="12" x2="68" y2="13" stroke="#dc2626" stroke-width="3"/>';
    } else if (a.hat === 'headphones') {
      hatSvg = '<path d="M24 38 C24 14, 76 14, 76 38" fill="none" stroke="#38bdf8" stroke-width="5"/><rect x="19" y="28" width="9" height="18" rx="4" fill="#1f2937" stroke="#38bdf8" stroke-width="2"/><rect x="72" y="28" width="9" height="18" rx="4" fill="#1f2937" stroke="#38bdf8" stroke-width="2"/>';
    } else if (a.hat === 'crown') {
      hatSvg = '<polygon points="28,20 33,5 44,14 50,3 56,14 67,5 72,20" fill="#facc15" stroke="#111214" stroke-width="2"/>';
    }
    return (
      '<svg viewBox="0 0 100 116" width="' + size + '" height="' + Math.round(size * 1.16) + '" aria-hidden="true">' +
        '<rect x="28" y="80" width="19" height="30" rx="3" fill="' + a.pants + '" stroke="#111214" stroke-width="2.5"/>' +
        '<rect x="53" y="80" width="19" height="30" rx="3" fill="' + a.pants + '" stroke="#111214" stroke-width="2.5"/>' +
        '<rect x="13" y="48" width="14" height="32" rx="4" fill="' + a.skin + '" stroke="#111214" stroke-width="2.5"/>' +
        '<rect x="73" y="48" width="14" height="32" rx="4" fill="' + a.skin + '" stroke="#111214" stroke-width="2.5"/>' +
        '<rect x="27" y="46" width="46" height="36" rx="4" fill="' + a.shirt + '" stroke="#111214" stroke-width="2.5"/>' +
        '<rect x="30" y="18" width="40" height="30" rx="7" fill="' + a.skin + '" stroke="#111214" stroke-width="2.5"/>' +
        '<circle cx="42" cy="31" r="2.7" fill="#111214"/>' +
        '<circle cx="58" cy="31" r="2.7" fill="#111214"/>' +
        '<path d="M43 38 Q50 43 57 38" fill="none" stroke="#111214" stroke-width="2.3" stroke-linecap="round"/>' +
        hatSvg +
      '</svg>'
    );
  }

  window.HUB_SDK = {
    loadProfile,
    saveProfile,
    getRankInfo,
    pushToast,
    reportResult,
    importExternalResults,
    fetchLeaderboard,
    fetchStats,
    sendStatAction,
    renderAvatarSvg
  };
})();
