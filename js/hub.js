(() => {
  const DATA = window.HUB_DATA;
  if (!DATA) return;

  const dom = {
    navTabs: Array.from(document.querySelectorAll('.nav-tab')),
    views: Array.from(document.querySelectorAll('.tab-view')),
    playerRankBadge: document.getElementById('playerRankBadge'),
    playerNameBtn: document.getElementById('playerNameBtn'),
    playerNameText: document.getElementById('playerNameText'),
    playerXpText: document.getElementById('playerXpText'),
    btnHeroPlay: document.getElementById('btnHeroPlay'),
    gameGrid: document.getElementById('gameGrid'),
    lbFilterBar: document.getElementById('lbFilterBar'),
    leaderboardStatus: document.getElementById('leaderboardStatus'),
    leaderboardList: document.getElementById('leaderboardList'),
    btnRefreshLb: document.getElementById('btnRefreshLb'),
    achSummary: document.getElementById('achSummary'),
    achievementsGrid: document.getElementById('achievementsGrid'),
    rankCurrentCard: document.getElementById('rankCurrentCard'),
    ranksGrid: document.getElementById('ranksGrid'),
    gameModal: document.getElementById('gameModal'),
    modalGameTitle: document.getElementById('modalGameTitle'),
    modalRankPill: document.getElementById('modalRankPill'),
    btnExitGame: document.getElementById('btnExitGame'),
    gameFrame: document.getElementById('gameFrame'),
    nicknameModal: document.getElementById('nicknameModal'),
    nicknameInput: document.getElementById('nicknameInput'),
    btnSaveNickname: document.getElementById('btnSaveNickname'),
    btnCancelNickname: document.getElementById('btnCancelNickname'),
    hubToast: document.getElementById('hubToast'),
    hubToastTitle: document.getElementById('hubToastTitle'),
    hubToastDesc: document.getElementById('hubToastDesc')
  };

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

  let profile = loadProfile();
  let activeLbGame = 'all';
  let toastQueue = [];
  let toastBusy = false;

  function saveProfile() {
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
    if (dom.hubToastTitle) dom.hubToastTitle.textContent = item.title;
    if (dom.hubToastDesc) dom.hubToastDesc.textContent = item.desc;
    if (dom.hubToast) dom.hubToast.classList.remove('hidden');
    setTimeout(() => {
      if (dom.hubToast) dom.hubToast.classList.add('hidden');
      setTimeout(drainToast, 220);
    }, 2600);
  }

  function unlockAchievement(id) {
    if (profile.unlocked.includes(id)) return false;
    const ach = DATA.ACHIEVEMENTS.find(a => a.id === id);
    if (!ach) return false;
    profile.unlocked.push(id);
    profile.xp += ach.xp;
    pushToast('成就解锁 · ' + ach.title, ach.desc + ' (+' + ach.xp + ' XP)');
    return true;
  }

  function evaluateProgression(prevRankId) {
    if (profile.playedGames.length >= 1) unlockAchievement('first_play');
    if (profile.playedGames.length >= DATA.GAMES.length) unlockAchievement('all_three');

    let changed = true;
    while (changed) {
      changed = false;
      const r = getRankInfo(profile.xp).current;
      if (r.minXp >= 800 && unlockAchievement('rank_gold')) changed = true;
      if (r.minXp >= 2800 && unlockAchievement('rank_diamond')) changed = true;
      if (profile.xp >= 5000 && unlockAchievement('xp_5000')) changed = true;
    }

    const nextRank = getRankInfo(profile.xp).current;
    if (prevRankId && nextRank.id !== prevRankId) {
      pushToast('段位晋升 · ' + nextRank.name, nextRank.desc);
    }
  }

  function buildThumbSvg(game) {
    if (game.thumbType === 'boss') {
      return (
        '<div class="card-thumb thumb-boss">' +
          '<img class="thumb-bg" src="games/sky-gravity-boss/assets/bg_stage_p1.webp" alt="" />' +
          '<img class="thumb-avatar thumb-hero" src="games/sky-gravity-boss/assets/hero_icon.webp" alt="" />' +
          '<img class="thumb-avatar thumb-boss-img" src="games/sky-gravity-boss/assets/boss_avatar.webp" alt="" />' +
          '<span class="thumb-tag">' + game.badge + '</span>' +
        '</div>'
      );
    }
    if (game.thumbType === 'neon') {
      return (
        '<div class="card-thumb thumb-neon">' +
          '<svg viewBox="0 0 320 180" class="thumb-svg" aria-hidden="true">' +
            '<defs><linearGradient id="ng" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#082f49"/><stop offset="100%" stop-color="#090d16"/></linearGradient></defs>' +
            '<rect width="320" height="180" fill="url(#ng)"/>' +
            '<line x1="0" y1="60" x2="320" y2="120" stroke="#f43f5e" stroke-width="5" stroke-opacity="0.75"/>' +
            '<line x1="210" y1="0" x2="110" y2="180" stroke="#f43f5e" stroke-width="4" stroke-opacity="0.6"/>' +
            '<circle cx="96" cy="95" r="14" fill="#38bdf8" stroke="#ffffff" stroke-width="3"/>' +
            '<circle cx="235" cy="54" r="10" fill="#facc15" stroke="#ffffff" stroke-width="2"/>' +
            '<circle cx="248" cy="126" r="8" fill="#fb7185"/>' +
            '<circle cx="176" cy="134" r="7" fill="#fb7185"/>' +
          '</svg>' +
          '<span class="thumb-tag">' + game.badge + '</span>' +
        '</div>'
      );
    }
    return (
      '<div class="card-thumb thumb-parry">' +
        '<svg viewBox="0 0 320 180" class="thumb-svg" aria-hidden="true">' +
          '<rect width="320" height="180" fill="#1b0d20"/>' +
          '<line x1="0" y1="90" x2="320" y2="90" stroke="rgba(255,94,168,0.28)" stroke-width="3"/>' +
          '<line x1="160" y1="0" x2="160" y2="180" stroke="rgba(255,94,168,0.28)" stroke-width="3"/>' +
          '<circle cx="160" cy="90" r="34" fill="rgba(255,94,168,0.18)" stroke="#ff5ea8" stroke-width="4"/>' +
          '<circle cx="92" cy="90" r="15" fill="#ff5ea8" stroke="#140d0a" stroke-width="3"/>' +
          '<circle cx="236" cy="90" r="14" fill="#f5b82e" stroke="#140d0a" stroke-width="3"/>' +
          '<circle cx="160" cy="34" r="13" fill="#dc2626" stroke="#140d0a" stroke-width="3"/>' +
        '</svg>' +
        '<span class="thumb-tag">' + game.badge + '</span>' +
      '</div>'
    );
  }

  function renderProfileBar() {
    const info = getRankInfo(profile.xp);
    if (dom.playerRankBadge) {
      dom.playerRankBadge.textContent = info.current.name;
      dom.playerRankBadge.style.borderColor = info.current.color;
      dom.playerRankBadge.style.color = info.current.color;
    }
    if (dom.playerNameText) dom.playerNameText.textContent = profile.nickname;
    if (dom.playerXpText) dom.playerXpText.textContent = profile.xp + ' XP';
    if (dom.modalRankPill) dom.modalRankPill.textContent = info.current.name + ' · ' + profile.xp + ' XP';
  }

  function renderGames() {
    if (!dom.gameGrid) return;
    dom.gameGrid.innerHTML = DATA.GAMES.map(g => {
      const best = profile.bestScores[g.id] || 0;
      const played = profile.playedGames.includes(g.id);
      return (
        '<article class="game-card" data-game-id="' + g.id + '">' +
          buildThumbSvg(g) +
          '<div class="card-body">' +
            '<div class="card-meta">' +
              '<span class="genre-pill">' + g.genre + '</span>' +
              '<span class="best-pill">最高 ' + best + '</span>' +
            '</div>' +
            '<h3>' + g.title + '</h3>' +
            '<p class="card-desc">' + g.desc + '</p>' +
            '<div class="card-footer">' +
              '<span class="status-dot">' + (played ? '已挑战' : '未游玩') + ' · 沙盒隔离</span>' +
              '<button class="play-btn" type="button" data-launch="' + g.id + '">立即游玩</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');
  }

  function renderAchievements() {
    if (dom.achSummary) {
      dom.achSummary.textContent = '已解锁 ' + profile.unlocked.length + ' / ' + DATA.ACHIEVEMENTS.length;
    }
    if (!dom.achievementsGrid) return;
    dom.achievementsGrid.innerHTML = DATA.ACHIEVEMENTS.map(a => {
      const ok = profile.unlocked.includes(a.id);
      return (
        '<div class="ach-card' + (ok ? ' unlocked' : '') + '">' +
          '<div class="ach-icon">' +
            '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2">' +
              '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>' +
            '</svg>' +
          '</div>' +
          '<div class="ach-info">' +
            '<div class="ach-head"><strong>' + a.title + '</strong><span class="ach-xp">+' + a.xp + ' XP</span></div>' +
            '<p>' + a.desc + '</p>' +
          '</div>' +
          '<span class="ach-state">' + (ok ? '已达成' : '未解锁') + '</span>' +
        '</div>'
      );
    }).join('');
  }

  function renderRanks() {
    const info = getRankInfo(profile.xp);
    if (dom.rankCurrentCard) {
      const nextText = info.next
        ? ('距离下一段位「' + info.next.name + '」还需 ' + (info.next.minXp - profile.xp) + ' XP')
        : '已达最高传奇段位';
      dom.rankCurrentCard.innerHTML =
        '<div class="rank-hero-row">' +
          '<div>' +
            '<div class="rank-kicker">当前段位</div>' +
            '<h2 style="color:' + info.current.color + '">' + info.current.name + '</h2>' +
            '<p>' + info.current.desc + '</p>' +
          '</div>' +
          '<div class="rank-xp-box"><strong>' + profile.xp + '</strong><span>总经验 XP</span></div>' +
        '</div>' +
        '<div class="rank-progress-track"><div class="rank-progress-fill" style="width:' + info.pct + '%;background:' + info.current.color + '"></div></div>' +
        '<div class="rank-next-line">' + nextText + '</div>';
    }
    if (dom.ranksGrid) {
      dom.ranksGrid.innerHTML = DATA.RANKS.map((r, idx) => {
        const reached = profile.xp >= r.minXp;
        const isCurrent = r.id === info.current.id;
        return (
          '<div class="rank-tier-card' + (reached ? ' reached' : '') + (isCurrent ? ' current' : '') + '">' +
            '<span class="tier-index">TIER ' + (idx + 1) + '</span>' +
            '<strong style="color:' + r.color + '">' + r.name + '</strong>' +
            '<span class="tier-xp">' + r.minXp + ' XP</span>' +
            '<p>' + r.desc + '</p>' +
          '</div>'
        );
      }).join('');
    }
  }

  function gameTitleById(id) {
    const g = DATA.GAMES.find(item => item.id === id);
    return g ? g.title : id;
  }

  function renderLeaderboardRows(entries, isOnline) {
    if (dom.leaderboardStatus) {
      dom.leaderboardStatus.textContent = isOnline
        ? '已连接 Cloudflare KV 全球排行榜'
        : '当前展示本地离线战绩（联网部署后自动同步全服）';
    }
    if (!dom.leaderboardList) return;
    if (!entries || entries.length === 0) {
      dom.leaderboardList.innerHTML = '<div class="lb-empty">暂无上榜战绩，快去游玩一局抢占榜首吧！</div>';
      return;
    }
    dom.leaderboardList.innerHTML = entries.map((item, i) => {
      const isMe = item.nickname === profile.nickname;
      return (
        '<div class="lb-row' + (isMe ? ' me' : '') + '">' +
          '<span class="lb-pos">#' + (i + 1) + '</span>' +
          '<span class="lb-name">' + escapeHtml(item.nickname) + '</span>' +
          '<span class="lb-rank">' + escapeHtml(item.rank || '青铜新星') + '</span>' +
          '<span class="lb-game">' + escapeHtml(gameTitleById(item.gameId)) + '</span>' +
          '<strong class="lb-score">' + item.score + '</strong>' +
        '</div>'
      );
    }).join('');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function fetchLeaderboard(gameId) {
    if (dom.leaderboardStatus) dom.leaderboardStatus.textContent = '正在读取排行榜...';
    try {
      const res = await fetch('/api/leaderboard?gameId=' + encodeURIComponent(gameId), { cache: 'no-store' });
      const data = await res.json();
      if (data && data.ok && Array.isArray(data.entries)) {
        renderLeaderboardRows(data.entries, true);
        return;
      }
    } catch (_) {}
    const local = profile.localLb
      .filter(e => gameId === 'all' || e.gameId === gameId)
      .sort((a, b) => b.score - a.score)
      .slice(0, 30);
    renderLeaderboardRows(local, false);
  }

  async function submitLeaderboard(gameId, score) {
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
    saveProfile();

    try {
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry)
      });
    } catch (_) {}
  }

  function renderAll() {
    renderProfileBar();
    renderGames();
    renderAchievements();
    renderRanks();
  }

  function switchTab(tabId) {
    dom.navTabs.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabId));
    dom.views.forEach(v => v.classList.toggle('hidden', v.id !== 'view-' + tabId));
    if (tabId === 'leaderboard') fetchLeaderboard(activeLbGame);
  }

  function launchGame(gameId) {
    const game = DATA.GAMES.find(g => g.id === gameId);
    if (!game || !dom.gameModal || !dom.gameFrame) return;
    if (dom.modalGameTitle) dom.modalGameTitle.textContent = game.title + ' · 沙盒运行中';
    renderProfileBar();
    dom.gameFrame.src = game.path;
    dom.gameModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeGame() {
    if (!dom.gameModal || !dom.gameFrame) return;
    dom.gameFrame.src = 'about:blank';
    dom.gameModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    renderAll();
    if (!document.getElementById('view-leaderboard').classList.contains('hidden')) {
      fetchLeaderboard(activeLbGame);
    }
  }

  function handleSandboxMessage(e) {
    if (!dom.gameFrame || e.source !== dom.gameFrame.contentWindow) return;
    const msg = e.data;
    if (!msg || msg.type !== 'HUB_EVENT' || typeof msg.gameId !== 'string') return;
    const game = DATA.GAMES.find(g => g.id === msg.gameId);
    if (!game) return;

    const prevRankId = getRankInfo(profile.xp).current.id;
    if (!profile.playedGames.includes(game.id)) profile.playedGames.push(game.id);

    const payload = msg.data || {};
    const score = Math.max(0, Math.round(Number(payload.score) || 0));
    const prevBest = profile.bestScores[game.id] || 0;
    if (score > prevBest) profile.bestScores[game.id] = score;

    let earnedXp = 40;
    if (game.id === 'sky-gravity-boss') {
      if (msg.event === 'win') {
        earnedXp = payload.difficulty === 'regular' ? 220 : 140;
        unlockAchievement('boss_clear');
        if (payload.difficulty === 'regular' && payload.grade === 'S') {
          unlockAchievement('boss_s_rank');
        }
      } else {
        earnedXp = 45 + Math.round((Number(payload.progress) || 0) * 0.6);
      }
      if ((Number(payload.parries) || 0) >= 3) unlockAchievement('boss_parry_3');
    } else if (game.id === 'neon-dodge') {
      earnedXp = Math.max(35, Math.min(260, Math.round(score / 8)));
      if (score >= 500) unlockAchievement('neon_500');
      if (score >= 1500) unlockAchievement('neon_1500');
    } else if (game.id === 'parry-rush') {
      earnedXp = Math.max(35, Math.min(260, Math.round(score / 8)));
      if ((Number(payload.maxCombo) || 0) >= 10) unlockAchievement('parry_combo_10');
      if (score >= 1500) unlockAchievement('parry_rush_1500');
    }

    profile.xp += earnedXp;
    evaluateProgression(prevRankId);
    saveProfile();
    renderAll();

    if (score > 0) submitLeaderboard(game.id, score);
    pushToast('战绩已记录 · +' + earnedXp + ' XP', game.title + ' 本局得分 ' + score);
  }

  dom.navTabs.forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  if (dom.btnHeroPlay) {
    dom.btnHeroPlay.addEventListener('click', () => launchGame('sky-gravity-boss'));
  }

  if (dom.gameGrid) {
    dom.gameGrid.addEventListener('click', e => {
      const btn = e.target.closest('[data-launch]');
      if (btn) launchGame(btn.dataset.launch);
    });
  }

  if (dom.lbFilterBar) {
    dom.lbFilterBar.addEventListener('click', e => {
      const pill = e.target.closest('[data-game]');
      if (!pill) return;
      activeLbGame = pill.dataset.game;
      Array.from(dom.lbFilterBar.querySelectorAll('[data-game]')).forEach(el => {
        el.classList.toggle('active', el.dataset.game === activeLbGame);
      });
      fetchLeaderboard(activeLbGame);
    });
  }

  if (dom.btnRefreshLb) dom.btnRefreshLb.addEventListener('click', () => fetchLeaderboard(activeLbGame));
  if (dom.btnExitGame) dom.btnExitGame.addEventListener('click', closeGame);

  if (dom.playerNameBtn && dom.nicknameModal) {
    dom.playerNameBtn.addEventListener('click', () => {
      if (dom.nicknameInput) dom.nicknameInput.value = profile.nickname;
      dom.nicknameModal.classList.remove('hidden');
      if (dom.nicknameInput) dom.nicknameInput.focus();
    });
  }
  if (dom.btnCancelNickname && dom.nicknameModal) {
    dom.btnCancelNickname.addEventListener('click', () => dom.nicknameModal.classList.add('hidden'));
  }
  if (dom.btnSaveNickname && dom.nicknameModal) {
    dom.btnSaveNickname.addEventListener('click', () => {
      const next = dom.nicknameInput ? dom.nicknameInput.value.trim().slice(0, 20) : '';
      if (next) {
        profile.nickname = next;
        saveProfile();
        renderProfileBar();
      }
      dom.nicknameModal.classList.add('hidden');
    });
  }

  window.addEventListener('message', handleSandboxMessage);
  renderAll();
  window.HUB_APP = { launchGame, closeGame, switchTab, getProfile: () => profile };
})();
