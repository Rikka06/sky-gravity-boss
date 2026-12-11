const ALLOWED_GAMES = new Set([
  'all',
  'sky-gravity-boss',
  'obby-tower',
  'neon-dodge',
  'parry-rush',
  'granny-escape'
]);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS
    }
  });
}

function sanitizeEntries(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item.nickname === 'string' && typeof item.gameId === 'string' && Number.isFinite(Number(item.score)))
    .map((item) => ({
      nickname: item.nickname.trim().slice(0, 20),
      gameId: item.gameId,
      score: Math.max(0, Math.round(Number(item.score))),
      rank: typeof item.rank === 'string' ? item.rank.slice(0, 20) : '青铜新星',
      updatedAt: Number(item.updatedAt) || Date.now()
    }));
}

function upsertBest(entries, incoming, limit = 50) {
  const map = new Map();
  for (const e of entries) {
    const key = `${e.nickname.toLowerCase()}::${e.gameId}`;
    const prev = map.get(key);
    if (!prev || e.score > prev.score) map.set(key, e);
  }
  const incKey = `${incoming.nickname.toLowerCase()}::${incoming.gameId}`;
  const prevInc = map.get(incKey);
  if (!prevInc || incoming.score >= prevInc.score) {
    map.set(incKey, {
      ...incoming,
      score: prevInc ? Math.max(prevInc.score, incoming.score) : incoming.score
    });
  }
  return Array.from(map.values())
    .sort((a, b) => (b.score - a.score) || (a.updatedAt - b.updatedAt))
    .slice(0, limit);
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const kv = env && env.HUB_KV;
  if (!kv) {
    return jsonResponse({ ok: false, error: 'KV_NOT_BOUND', entries: [] }, 200);
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const gameId = ALLOWED_GAMES.has(url.searchParams.get('gameId'))
      ? url.searchParams.get('gameId')
      : 'all';
    try {
      const stored = await kv.get(`lb:${gameId}`, 'json');
      const entries = sanitizeEntries(stored)
        .sort((a, b) => (b.score - a.score) || (a.updatedAt - b.updatedAt))
        .slice(0, 30);
      return jsonResponse({ ok: true, gameId, entries });
    } catch (_) {
      return jsonResponse({ ok: false, error: 'KV_READ_FAILED', entries: [] }, 200);
    }
  }

  if (request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'INVALID_JSON' }, 400);
    }

    const nickname = typeof body.nickname === 'string' ? body.nickname.trim().slice(0, 20) : '';
    const gameId = typeof body.gameId === 'string' ? body.gameId.trim() : '';
    const scoreNum = Number(body.score);
    const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 20) : '青铜新星';

    if (!nickname || !ALLOWED_GAMES.has(gameId) || gameId === 'all' || !Number.isFinite(scoreNum) || scoreNum < 0) {
      return jsonResponse({ ok: false, error: 'INVALID_PAYLOAD' }, 400);
    }

    const entry = {
      nickname,
      gameId,
      score: Math.round(scoreNum),
      rank,
      updatedAt: Date.now()
    };

    try {
      const [gameRaw, allRaw] = await Promise.all([
        kv.get(`lb:${gameId}`, 'json'),
        kv.get('lb:all', 'json')
      ]);

      const nextGame = upsertBest(sanitizeEntries(gameRaw), entry, 50);
      const nextAll = upsertBest(sanitizeEntries(allRaw), entry, 50);

      await Promise.all([
        kv.put(`lb:${gameId}`, JSON.stringify(nextGame)),
        kv.put('lb:all', JSON.stringify(nextAll))
      ]);

      return jsonResponse({ ok: true, gameId, entries: nextGame.slice(0, 30) });
    } catch (_) {
      return jsonResponse({ ok: false, error: 'KV_WRITE_FAILED', entries: [] }, 200);
    }
  }

  return jsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);
}
