(() => {
  const DATA = window.HUB_DATA;
  if (!DATA) return;

  let toastQueue = [];
  let toastBusy = false;
  let toastEl = null;

  function defaultProfile() {
    const num = Math.floor(1000 + Math.random() * 9000);
    return {
      nickname: '玩家' + num,
      xp: 0,
      unlocked: [],
      bestScores: {},
      playedGames: [],
      localLb: []
    };
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(DATA.STORAGE_KEY);
      if (!raw) return defaultProfile();
      const parsed = JSON.parse(raw);
      return {
        ...defaultProfile(),
        ...parsed,
        unlocked: Array.isArray(parsed.unlocked) ? parsed.unlocked : [],
        bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
        playedGames: Array.isArray(parsed.playedGames) ? parsed.playedGames : [],
        localLb: Array.isArray(parsed.localLb) ? parsed.localLb : []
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
      'padding:11px 14px;border-radius:12px;background:#141c2b;border:1.5px solid #f5b82e;' +
      'box-shadow:0 10px 28px rgba(0,0,0,0.55);color:#f8fafc;display:none;flex-direction:column;gap:2px;' +
      'font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;pointer-events:none;';
    el.innerHTML =
      '<strong id="hubSdkToastTitle" style="font-size:13px;color:#f5b82e;"></strong>' +
      '<span id="hubSdkToastDesc" style="font-size:12px;color:#f8fafc;"></span>';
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

    if (el.id === 'hubToast') {
      el.classList.remove('hidden');
    } else {
      el.style.display = 'flex';
    }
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
    pushToast('成就解锁 · ' + ach.title, ach.desc + ' (+' + ach.xp + ' XP)');
    return true;
  }

  function evaluateProgression(profile, prevRankId) {
    if (profile.playedGames.length >= 1) unlockAchievement(profile, 'first_play');
    if (profile.playedGames.length >= DATA.GAMES.length) unlockAchievement(profile, 'all_three');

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
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
    } catch (_) {}
  }

  async function fetchLeaderboard(gameId) {
    const profile = loadProfile();
    try {
      const res = await fetch('/api/leaderboard?gameId=' + encodeURIComponent(gameId), { cache: 'no-store' });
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

  function reportResult(gameId, event, payload) {
    const game = DATA.GAMES.find(g => g.id === gameId);
    if (!game) return null;

    const profile = loadProfile();
    const prevRankId = getRankInfo(profile.xp).current.id;
    if (!profile.playedGames.includes(game.id)) profile.playedGames.push(game.id);

    const data = payload || {};
    const score = Math.max(0, Math.round(Number(data.score) || 0));
    const prevBest = profile.bestScores[game.id] || 0;
    if (score > prevBest) profile.bestScores[game.id] = score;

    let earnedXp = 40;
    if (game.id === 'sky-gravity-boss') {
      if (event === 'win') {
        earnedXp = data.difficulty === 'regular' ? 220 : 140;
        unlockAchievement(profile, 'boss_clear');
        if (data.difficulty === 'regular' && data.grade === 'S') {
          unlockAchievement(profile, 'boss_s_rank');
        }
      } else {
        earnedXp = 45 + Math.round((Number(data.progress) || 0) * 0.6);
      }
      if ((Number(data.parries) || 0) >= 3) unlockAchievement(profile, 'boss_parry_3');
    } else if (game.id === 'neon-dodge') {
      earnedXp = Math.max(35, Math.min(260, Math.round(score / 8)));
      if (score >= 500) unlockAchievement(profile, 'neon_500');
      if (score >= 1500) unlockAchievement(profile, 'neon_1500');
    } else if (game.id === 'parry-rush') {
      earnedXp = Math.max(35, Math.min(260, Math.round(score / 8)));
      if ((Number(data.maxCombo) || 0) >= 10) unlockAchievement(profile, 'parry_combo_10');
      if (score >= 1500) unlockAchievement(profile, 'parry_rush_1500');
    }

    profile.xp += earnedXp;
    evaluateProgression(profile, prevRankId);
    saveProfile(profile);

    if (score > 0) submitLeaderboard(profile, game.id, score);
    pushToast('战绩已记录 · +' + earnedXp + ' XP', game.title + ' 本局得分 ' + score);
    return { earnedXp, score, profile, rankInfo: getRankInfo(profile.xp) };
  }

  window.HUB_SDK = {
    loadProfile,
    saveProfile,
    getRankInfo,
    pushToast,
    reportResult,
    fetchLeaderboard
  };
})();
