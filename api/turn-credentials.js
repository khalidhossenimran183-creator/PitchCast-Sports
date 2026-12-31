import { decryptSecret } from '../lib/crypto.js';
import {
  DEFAULT_TURN_TTL_SECONDS,
  requestCloudflareIceServers,
  requireAuthenticatedOrganizer,
  sendJson,
} from '../lib/serverAuth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const auth = await requireAuthenticatedOrganizer(req, res);
  if (!auth) return;
  const { user, supabase } = auth;

  const { data, error } = await supabase
    .from('organizer_turn_keys')
    .select('turn_token_id, api_token_enc')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    sendJson(res, 500, { error: 'Failed to retrieve organizer TURN configuration.' });
    return;
  }

  if (!data?.turn_token_id || !data?.api_token_enc) {
    sendJson(res, 404, {
      error: 'No Cloudflare TURN key configured yet. Save one in TURN Settings first.',
    });
    return;
  }

  let apiToken;
  try {
    apiToken = decryptSecret(data.api_token_enc);
  } catch {
    sendJson(res, 500, {
      error: 'Unable to decrypt saved TURN token. Verify BYOK_SECRET_KEY matches.',
    });
    return;
  }

  try {
    const iceServers = await requestCloudflareIceServers({
      turnTokenId: data.turn_token_id,
      apiToken,
      ttl: DEFAULT_TURN_TTL_SECONDS,
    });
    sendJson(res, 200, {
      iceServers,
      ttl: DEFAULT_TURN_TTL_SECONDS,
    });
  } catch (err) {
    sendJson(res, 502, {
      error: err instanceof Error ? err.message : 'Failed to generate TURN ICE servers.',
    });
  }
}
