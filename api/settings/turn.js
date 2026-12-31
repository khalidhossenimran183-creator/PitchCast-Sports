import { encryptSecret, maskTokenId } from '../../lib/crypto.js';
import {
  readJsonBody,
  requestMeteredIceServers,
  requireAuthenticatedOrganizer,
  sendJson,
  validateMeteredInputs,
} from '../../lib/serverAuth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'DELETE') {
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
      sendJson(res, 200, {
        configured: false,
        mode: 'openrelay',
        maskedAppName: null,
        updatedAt: null,
      });
      return;
    }

    sendJson(res, 200, {
      configured: true,
      mode: 'metered',
      maskedAppName: maskTokenId(data.turn_token_id),
      updatedAt: data.updated_at || null,
    });
    return;
  }

  if (req.method === 'DELETE') {
    const { error: deleteError } = await supabase
      .from('organizer_turn_keys')
      .delete()
      .eq('user_id', user.id);

    if (deleteError) {
      sendJson(res, 500, { error: 'Failed to remove custom Metered key.' });
      return;
    }

    sendJson(res, 200, {
      configured: false,
      mode: 'openrelay',
      maskedAppName: null,
    });
    return;
  }

  // POST: Validate optional custom Metered App Name & Secret Key, encrypt, and save for organizer
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid JSON request body.' });
    return;
  }

  const validation = validateMeteredInputs(body?.appName, body?.secretKey);
  if (!validation.ok) {
    sendJson(res, 400, { error: validation.error });
    return;
  }

  try {
    await requestMeteredIceServers({
      appName: validation.appName,
      secretKey: validation.secretKey,
    });
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : 'Metered TURN validation failed.',
    });
    return;
  }

  let encryptedKey;
  try {
    encryptedKey = encryptSecret(validation.secretKey);
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'Encryption configuration error.',
    });
    return;
  }

  const { error: upsertError } = await supabase.from('organizer_turn_keys').upsert(
    {
      user_id: user.id,
      turn_token_id: validation.appName,
      api_token_enc: encryptedKey,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (upsertError) {
    sendJson(res, 500, { error: 'Failed to save encrypted Metered key.' });
    return;
  }

  sendJson(res, 200, {
    configured: true,
    mode: 'metered',
    maskedAppName: maskTokenId(validation.appName),
  });
}
