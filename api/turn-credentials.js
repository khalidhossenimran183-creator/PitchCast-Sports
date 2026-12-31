import { decryptSecret } from '../lib/crypto.js';
import {
  DEFAULT_TURN_TTL_SECONDS,
  OPEN_RELAY_ICE_SERVERS,
  requestMeteredIceServers,
  requireAuthenticatedOrganizer,
  sendJson,
} from '../lib/serverAuth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  // Always check authenticated session when an Authorization header is sent so
  // custom encrypted Metered keys stay strictly scoped to the signed-in organizer.
  const hasAuthHeader = Boolean(req.headers?.authorization || req.headers?.Authorization);

  if (hasAuthHeader) {
    const auth = await requireAuthenticatedOrganizer(req, res);
    if (!auth) return;
    const { user, supabase } = auth;

    const { data, error } = await supabase
      .from('organizer_turn_keys')
      .select('turn_token_id, api_token_enc')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!error && data?.turn_token_id && data?.api_token_enc) {
      try {
        const secretKey = decryptSecret(data.api_token_enc);
        const iceServers = await requestMeteredIceServers({
          appName: data.turn_token_id,
          secretKey,
        });
        sendJson(res, 200, {
          iceServers,
          source: 'metered',
          ttl: DEFAULT_TURN_TTL_SECONDS,
        });
        return;
      } catch {
        // Fall through cleanly to free Open Relay so broadcasts never stay stuck
      }
    }
  }

  // Default: return Metered's free Open Relay Project ICE servers directly (no API key required)
  sendJson(res, 200, {
    iceServers: OPEN_RELAY_ICE_SERVERS,
    source: 'openrelay',
    ttl: DEFAULT_TURN_TTL_SECONDS,
  });
}
