import type { PeerOptions } from 'peerjs';
import type { CameraQuality, TurnServerConfig } from '../types/broadcast';

const STUDIO_ID_KEY = 'pitchcast_studio_peer_id_v1';

export interface QualityPreset {
  label: string;
  width: number;
  height: number;
  maxBitrateBps: number;
}

export const CAMERA_QUALITY_PRESETS: Record<CameraQuality, QualityPreset> = {
  '360p': { label: '360p · Ultra Saver (~0.4 Mbps)', width: 640, height: 360, maxBitrateBps: 400_000 },
  '480p': { label: '480p · Low Data (~0.8 Mbps)', width: 854, height: 480, maxBitrateBps: 800_000 },
  '720p': { label: '720p · Balanced (~1.8 Mbps)', width: 1280, height: 720, maxBitrateBps: 1_800_000 },
  '1080p': { label: '1080p · Full HD (~3.2 Mbps)', width: 1920, height: 1080, maxBitrateBps: 3_200_000 },
};

export function readTurnFromSearch(params: URLSearchParams): TurnServerConfig | undefined {
  const url = (params.get('turnUrl') || '').trim();
  if (!url) return undefined;
  return {
    url,
    username: (params.get('turnUser') || '').trim(),
    credential: (params.get('turnPass') || '').trim(),
  };
}

export function buildTurnQuery(turn?: TurnServerConfig): string {
  if (!turn || !turn.url.trim()) return '';
  const qp = new URLSearchParams();
  qp.set('turnUrl', turn.url.trim());
  if (turn.username.trim()) qp.set('turnUser', turn.username.trim());
  if (turn.credential.trim()) qp.set('turnPass', turn.credential.trim());
  return `&${qp.toString()}`;
}

/**
 * Free Metered Open Relay Project STUN/TURN servers (no API key required).
 */
export const OPEN_RELAY_ICE_SERVERS: RTCIceServer[] = [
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

export function getPeerOptions(
  customHost?: string,
  customPort?: number,
  turn?: TurnServerConfig,
  overrideIceServers?: RTCIceServer[]
): PeerOptions {
  const trimmedHost = (customHost || '').trim();
  const hasOverride = Boolean(overrideIceServers && overrideIceServers.length > 0);
  const hasCustomTurn = Boolean(turn && turn.url.trim());

  let iceServers: RTCIceServer[] = [];

  if (!trimmedHost) {
    if (hasOverride && overrideIceServers) {
      iceServers = [...overrideIceServers];
    } else if (hasCustomTurn && turn) {
      const entry: RTCIceServer = { urls: turn.url.trim() };
      if (turn.username.trim()) entry.username = turn.username.trim();
      if (turn.credential.trim()) entry.credential = turn.credential.trim();
      iceServers = [entry, ...OPEN_RELAY_ICE_SERVERS];
    } else {
      iceServers = [...OPEN_RELAY_ICE_SERVERS];
    }
  }

  const config: RTCConfiguration = {
    iceServers,
    iceCandidatePoolSize: trimmedHost ? 0 : 4,
  };

  const base: PeerOptions = {
    debug: 1,
    config,
  };
  if (trimmedHost) {
    base.host = trimmedHost;
    base.port = customPort || 9000;
    base.path = '/myapp';
    base.secure = window.location.protocol === 'https:';
  }
  return base;
}

export function generateStudioId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `PCS-${suffix}`;
}

export function getOrCreateStudioPeerId(): string {
  try {
    const saved = localStorage.getItem(STUDIO_ID_KEY);
    if (saved && saved.startsWith('PCS-')) return saved;
  } catch {
    // ignore storage errors
  }
  const fresh = generateStudioId();
  try {
    localStorage.setItem(STUDIO_ID_KEY, fresh);
  } catch {
    // ignore
  }
  return fresh;
}

export function saveStudioPeerId(id: string): void {
  try {
    localStorage.setItem(STUDIO_ID_KEY, id);
  } catch {
    // ignore
  }
}

const SCORER_TOKEN_KEY = 'pitchcast_scorer_token_v1';

export function generateScorerToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tok = '';
  for (let i = 0; i < 6; i++) {
    tok += chars[Math.floor(Math.random() * chars.length)];
  }
  return tok;
}

export function getOrCreateScorerToken(): string {
  try {
    const saved = localStorage.getItem(SCORER_TOKEN_KEY);
    if (saved && saved.length >= 6) return saved;
  } catch {
    // ignore storage errors
  }
  const fresh = generateScorerToken();
  try {
    localStorage.setItem(SCORER_TOKEN_KEY, fresh);
  } catch {
    // ignore
  }
  return fresh;
}

export function saveScorerToken(token: string): void {
  try {
    localStorage.setItem(SCORER_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export const SYNC_CHANNEL_NAME = 'pitchcast_studio_sync_v1';

export function getScopedSyncChannelName(hostId?: string): string {
  const clean = (hostId || '').trim();
  return clean ? `${SYNC_CHANNEL_NAME}_${clean}` : SYNC_CHANNEL_NAME;
}

export interface IceTestResult {
  stunOk: boolean;
  turnOk: boolean;
  candidateCount: number;
  summary: string;
}

export async function testIceConnectivity(
  customHost?: string,
  customPort?: number,
  turn?: TurnServerConfig,
  overrideIceServers?: RTCIceServer[]
): Promise<IceTestResult> {
  if (typeof RTCPeerConnection === 'undefined') {
    return {
      stunOk: false,
      turnOk: false,
      candidateCount: 0,
      summary: 'WebRTC unavailable in this browser',
    };
  }
  const opts = getPeerOptions(customHost, customPort, turn, overrideIceServers);
  const pc = new RTCPeerConnection(opts.config);
  let stunOk = false;
  let turnOk = false;
  let candidateCount = 0;

  try {
    pc.createDataChannel('probe');
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 4500);
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          window.clearTimeout(timer);
          resolve();
          return;
        }
        candidateCount += 1;
        const c = ev.candidate.candidate || '';
        if (c.includes('typ srflx')) stunOk = true;
        if (c.includes('typ relay')) turnOk = true;
        if (stunOk && turnOk) {
          window.clearTimeout(timer);
          resolve();
        }
      };
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => {
          window.clearTimeout(timer);
          resolve();
        });
    });
  } finally {
    try {
      pc.close();
    } catch {
      // ignore
    }
  }

  const summary =
    turnOk && stunOk
      ? 'STUN + TURN Relay Ready (4G/5G & Wi-Fi OK)'
      : turnOk
      ? 'TURN Relay Ready (4G/5G OK)'
      : stunOk
      ? 'STUN OK (Wi-Fi OK, TURN Relay Blocked)'
      : 'No STUN/TURN Response — Check Network';

  return { stunOk, turnOk, candidateCount, summary };
}


