// Vercel Serverless Function — Real-Time Phone <-> Tablet Cart Pairing Relay
// Enables any phone web app (or pair.html via QR) to sync user profile, dietary restrictions,
// and shopping list live to a waiting SafeCart tablet using a 4-digit pairing code.

const TOPIC_PREFIX = 'safecart-shira-pair-v1-';

function setCorsHeaders(res) {
  // Open CORS so any companion phone web app (GitHub Pages, Lovable, Vercel, localhost) can pair
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
}

function sanitizeCode(raw) {
  const cleaned = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return cleaned.length >= 4 ? cleaned : null;
}

function normalizeList(val) {
  if (Array.isArray(val)) {
    return val.map((s) => String(s || '').trim()).filter(Boolean);
  }
  return String(val || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

module.exports = async function handler(req, res) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // POST /api/pair -> Phone sends profile, restrictions & shopping list for a 4-digit cart code
  if (req.method === 'POST') {
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const code = sanitizeCode(body.code);
      if (!code) {
        return res.status(400).json({ error: 'Missing or invalid 4-digit pairing code.' });
      }

      const payload = {
        code,
        user: String(body.user || body.name || 'משתמש מהטלפון').trim().slice(0, 60),
        restrictions: normalizeList(body.restrictions),
        items: normalizeList(body.items || body.shoppingList),
        cart: body.cart ? String(body.cart).trim().slice(0, 20) : '',
        lane: body.lane ? String(body.lane).trim().slice(0, 30) : '',
        syncedAt: Date.now(),
      };

      const relayUrl = `https://ntfy.sh/${TOPIC_PREFIX}${code}`;
      const pubRes = await fetch(relayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        body: JSON.stringify(payload),
      });

      if (!pubRes.ok) {
        return res.status(502).json({ error: `Relay publish failed (${pubRes.status})` });
      }

      return res.status(200).json({ ok: true, code, syncedAt: payload.syncedAt });
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Failed to publish pairing payload' });
    }
  }

  // GET /api/pair?code=4829 -> Tablet polls for the latest synced payload for its code
  if (req.method === 'GET') {
    const code = sanitizeCode(req.query?.code);
    if (!code) {
      return res.status(200).json({
        ok: true,
        service: 'safecart-pair',
        usage: 'POST { code, user, restrictions, items, cart, lane } or GET ?code=XXXX',
      });
    }

    try {
      const pollUrl = `https://ntfy.sh/${TOPIC_PREFIX}${code}/json?poll=1&since=30m`;
      const pollRes = await fetch(pollUrl);
      if (!pollRes.ok) {
        return res.status(200).json({ ok: true, paired: false });
      }

      const text = await pollRes.text();
      const lines = text
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      let latestPayload = null;
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const evt = JSON.parse(lines[i]);
          if (evt.event === 'message' && evt.message) {
            const parsed = JSON.parse(evt.message);
            if (parsed && parsed.code === code) {
              latestPayload = parsed;
              break;
            }
          }
        } catch (_) {}
      }

      if (!latestPayload) {
        return res.status(200).json({ ok: true, paired: false });
      }

      return res.status(200).json({ ok: true, paired: true, payload: latestPayload });
    } catch (err) {
      return res.status(500).json({ error: err?.message || 'Failed to poll pairing status' });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
