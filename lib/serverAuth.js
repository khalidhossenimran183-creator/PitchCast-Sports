import { createClient } from '@supabase/supabase-js';

export const DEFAULT_TURN_TTL_SECONDS = 14400; // 4 hours

/**
 * Free Metered Open Relay Project STUN/TURN servers (no API key required).
 */
export const OPEN_RELAY_ICE_SERVERS = [
  { urls: 'stun:stun.relay.metered.ca:80' },
  {
    urls: 'turn:global.relay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:global.relay.metered.ca:80?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:global.relay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turns:global.relay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

/**
 * Sets strict non-caching headers on all secret/credential endpoints.
 * @param {import('http').ServerResponse & { setHeader: Function }} res
 */
export function setNoStoreHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

/**
 * Sends a JSON response compatible with both Vercel Node runtime and Express.
 */
export function sendJson(res, statusCode, body) {
  setNoStoreHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/**
 * Reads JSON body safely for Vercel Node functions and Express (with or without express.json()).
 */
export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 16 * 1024) {
      throw new Error('Request payload too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

/**
 * Creates a server-only Supabase admin client using SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
export function getSupabaseAdmin() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error(
      'Server Supabase configuration missing. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Verifies the Bearer JWT from the Authorization header against Supabase Auth.
 * Returns { user, supabase } on success, or sends 401/500 and returns null.
 */
export async function requireAuthenticatedOrganizer(req, res) {
  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = match ? match[1].trim() : '';

  if (!accessToken) {
    sendJson(res, 401, { error: 'Organizer login required.' });
    return null;
  }

  let supabase;
  try {
    supabase = getSupabaseAdmin();
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Server auth misconfigured.',
    });
    return null;
  }

  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data?.user?.id) {
    sendJson(res, 401, { error: 'Invalid or expired session. Please sign in again.' });
    return null;
  }

  return { user: data.user, supabase };
}

/**
 * Strict validation for optional custom Metered App Name & Secret Key.
 * Accepts either "myapp" or "myapp.metered.live" and normalizes to the subdomain only.
 */
export function validateMeteredInputs(appNameRaw, secretKeyRaw) {
  const rawApp = typeof appNameRaw === 'string' ? appNameRaw.trim().toLowerCase() : '';
  const cleanedApp = rawApp
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\.metered\.live$/, '');
  const secretKey = typeof secretKeyRaw === 'string' ? secretKeyRaw.trim() : '';

  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(cleanedApp)) {
    return {
      ok: false,
      error: 'Enter your Metered app name (letters, numbers, hyphens — e.g. my-pitchcast).',
    };
  }
  if (secretKey.length < 16 || secretKey.length > 512) {
    return { ok: false, error: 'Invalid Metered Secret Key length.' };
  }
  return { ok: true, appName: cleanedApp, secretKey };
}

/**
 * Fetches ICE servers from an organizer's dedicated Metered TURN app.
 * Host suffix is strictly hardcoded to .metered.live over HTTPS.
 */
export async function requestMeteredIceServers({ appName, secretKey }) {
  if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(appName)) {
    throw new Error('Invalid Metered app name.');
  }
  const url = `https://${appName}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(
    secretKey
  )}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    const status = response.status;
    if (status === 401 || status === 403 || status === 404) {
      throw new Error('Metered rejected the App Name or Secret Key. Check your credentials.');
    }
    throw new Error(`Metered TURN endpoint returned HTTP ${status}.`);
  }

  const payload = await response.json();
  const iceServers = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.iceServers)
    ? payload.iceServers
    : [];

  if (iceServers.length === 0) {
    throw new Error('Metered did not return any ICE servers.');
  }

  return iceServers;
}
