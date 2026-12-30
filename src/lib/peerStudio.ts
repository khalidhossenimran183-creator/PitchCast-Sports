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

export function getPeerOptions(
  customHost?: string,
  customPort?: number,
  turn?: TurnServerConfig
): PeerOptions {
  const trimmedHost = (customHost || '').trim();
  const iceServers: RTCIceServer[] = trimmedHost
    ? []
    : [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
      ];

  if (!trimmedHost && turn && turn.url.trim()) {
    const entry: RTCIceServer = { urls: turn.url.trim() };
    if (turn.username.trim()) entry.username = turn.username.trim();
    if (turn.credential.trim()) entry.credential = turn.credential.trim();
    iceServers.push(entry);
  }

  const base: PeerOptions = {
    debug: 1,
    config: {
      iceServers,
    },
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

export const SYNC_CHANNEL_NAME = 'pitchcast_studio_sync_v1';
