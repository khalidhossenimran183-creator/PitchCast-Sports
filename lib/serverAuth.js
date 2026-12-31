import { createClient } from '@supabase/supabase-js';

export const DEFAULT_TURN_TTL_SECONDS = 14400; // 4 hours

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
 * Strict validation for Cloudflare Realtime TURN Token ID & API Token.
 */
export function validateTurnInputs(turnTokenIdRaw, apiTokenRaw) {
  const turnTokenId = typeof turnTokenIdRaw === 'string' ? turnTokenIdRaw.trim() : '';
  const apiToken = typeof apiTokenRaw === 'string' ? apiTokenRaw.trim() : '';

  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(turnTokenId)) {
    return { ok: false, error: 'Invalid TURN Token ID format.' };
  }
  if (apiToken.length < 16 || apiToken.length > 512) {
    return { ok: false, error: 'Invalid Cloudflare API Token length.' };
  }
  return { ok: true, turnTokenId, apiToken };
}

/**
 * Requests short-lived ICE servers from Cloudflare Realtime TURN API.
 * Host is strictly hardcoded to rtc.live.cloudflare.com over HTTPS.
 */
export async function requestCloudflareIceServers({
  turnTokenId,
  apiToken,
  ttl = DEFAULT_TURN_TTL_SECONDS,
}) {
  const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(
    turnTokenId
  )}/credentials/generate-ice-servers`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ttl }),
  });

  if (!response.ok) {
    const status = response.status;
    if (status === 401 || status === 403 || status === 404) {
      throw new Error('Cloudflare rejected the TURN Token ID or API Token. Check your credentials.');
    }
    throw new Error(`Cloudflare TURN endpoint returned HTTP ${status}.`);
  }

  const payload = await response.json();
  const iceServers = Array.isArray(payload?.iceServers)
    ? payload.iceServers
    : payload?.iceServers
    ? [payload.iceServers]
    : [];

  if (iceServers.length === 0) {
    throw new Error('Cloudflare did not return any ICE servers.');
  }

  return iceServers;
}
