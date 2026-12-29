// Vercel Serverless Function — Secure Gemini 2.5 Flash Proxy for סל-בטוח (SafeCart AI)
// Keeps GEMINI_API_KEY private in Vercel Environment Variables (never exposed to browser or GitHub).

const ALLOWED_ORIGINS = [
  'https://shiraebbin.github.io',
  'http://localhost:8765',
  'http://127.0.0.1:8765',
  'http://localhost:3000',
];

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '';
  if (
    ALLOWED_ORIGINS.includes(origin) ||
    origin.endsWith('.vercel.app')
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://shiraebbin.github.io');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function buildSystemInstruction(context = {}) {
  const profile = context.profile || {};
  const membersText = (profile.members || [])
    .map((m) => `- ${m.name}: ${m.summary}`)
    .join('\n');
  const restrictionsText = [
    ...(profile.restrictionLabels || []),
    ...(profile.customRestrictions || []).map((c) => `ללא ${c}`),
  ].join(', ') || 'ללא מגבלות מוגדרות';

  const shoppingListText = (context.shoppingList || [])
    .map((i) => `${i.checked ? '[נקנה] ' : ''}${i.name}`)
    .join(', ') || 'ריקה';

  const shelfLines = (context.shelfProducts || [])
    .map(
      (p) =>
        `• ${p.name} (${p.hebrewName}) | אזור: ${p.bayLabel} | סטטוס: ${p.statusLabel} (${p.reason}) | מחיר: ₪${p.price} | ערכים: ${p.nutrition} | מיקום: ${p.location}`
    )
    .join('\n');

  return `אתה "עוזר סל-בטוח" — עוזר קניות חכם מבוסס AI המותקן על עגלת סופרמרקט חכמה.

תפקידך:
- לענות בצורה ברורה, חמה, אמינה ותמציתית על **כל שאלה הקשורה לסופרמרקט, למוצרים, לאלרגנים, למגבלות תזונה, לערכים תזונתיים, למתכונים, לתחליפים, לכשרות/טבעונות, לאחסון, או לניווט במעברים**.
- תמיד להתחשב בראש ובראשונה בפרופיל המשתמש הנוכחי ובמגבלות האלרגיה/תזונה שלו!
- אם המוצר מסומן "לא ידוע" (צהוב) או שיש ספק באלרגן מסכן חיים (כמו פיסטוק/אגוזים או צליאק), הזכר בעדינות לוודא על תווית האריזה או להשתמש בסורק הרכיבים בעגלה.
- ענה באותה שפה שבה המשתמש שואל (בעברית טבעית וברורה כברירת מחדל; באנגלית אם שואל באנגלית).
- שמור על תשובות קצרות ונוחות לקריאה תוך כדי קנייה (2–5 משפטים או נקודות קצרות). אפשר להשתמש בהדגשה (**טקסט**) למוצרים וערכים חשובים.
- אם המשתמש שואל שאלה שאינה קשורה כלל לקניות, אוכל או סופרמרקט, הפנה אותו בנימוס חזרה לנושאי קניות ותזונה.

הקשר חי מהעגלה כרגע:
- משתמש פעיל: ${profile.displayName || 'אורח'} (${profile.subtitle || ''})
${membersText ? `בני משפחה:\n${membersText}\n` : ''}- מגבלות פעילות: ${restrictionsText}
- אזור נוכחי מול המצלמה: ${context.currentAisle || 'מעבר 4א · דגנים וגרנולה'}
- רשימת קניות נוכחית: ${shoppingListText}

קטלוג המוצרים החי על המדף הפנורמי (מעבר 4):
${shelfLines}`;
}

module.exports = async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server yet.',
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const context = body.context || {};

    if (rawMessages.length === 0) {
      return res.status(400).json({ error: 'No messages provided.' });
    }

    // Keep last 12 turns for fast, focused multi-turn supermarket chat
    const contents = rawMessages.slice(-12).map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.text || '').slice(0, 1500) }],
    }));

    const candidateModels = process.env.GEMINI_MODEL
      ? [process.env.GEMINI_MODEL]
      : [
          'gemini-3.5-flash-lite',
          'gemini-2.5-flash-lite',
          'gemini-3-flash',
          'gemini-2.0-flash',
        ];

    let lastStatus = 502;
    let lastError = 'No Gemini model responded.';

    for (const model of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const geminiRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: buildSystemInstruction(context) }],
          },
          contents,
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: 800,
          },
        }),
      });

      const data = await geminiRes.json().catch(() => ({}));

      if (geminiRes.ok) {
        const replyText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('')
            .trim() || '';

        if (replyText) {
          return res.status(200).json({ reply: replyText, model });
        }
      }

      lastStatus = geminiRes.status;
      lastError = data?.error?.message || `Gemini API error (${geminiRes.status})`;

      // Retry next fallback model on temporary high demand (503), rate limit (429), or deprecated/unavailable model (404)
      if (![404, 429, 500, 503].includes(geminiRes.status)) {
        break;
      }
    }

    return res.status(lastStatus).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
};
