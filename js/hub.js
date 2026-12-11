(() => {
  const DATA = window.HUB_DATA;
  const SDK = window.HUB_SDK;
  if (!DATA || !SDK) return;

  const dom = {
    sideTabs: Array.from(document.querySelectorAll('.side-tab')),
    views: Array.from(document.querySelectorAll('.tab-view')),
    searchInput: document.getElementById('searchInput'),
    playerCoinsText: document.getElementById('playerCoinsText'),
    playerRankBadge: document.getElementById('playerRankBadge'),
    playerNameBtn: document.getElementById('playerNameBtn'),
    playerNameText: document.getElementById('playerNameText'),
    headerAvatar: document.getElementById('headerAvatar'),
    homeGreeting: document.getElementById('homeGreeting'),
    continueGrid: document.getElementById('continueGrid'),
    recommendedGrid: document.getElementById('recommendedGrid'),
    discoverCount: document.getElementById('discoverCount'),
    genreBar: document.getElementById('genreBar'),
    discoverGrid: document.getElementById('discoverGrid'),
    avatarPreview: document.getElementById('avatarPreview'),
    avatarStageName: document.getElementById('avatarStageName'),
    avatarStageRank: document.getElementById('avatarStageRank'),
    avatarControls: document.getElementById('avatarControls'),
    lbFilterBar: document.getElementById('lbFilterBar'),
    leaderboardStatus: document.getElementById('leaderboardStatus'),
    leaderboardList: document.getElementById('leaderboardList'),
    btnRefreshLb: document.getElementById('btnRefreshLb'),
    achSummary: document.getElementById('achSummary'),
    rankCurrentCard: document.getElementById('rankCurrentCard'),
    ranksGrid: document.getElementById('ranksGrid'),
    achievementsGrid: document.getElementById('achievementsGrid'),
    expModal: document.getElementById('expModal'),
    btnCloseExp: document.getElementById('btnCloseExp'),
    expCover: document.getElementById('expCover'),
    expGenre: document.getElementById('expGenre'),
    expTitle: document.getElementById('expTitle'),
    expCreator: document.getElementById('expCreator'),
    expLikes: document.getElementById('expLikes'),
    expPlays: document.getElementById('expPlays'),
    expBest: document.getElementById('expBest'),
    expUrlLine: document.getElementById('expUrlLine'),
    expPlayLink: document.getElementById('expPlayLink'),
    btnLikeGame: document.getElementById('btnLikeGame'),
    btnFavGame: document.getElementById('btnFavGame'),
    expDesc: document.getElementById('expDesc'),
    expBadgesList: document.getElementById('expBadgesList'),
    nicknameModal: document.getElementById('nicknameModal'),
    nicknameInput: document.getElementById('nicknameInput'),
    btnSaveNickname: document.getElementById('btnSaveNickname'),
    btnCancelNickname: document.getElementById('btnCancelNickname')
  };

  let profile = SDK.loadProfile();
  let remoteStats = null;
  let activeGenre = 'all';
  let activeLbGame = 'all';
  let searchQuery = '';
  let activeDetailGameId = null;

  function getRealGameCounts(gameId) {
    const localPlays = (profile.playCounts && profile.playCounts[gameId]) || 0;
    const localLiked = profile.likedGames.includes(gameId) ? 1 : 0;
    const srv = remoteStats && remoteStats[gameId];
    return {
      plays: srv ? Math.max(srv.plays, localPlays) : localPlays,
      likes: srv ? Math.max(srv.likes, localLiked) : localLiked
    };
  }

  function isExternalGame(game) {
    return /^https?:\/\//i.test(game.path);
  }

  // External standalone sites get the lobby nickname so leaderboard names match.
  function gameHref(game) {
    if (!isExternalGame(game)) return game.path;
    const sep = game.path.indexOf('?') >= 0 ? '&' : '?';
    return game.path + sep + 'from=inkblox&nick=' + encodeURIComponent(profile.nickname);
  }

  function gameRouteText(game) {
    if (isExternalGame(game)) return game.path.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    return '/' + game.path.replace(/index\.html$/, '');
  }

  function buildThumbArtwork(game) {
    if (game.thumbType === 'boss') {
      return '<img src="games/sky-gravity-boss/assets/bg_stage_p1.webp" alt="' + game.title + '" />';
    }
    if (game.thumbType === 'obby') {
      return (
        '<svg viewBox="0 0 320 200" class="tile-svg" aria-hidden="true">' +
          '<rect width="320" height="200" fill="#171b22"/>' +
          '<rect x="26" y="148" width="90" height="16" rx="4" fill="#00b06f"/>' +
          '<rect x="134" y="114" width="84" height="16" rx="4" fill="#38bdf8"/>' +
          '<rect x="198" y="76" width="92" height="16" rx="4" fill="#f5b82e"/>' +
          '<rect x="64" y="84" width="54" height="12" rx="3" fill="#ef4444"/>' +
          '<circle cx="244" cy="54" r="11" fill="#f5b82e" stroke="#fff" stroke-width="2.5"/>' +
          '<rect x="158" y="80" width="24" height="28" rx="4" fill="#38bdf8" stroke="#111214" stroke-width="2"/>' +
          '<rect x="160" y="64" width="20" height="16" rx="4" fill="#fde68a" stroke="#111214" stroke-width="2"/>' +
        '</svg>'
      );
    }
    if (game.thumbType === 'neon') {
      return (
        '<svg viewBox="0 0 320 200" class="tile-svg" aria-hidden="true">' +
          '<rect width="320" height="200" fill="#08121e"/>' +
          '<line x1="0" y1="62" x2="320" y2="138" stroke="#f43f5e" stroke-width="6" stroke-opacity="0.78"/>' +
          '<line x1="215" y1="0" x2="108" y2="200" stroke="#f43f5e" stroke-width="5" stroke-opacity="0.6"/>' +
          '<circle cx="96" cy="108" r="15" fill="#38bdf8" stroke="#fff" stroke-width="3"/>' +
          '<circle cx="235" cy="56" r="11" fill="#facc15" stroke="#fff" stroke-width="2"/>' +
          '<circle cx="246" cy="142" r="8" fill="#fb7185"/>' +
        '</svg>'
      );
    }
    if (game.thumbType === 'granny') {
      return (
        '<svg viewBox="0 0 320 200" class="tile-svg" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="grannyCardBg" x1="0" y1="0" x2="0" y2="1">' +
              '<stop offset="0%" stop-color="#11131a"/>' +
              '<stop offset="100%" stop-color="#2b1218"/>' +
            '</linearGradient>' +
          '</defs>' +
          '<rect width="320" height="200" fill="url(#grannyCardBg)"/>' +
          '<circle cx="256" cy="44" r="24" fill="#fde68a" opacity="0.88"/>' +
          '<polygon points="46,162 46,88 124,42 202,88 202,162" fill="#181920" stroke="#3b262d" stroke-width="3"/>' +
          '<rect x="112" y="78" width="24" height="24" rx="2" fill="#f59e0b" opacity="0.88"/>' +
          '<line x1="124" y1="78" x2="124" y2="102" stroke="#181920" stroke-width="2.5"/>' +
          '<line x1="112" y1="90" x2="136" y2="90" stroke="#181920" stroke-width="2.5"/>' +
          '<rect x="108" y="120" width="32" height="42" rx="3" fill="#0d0e12" stroke="#52353d" stroke-width="2"/>' +
          '<line x1="104" y1="132" x2="144" y2="138" stroke="#9a3412" stroke-width="4"/>' +
          '<line x1="104" y1="148" x2="144" y2="144" stroke="#9a3412" stroke-width="4"/>' +
          '<rect x="0" y="160" width="320" height="40" fill="#0c0d11"/>' +
          '<polygon points="0,196 184,126 196,158 0,200" fill="#fde68a" opacity="0.10"/>' +
          '<circle cx="232" cy="116" r="14" fill="#e5e7eb"/>' +
          '<rect x="223" y="112" width="7" height="5" rx="1" fill="#111214"/>' +
          '<rect x="234" y="112" width="7" height="5" rx="1" fill="#111214"/>' +
          '<path d="M214,162 L219,130 L245,130 L250,162 Z" fill="#1f232c"/>' +
          '<line x1="250" y1="138" x2="278" y2="108" stroke="#b45309" stroke-width="4" stroke-linecap="round"/>' +
        '</svg>'
      );
    }
    return (
      '<svg viewBox="0 0 320 200" class="tile-svg" aria-hidden="true">' +
        '<rect width="320" height="200" fill="#1b0d20"/>' +
        '<line x1="0" y1="100" x2="320" y2="100" stroke="rgba(255,94,168,0.28)" stroke-width="3"/>' +
        '<line x1="160" y1="0" x2="160" y2="200" stroke="rgba(255,94,168,0.28)" stroke-width="3"/>' +
        '<circle cx="160" cy="100" r="36" fill="rgba(255,94,168,0.18)" stroke="#ff5ea8" stroke-width="4"/>' +
        '<circle cx="88" cy="100" r="15" fill="#ff5ea8" stroke="#140d0a" stroke-width="3"/>' +
        '<circle cx="238" cy="100" r="14" fill="#f5b82e" stroke="#140d0a" stroke-width="3"/>' +
        '<circle cx="160" cy="34" r="13" fill="#dc2626" stroke="#140d0a" stroke-width="3"/>' +
      '</svg>'
    );
  }

  function renderExperienceTile(g) {
    const counts = getRealGameCounts(g.id);
    const best = profile.bestScores[g.id] || 0;
    const routeText = gameRouteText(g);
    return (
      '<article class="rbx-tile" data-open-exp="' + g.id + '">' +
        '<div class="tile-thumb-wrap">' +
          buildThumbArtwork(g) +
          '<span class="tile-badge">' + g.badge + '</span>' +
          '<a class="tile-quick-play" href="' + gameHref(g) + '" title="直接开始游玩" aria-label="开始游玩 ' + g.title + '">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>' +
          '</a>' +
        '</div>' +
        '<div class="tile-title">' + g.title + '</div>' +
        '<div class="tile-stats">' +
          '<span class="tile-stat-item">' +
            '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>' +
            counts.likes +
          '</span>' +
          '<span class="tile-stat-item">' +
            '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>' +
            counts.plays + ' 次' +
          '</span>' +
          '<span class="tile-stat-item">最高 ' + best + '</span>' +
        '</div>' +
        '<div class="tile-url">' + routeText + '</div>' +
      '</article>'
    );
  }

  function renderHeader() {
    const info = SDK.getRankInfo(profile.xp);
    if (dom.playerCoinsText) dom.playerCoinsText.textContent = String(profile.coins);
    if (dom.playerRankBadge) {
      dom.playerRankBadge.textContent = info.current.name;
      dom.playerRankBadge.style.color = info.current.color;
    }
    if (dom.playerNameText) dom.playerNameText.textContent = profile.nickname;
    if (dom.headerAvatar) dom.headerAvatar.innerHTML = SDK.renderAvatarSvg(profile.avatar, 24);
  }

  function renderHome() {
    const info = SDK.getRankInfo(profile.xp);
    if (dom.homeGreeting) {
      const nextHint = info.next
        ? ('距「' + info.next.name + '」还差 ' + (info.next.minXp - profile.xp) + ' XP')
        : '已达最高段位';
      dom.homeGreeting.innerHTML =
        '<div class="greet-left">' +
          '<div class="greet-avatar-box">' + SDK.renderAvatarSvg(profile.avatar, 54) + '</div>' +
          '<div class="greet-copy">' +
            '<h1>你好，' + escapeHtml(profile.nickname) + '</h1>' +
            '<p>' + info.current.name + ' · 已解锁 ' + profile.unlocked.length + '/' + DATA.ACHIEVEMENTS.length + ' 枚徽章</p>' +
          '</div>' +
        '</div>' +
        '<div class="greet-right">' +
          '<span class="greet-xp-line">' + profile.xp + ' XP · ' + nextHint + '</span>' +
          '<div class="greet-bar"><div class="greet-bar-fill" style="width:' + info.pct + '%"></div></div>' +
        '</div>';
    }

    const contGames = profile.playedGames.length > 0
      ? profile.playedGames.map(id => DATA.GAMES.find(g => g.id === id)).filter(Boolean)
      : DATA.GAMES;
    if (dom.continueGrid) dom.continueGrid.innerHTML = contGames.map(renderExperienceTile).join('');
    if (dom.recommendedGrid) dom.recommendedGrid.innerHTML = DATA.GAMES.map(renderExperienceTile).join('');
  }

  function renderDiscover() {
    const q = searchQuery.trim().toLowerCase();
    const list = DATA.GAMES.filter(g => {
      const matchGenre = activeGenre === 'all' || g.genre === activeGenre;
      const matchSearch = !q || g.title.toLowerCase().includes(q) || g.creator.toLowerCase().includes(q) || g.genre.toLowerCase().includes(q);
      return matchGenre && matchSearch;
    });
    if (dom.discoverCount) dom.discoverCount.textContent = '共 ' + list.length + ' 款独立体验';
    if (dom.discoverGrid) {
      dom.discoverGrid.innerHTML = list.length > 0
        ? list.map(renderExperienceTile).join('')
        : '<div class="lb-empty" style="grid-column:1/-1;">没有找到匹配的体验，换个关键词试试吧！</div>';
    }
  }

  function renderAvatarStudio() {
    const info = SDK.getRankInfo(profile.xp);
    if (dom.avatarPreview) dom.avatarPreview.innerHTML = SDK.renderAvatarSvg(profile.avatar, 132);
    if (dom.avatarStageName) dom.avatarStageName.textContent = profile.nickname;
    if (dom.avatarStageRank) dom.avatarStageRank.textContent = info.current.name + ' · ' + profile.xp + ' XP';
    if (!dom.avatarControls) return;

    const P = DATA.AVATAR_PARTS;
    dom.avatarControls.innerHTML =
      '<div class="avatar-group"><h3>头部肤色</h3><div class="swatch-row">' +
        P.skins.map(s => '<button type="button" class="swatch-btn' + (profile.avatar.skin === s.color ? ' active' : '') + '" data-av-part="skin" data-av-val="' + s.color + '"><span class="swatch-dot" style="background:' + s.color + '"></span>' + s.name + '</button>').join('') +
      '</div></div>' +
      '<div class="avatar-group"><h3>上衣款式</h3><div class="swatch-row">' +
        P.shirts.map(s => '<button type="button" class="swatch-btn' + (profile.avatar.shirt === s.color ? ' active' : '') + '" data-av-part="shirt" data-av-val="' + s.color + '"><span class="swatch-dot" style="background:' + s.color + '"></span>' + s.name + '</button>').join('') +
      '</div></div>' +
      '<div class="avatar-group"><h3>下装裤子</h3><div class="swatch-row">' +
        P.pants.map(s => '<button type="button" class="swatch-btn' + (profile.avatar.pants === s.color ? ' active' : '') + '" data-av-part="pants" data-av-val="' + s.color + '"><span class="swatch-dot" style="background:' + s.color + '"></span>' + s.name + '</button>').join('') +
      '</div></div>' +
      '<div class="avatar-group"><h3>段位解锁头饰</h3><div class="swatch-row">' +
        P.hats.map(h => {
          const locked = profile.xp < h.minXp;
          const label = locked ? (h.name + ' (' + h.minXp + ' XP)') : h.name;
          return '<button type="button" class="swatch-btn' + (profile.avatar.hat === h.id ? ' active' : '') + '" data-av-part="hat" data-av-val="' + h.id + '"' + (locked ? ' disabled' : '') + '>' + label + '</button>';
        }).join('') +
      '</div></div>';
  }

  function renderRanksAndAchievements() {
    const info = SDK.getRankInfo(profile.xp);
    if (dom.achSummary) dom.achSummary.textContent = '已解锁 ' + profile.unlocked.length + ' / ' + DATA.ACHIEVEMENTS.length;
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
    if (dom.achievementsGrid) {
      dom.achievementsGrid.innerHTML = DATA.ACHIEVEMENTS.map(a => {
        const ok = profile.unlocked.includes(a.id);
        return (
          '<div class="ach-card' + (ok ? ' unlocked' : '') + '">' +
            '<div class="ach-icon">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>' +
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
  }

  function gameTitleById(id) {
    const g = DATA.GAMES.find(item => item.id === id);
    return g ? g.title : id;
  }

  function escapeHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

  async function refreshLeaderboard(gameId) {
    if (dom.leaderboardStatus) dom.leaderboardStatus.textContent = '正在读取排行榜...';
    const res = await SDK.fetchLeaderboard(gameId);
    renderLeaderboardRows(res.entries, res.online);
  }

  function openExperienceModal(gameId) {
    const g = DATA.GAMES.find(item => item.id === gameId);
    if (!g || !dom.expModal) return;
    activeDetailGameId = g.id;

    const liked = profile.likedGames.includes(g.id);
    const faved = profile.favoriteGames.includes(g.id);
    const counts = getRealGameCounts(g.id);

    if (dom.expCover) dom.expCover.innerHTML = buildThumbArtwork(g);
    if (dom.expGenre) dom.expGenre.textContent = g.genre;
    if (dom.expTitle) dom.expTitle.textContent = g.title;
    if (dom.expCreator) dom.expCreator.textContent = '@' + g.creator;
    if (dom.expLikes) dom.expLikes.textContent = String(counts.likes);
    if (dom.expPlays) dom.expPlays.textContent = String(counts.plays);
    if (dom.expBest) dom.expBest.textContent = String(profile.bestScores[g.id] || 0);
    if (dom.expUrlLine) dom.expUrlLine.textContent = (isExternalGame(g) ? '独立站点：' : '独立链接：') + gameRouteText(g);
    if (dom.expPlayLink) dom.expPlayLink.href = gameHref(g);
    if (dom.expDesc) dom.expDesc.textContent = g.desc;
    if (dom.btnLikeGame) dom.btnLikeGame.classList.toggle('active', liked);
    if (dom.btnFavGame) dom.btnFavGame.classList.toggle('active', faved);

    if (dom.expBadgesList) {
      const badges = DATA.ACHIEVEMENTS.filter(a => a.gameId === g.id || a.gameId === 'all').slice(0, 4);
      dom.expBadgesList.innerHTML = badges.map(b => {
        const ok = profile.unlocked.includes(b.id);
        return (
          '<div class="exp-badge-chip' + (ok ? ' unlocked' : '') + '">' +
            '<strong>' + b.title + (ok ? ' (已获得)' : '') + '</strong>' +
            '<span>' + b.desc + '</span>' +
          '</div>'
        );
      }).join('');
    }
    dom.expModal.classList.remove('hidden');
  }

  function renderAll() {
    profile = SDK.loadProfile();
    renderHeader();
    renderHome();
    renderDiscover();
    renderAvatarStudio();
    renderRanksAndAchievements();
  }

  function switchTab(tabId) {
    dom.sideTabs.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabId));
    dom.views.forEach(v => v.classList.toggle('hidden', v.id !== 'view-' + tabId));
    if (tabId === 'leaderboard') refreshLeaderboard(activeLbGame);
  }

  dom.sideTabs.forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  document.addEventListener('click', e => {
    const more = e.target.closest('[data-jump-tab]');
    if (more) {
      switchTab(more.dataset.jumpTab);
      return;
    }
    if (e.target.closest('.tile-quick-play')) return;
    const tile = e.target.closest('[data-open-exp]');
    if (tile) openExperienceModal(tile.dataset.openExp);
  });

  if (dom.searchInput) {
    dom.searchInput.addEventListener('input', () => {
      searchQuery = dom.searchInput.value;
      renderDiscover();
      if (searchQuery.trim()) switchTab('discover');
    });
  }

  if (dom.genreBar) {
    dom.genreBar.addEventListener('click', e => {
      const chip = e.target.closest('[data-genre]');
      if (!chip) return;
      activeGenre = chip.dataset.genre;
      Array.from(dom.genreBar.querySelectorAll('[data-genre]')).forEach(el => el.classList.toggle('active', el.dataset.genre === activeGenre));
      renderDiscover();
    });
  }

  if (dom.avatarControls) {
    dom.avatarControls.addEventListener('click', e => {
      const btn = e.target.closest('[data-av-part]');
      if (!btn || btn.disabled) return;
      profile.avatar[btn.dataset.avPart] = btn.dataset.avVal;
      SDK.saveProfile(profile);
      renderHeader();
      renderHome();
      renderAvatarStudio();
    });
  }

  if (dom.lbFilterBar) {
    dom.lbFilterBar.addEventListener('click', e => {
      const chip = e.target.closest('[data-game]');
      if (!chip) return;
      activeLbGame = chip.dataset.game;
      Array.from(dom.lbFilterBar.querySelectorAll('[data-game]')).forEach(el => el.classList.toggle('active', el.dataset.game === activeLbGame));
      refreshLeaderboard(activeLbGame);
    });
  }

  if (dom.btnRefreshLb) dom.btnRefreshLb.addEventListener('click', () => refreshLeaderboard(activeLbGame));
  if (dom.btnCloseExp && dom.expModal) dom.btnCloseExp.addEventListener('click', () => dom.expModal.classList.add('hidden'));
  if (dom.expModal) {
    dom.expModal.addEventListener('click', e => {
      if (e.target === dom.expModal) dom.expModal.classList.add('hidden');
    });
  }

  if (dom.btnLikeGame) {
    dom.btnLikeGame.addEventListener('click', async () => {
      if (!activeDetailGameId) return;
      const idx = profile.likedGames.indexOf(activeDetailGameId);
      const action = idx >= 0 ? 'unlike' : 'like';
      if (idx >= 0) profile.likedGames.splice(idx, 1);
      else profile.likedGames.push(activeDetailGameId);
      SDK.saveProfile(profile);
      openExperienceModal(activeDetailGameId);
      renderHome();
      renderDiscover();
      const updated = await SDK.sendStatAction(activeDetailGameId, action);
      if (updated) {
        remoteStats = updated;
        if (!dom.expModal.classList.contains('hidden') && activeDetailGameId) {
          openExperienceModal(activeDetailGameId);
        }
        renderHome();
        renderDiscover();
      }
    });
  }

  if (dom.btnFavGame) {
    dom.btnFavGame.addEventListener('click', () => {
      if (!activeDetailGameId) return;
      const idx = profile.favoriteGames.indexOf(activeDetailGameId);
      if (idx >= 0) profile.favoriteGames.splice(idx, 1);
      else profile.favoriteGames.push(activeDetailGameId);
      SDK.saveProfile(profile);
      openExperienceModal(activeDetailGameId);
    });
  }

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
        SDK.saveProfile(profile);
        renderAll();
      }
      dom.nicknameModal.classList.add('hidden');
    });
  }

  async function syncRemoteStats() {
    const res = await SDK.fetchStats();
    if (res && res.stats) {
      remoteStats = res.stats;
      renderHome();
      renderDiscover();
      if (activeDetailGameId && dom.expModal && !dom.expModal.classList.contains('hidden')) {
        openExperienceModal(activeDetailGameId);
      }
    }
  }

  // Runs finished on standalone game origins come back as ?sync=<base64url JSON>.
  function importSyncedResults() {
    let params;
    try { params = new URLSearchParams(window.location.search); } catch (_) { return; }
    const raw = params.get('sync');
    if (!raw) return;
    try {
      const b64 = raw.replace(/-/g, '+').replace(/_/g, '/');
      const entries = JSON.parse(atob(b64 + '==='.slice((b64.length + 3) % 4)));
      SDK.importExternalResults(entries);
    } catch (_) {}
    params.delete('sync');
    const qs = params.toString();
    try {
      history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
    } catch (_) {}
  }

  importSyncedResults();
  window.addEventListener('pageshow', () => { renderAll(); syncRemoteStats(); });
  window.addEventListener('focus', () => { renderAll(); syncRemoteStats(); });
  renderAll();
  syncRemoteStats();
  window.HUB_APP = { switchTab, openExperienceModal, refreshLeaderboard, getProfile: () => profile };
})();
