// Shared Groq chat proxy used by api/chat.js (Vercel) and server.js (Express).
//
// The proxy validates and bounds the request before forwarding it, keeps the
// API key server-side, and never echoes upstream error bodies back to the
// browser. Both deployment targets share this single implementation.

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'qwen/qwen3.8-27b';

const ALLOWED_MODELS = new Set([
  DEFAULT_MODEL,
  'qwen/qwen3-32b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'llama-3.3-70b-versatile',
]);

const ALLOWED_ROLES = new Set(['system', 'user', 'assistant']);
const MAX_MESSAGES = 20;
const MAX_CONTENT_CHARS = 8000;
const MAX_TOKENS = 1024;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;

const rateBuckets = new Map();

const clientIp = (req) => {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
};

const withinRateLimit = (ip) => {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.start > RATE_WINDOW_MS) {
    rateBuckets.set(ip, { start: now, count: 1 });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= RATE_MAX_REQUESTS;
};

const parseBody = (body) => {
  if (typeof body === 'string') {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  return body;
};

const validatePayload = (body) => {
  if (!body || typeof body !== 'object') return { error: 'invalid_body' };

  const { messages } = body;
  if (!Array.isArray(messages) || messages.length === 0) {
    return { error: 'messages_required' };
  }
  if (messages.length > MAX_MESSAGES) return { error: 'too_many_messages' };

  const normalized = [];
  for (const message of messages) {
    if (!message || typeof message !== 'object') return { error: 'invalid_message' };
    const { role, content } = message;
    if (!ALLOWED_ROLES.has(role)) return { error: 'invalid_role' };
    if (typeof content !== 'string' || content.length === 0) return { error: 'invalid_content' };
    if (content.length > MAX_CONTENT_CHARS) return { error: 'content_too_long' };
    normalized.push({ role, content });
  }

  const model = typeof body.model === 'string' && body.model.length > 0 ? body.model : DEFAULT_MODEL;
  if (!ALLOWED_MODELS.has(model)) return { error: 'model_not_allowed' };

  const payload = { model, messages: normalized, max_tokens: MAX_TOKENS };
  if (typeof body.temperature === 'number') {
    payload.temperature = Math.max(0, Math.min(2, body.temperature));
  }
  if (typeof body.max_tokens === 'number') {
    payload.max_tokens = Math.max(1, Math.min(MAX_TOKENS, Math.floor(body.max_tokens)));
  }

  return { payload };
};

export default async function chatHandler(req, res) {
  if (req.method && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!withinRateLimit(clientIp(req))) {
    return res.status(429).json({ error: 'Too many requests. Please slow down.' });
  }

  const apiKey = process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY;
  if (!apiKey) {
    console.error('Groq proxy: GROQ_API_KEY is not configured');
    return res.status(500).json({ error: 'AI service is not configured.' });
  }

  const { payload, error } = validatePayload(parseBody(req.body));
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const response = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error(`Groq upstream error (${response.status}):`, detail);
      return res.status(502).json({ error: 'AI service unavailable.' });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (e) {
    console.error('Groq proxy error:', e);
    return res.status(502).json({ error: 'AI service unavailable.' });
  }
}
