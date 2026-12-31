import { encryptSecret, maskTokenId } from '../../lib/crypto.js';
import {
  DEFAULT_TURN_TTL_SECONDS,
  readJsonBody,
  requestCloudflareIceServers,
  requireAuthenticatedOrganizer,
  sendJson,
  validateTurnInputs,
} from '../../lib/serverAuth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const auth = await requireAuthenticatedOrganizer(req, res);
  if (!auth) return;
  const { user, supabase } = auth;

  if (req.method === 'GET') {
    const { data, error } = await supabase
      .from('organizer_turn_keys')
      .select('turn_token_id, updated_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      sendJson(res, 500, { error: 'Failed to load TURN configuration status.' });
      return;
    }

    if (!data) {
      sendJson(res, 200, { configured: false, maskedTokenId: null, updatedAt: null });
      return;
    }

    sendJson(res, 200, {
      configured: true,
      maskedTokenId: maskTokenId(data.turn_token_id),
      updatedAt: data.updated_at || null,
    });
    return;
  }

  // POST: Validate against Cloudflare, encrypt apiToken, upsert for authenticated organizer
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const validation = validateTurnInputs(body?.turnTokenId, body?.apiToken);
  if (!validation.ok) {
    sendJson(res, 400, { error: validation.error });
    return;
  }

  try {
    await requestCloudflareIceServers({
      turnTokenId: validation.turnTokenId,
      apiToken: validation.apiToken,
      ttl: DEFAULT_TURN_TTL_SECONDS,
    });
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Cloudflare TURN validation failed.',
    });
    return;
  }

  let encryptedToken;
  try {
    encryptedToken = encryptSecret(validation.apiToken);
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Encryption configuration error.',
    });
    return;
  }

  const { error: upsertError } = await supabase.from('organizer_turn_keys').upsert(
    {
      user_id: user.id,
      turn_token_id: validation.turnTokenId,
      api_token_enc: encryptedToken,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (upsertError) {
    sendJson(res, 500, { error: 'Failed to save encrypted TURN configuration.' });
    return;
  }

  sendJson(res, 200, {
    configured: true,
    maskedTokenId: maskTokenId(validation.turnTokenId),
  });
}
