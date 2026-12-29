// Vercel Serverless Function — Real-Time Camera Product Recognition via Gemini Vision
// Identifies physical supermarket products from live tablet/phone camera frames against the app's product database.

const ALLOWED_ORIGINS = [
  'https://shiraebbin.github.io',
  'http://localhost:8765',
  'http://127.0.0.1:8765',
  'http://localhost:3000',
];

function setCorsHeaders(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.includes(origin) || origin.endsWith('.vercel.app')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', 'https://shiraebbin.github.io');
  }
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function buildVisionPrompt(knownProducts = []) {
  const catalogLines = knownProducts
    .map(
      (p) =>
        `- ID: "${p.id}" | Category: "${p.category || 'general'}" | Name: ${p.name} (${p.hebrewName}) | Visual cues: ${p.visualCues}`
    )
    .join('\n');

  return `You are a real-time supermarket AR camera product recognizer for SafeCart AI (סל-בטוח).
Inspect the camera image carefully and detect grocery/food products visible (whether showing the front of the package, back nutrition/ingredients label, or side of the box/bag/jar).

Priority Known Product Database (match exact ID whenever you recognize one of these products, front OR back!):
${catalogLines}

Instructions:
1. Check if ANY product in the image matches one of the Priority Known Product Database IDs above (even partially visible, tilted, or showing the back label!).
2. INDIVIDUAL DETECTION RULE (IMPORTANT): Return a SEPARATE entry with its own tight normalized bounding box [ymin, xmin, ymax, xmax] (integers 0..1000) for EACH distinct product visible (for example, if both "rami_levy_penne" AND "rami_levy_lasagna" are next to each other, return BOTH entries with their own individual boxes and both with "category": "pasta"). The client app will automatically draw ONE merged visual frame per category while keeping each individual product separately clickable!
3. Always include a consistent "category" string for every detection (e.g., "pasta", "soup", "croutons", "cereal", "sauce", "snacks", "dairy", "drinks").
4. UNKNOWN / NON-DATABASE PRODUCTS (IMPORTANT): If you see ANY packaged food, drink, or grocery product that is NOT in the Priority Known Product Database above, you MUST still detect it with its exact bounding box, set "productId": "custom_live", set "category" to its food category (e.g., "snacks", "drinks", "cereal", "pasta", "sauce", "dairy", "other"), and include "customProduct" with Hebrew fields read from the package so the app outlines it in YELLOW as uncertain.
5. If no grocery/food product is clearly visible (e.g., empty table, ceiling, wall, person's face only), return {"detections": []}.

Return ONLY valid JSON matching this exact schema (no markdown fences):
{
  "detections": [
    {
      "productId": "<exact ID from list above OR custom_live>",
      "category": "<category string>",
      "confidence": 0.95,
      "box": [120, 200, 880, 780],
      "customProduct": null
    }
  ]
}

When productId is "custom_live", set customProduct to:
{
  "name": "Product Brand & Name",
  "hebrewName": "שם המוצר בעברית",
  "subtitle": "תיאור קצר בעברית",
  "ingredientsSummary": "רכיבים שנצפו או משוערים בעברית",
  "allergenDetails": "אלרגנים מזוהים בעברית אם יש",
  "allergens": { "gluten": false, "nuts": false, "lactose": false, "honey": false, "animal": false },
  "uncertain": true,
  "price": 12.90,
  "nutritionLine": "ערכים משוערים או נצפים מהתווית"
}`;
}

module.exports = async function handler(req, res) {
  setCorsHeaders(req, res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      vision: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const imageBase64 = String(body.imageBase64 || '').replace(/^data:image\/\w+;base64,/, '');
    const mimeType = body.mimeType || 'image/jpeg';
    const knownProducts = Array.isArray(body.knownProducts) ? body.knownProducts : [];

    if (!imageBase64 || imageBase64.length < 100) {
      return res.status(400).json({ error: 'Missing or empty camera image.' });
    }

    const candidateModels = process.env.GEMINI_VISION_MODEL
      ? [process.env.GEMINI_VISION_MODEL]
      : [
          'gemini-3.5-flash-lite',
          'gemini-2.5-flash-lite',
          'gemini-3-flash',
          'gemini-2.0-flash',
        ];

    const promptText = buildVisionPrompt(knownProducts);
    let lastStatus = 502;
    let lastError = 'No Gemini vision model responded.';

    for (const model of candidateModels) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const geminiRes = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                { text: promptText },
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 700,
            responseMimeType: 'application/json',
          },
        }),
      });

      const data = await geminiRes.json().catch(() => ({}));

      if (geminiRes.ok) {
        const rawText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('')
            .trim() || '';

        if (rawText) {
          try {
            const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
            const parsed = JSON.parse(cleaned);
            const detections = Array.isArray(parsed.detections) ? parsed.detections : [];
            return res.status(200).json({ detections, model });
          } catch (_) {
            // Fallback empty parse if malformed JSON
            return res.status(200).json({ detections: [], model });
          }
        }
      }

      lastStatus = geminiRes.status;
      lastError = data?.error?.message || `Gemini Vision error (${geminiRes.status})`;
      if (![404, 429, 500, 503].includes(geminiRes.status)) {
        break;
      }
    }

    return res.status(lastStatus).json({ error: lastError });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal vision server error' });
  }
};
