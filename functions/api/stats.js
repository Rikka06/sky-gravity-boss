const VALID_GAMES = ['sky-gravity-boss', 'obby-tower', 'neon-dodge', 'parry-rush', 'granny-escape'];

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

function normalizeStats(raw) {
  const out = {};
  for (const id of VALID_GAMES) {
    const item = raw && raw[id] && typeof raw[id] === 'object' ? raw[id] : {};
    out[id] = {
      plays: Math.max(0, Math.round(Number(item.plays) || 0)),
      likes: Math.max(0, Math.round(Number(item.likes) || 0))
    };
  }
  return out;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const kv = env && env.HUB_KV;
  if (!kv) {
    return jsonResponse({ ok: false, error: 'KV_NOT_BOUND', stats: normalizeStats(null) }, 200);
  }

  if (request.method === 'GET') {
    try {
      const raw = await kv.get('hub:stats', 'json');
      return jsonResponse({ ok: true, stats: normalizeStats(raw) });
    } catch (_) {
      return jsonResponse({ ok: false, error: 'KV_READ_FAILED', stats: normalizeStats(null) }, 200);
    }
  }

  if (request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch (_) {
      return jsonResponse({ ok: false, error: 'INVALID_JSON' }, 400);
    }

    const gameId = typeof body.gameId === 'string' ? body.gameId.trim() : '';
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (!VALID_GAMES.includes(gameId) || !['play', 'like', 'unlike'].includes(action)) {
      return jsonResponse({ ok: false, error: 'INVALID_PAYLOAD' }, 400);
    }

    try {
      const raw = await kv.get('hub:stats', 'json');
      const stats = normalizeStats(raw);
      if (action === 'play') stats[gameId].plays += 1;
      else if (action === 'like') stats[gameId].likes += 1;
      else if (action === 'unlike') stats[gameId].likes = Math.max(0, stats[gameId].likes - 1);

      await kv.put('hub:stats', JSON.stringify(stats));
      return jsonResponse({ ok: true, stats });
    } catch (_) {
      return jsonResponse({ ok: false, error: 'KV_WRITE_FAILED', stats: normalizeStats(null) }, 200);
    }
  }

  return jsonResponse({ ok: false, error: 'METHOD_NOT_ALLOWED' }, 405);
}
