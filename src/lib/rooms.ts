import {
  generateScorerToken,
  generateStudioId,
  getOrCreateScorerToken,
  getOrCreateStudioPeerId,
} from './peerStudio';

export interface MatchRoomMeta {
  id: string;
  name: string;
  peerId: string;
  scorerToken: string;
  pin?: string;
  createdAt: number;
}

const ROOMS_LIST_KEY = 'pitchcast_rooms_v1';
const LEGACY_STATE_KEY = 'pitchcast_studio_state_v1';

export function getRoomStorageKey(roomId: string): string {
  return `pitchcast_studio_state_room_${roomId}`;
}

function generateRoomId(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `rm-${suffix}`;
}

export function sanitizeRoomId(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (cleaned.length < 2 || cleaned.length > 40) return null;
  return cleaned;
}

export function loadRooms(): MatchRoomMeta[] {
  try {
    const raw = localStorage.getItem(ROOMS_LIST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(
          (r): r is MatchRoomMeta =>
            Boolean(r) &&
            typeof r.id === 'string' &&
            typeof r.name === 'string' &&
            typeof r.peerId === 'string' &&
            typeof r.scorerToken === 'string'
        );
        if (valid.length > 0) return valid;
      }
    }
  } catch {
    // ignore storage errors
  }

  // First-time migration: preserve existing single-room ID, scorer token, and saved match state
  const defaultRoom: MatchRoomMeta = {
    id: 'main',
    name: 'Match 1 (Main)',
    peerId: getOrCreateStudioPeerId(),
    scorerToken: getOrCreateScorerToken(),
    createdAt: Date.now(),
  };

  try {
    const legacyState = localStorage.getItem(LEGACY_STATE_KEY);
    const roomKey = getRoomStorageKey(defaultRoom.id);
    if (legacyState && !localStorage.getItem(roomKey)) {
      localStorage.setItem(roomKey, legacyState);
    }
  } catch {
    // ignore quota errors
  }

  saveRooms([defaultRoom]);
  return [defaultRoom];
}

export function saveRooms(rooms: MatchRoomMeta[]): void {
  try {
    localStorage.setItem(ROOMS_LIST_KEY, JSON.stringify(rooms));
  } catch {
    // ignore storage errors
  }
}

export function getActiveRoomIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return sanitizeRoomId(params.get('room'));
}

export function resolveActiveRoom(): { rooms: MatchRoomMeta[]; activeRoom: MatchRoomMeta } {
  const rooms = loadRooms();
  const urlRoomId = getActiveRoomIdFromUrl();

  if (urlRoomId) {
    const found = rooms.find((r) => r.id === urlRoomId);
    if (found) {
      return { rooms, activeRoom: found };
    }
    // User opened a fresh ?room=... URL on this device: create an isolated room slot for it
    const fresh: MatchRoomMeta = {
      id: urlRoomId,
      name: `Match (${urlRoomId.replace(/^rm-/, '').toUpperCase()})`,
      peerId: generateStudioId(),
      scorerToken: generateScorerToken(),
      createdAt: Date.now(),
    };
    const updated = [...rooms, fresh];
    saveRooms(updated);
    return { rooms: updated, activeRoom: fresh };
  }

  return { rooms, activeRoom: rooms[0] };
}

export function createRoom(name: string): { rooms: MatchRoomMeta[]; room: MatchRoomMeta } {
  const rooms = loadRooms();
  const trimmed = name.trim() || `Match ${rooms.length + 1}`;
  let id = generateRoomId();
  while (rooms.some((r) => r.id === id)) {
    id = generateRoomId();
  }
  const room: MatchRoomMeta = {
    id,
    name: trimmed.slice(0, 32),
    peerId: generateStudioId(),
    scorerToken: generateScorerToken(),
    createdAt: Date.now(),
  };
  const updated = [...rooms, room];
  saveRooms(updated);
  return { rooms: updated, room };
}

export function updateRoomMeta(
  roomId: string,
  patch: Partial<Pick<MatchRoomMeta, 'name' | 'peerId' | 'scorerToken' | 'pin'>>
): MatchRoomMeta[] {
  const rooms = loadRooms();
  const updated = rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r));
  saveRooms(updated);
  return updated;
}

export function deleteRoom(roomId: string): MatchRoomMeta[] {
  const rooms = loadRooms();
  if (rooms.length <= 1) return rooms;
  const updated = rooms.filter((r) => r.id !== roomId);
  saveRooms(updated);
  try {
    localStorage.removeItem(getRoomStorageKey(roomId));
  } catch {
    // ignore
  }
  return updated;
}

export function buildRoomShareUrl(roomId: string): string {
  if (typeof window === 'undefined') return `/?room=${encodeURIComponent(roomId)}`;
  const url = new URL(window.location.href);
  url.pathname = '/';
  url.search = `?room=${encodeURIComponent(roomId)}`;
  url.hash = '';
  return url.toString();
}
