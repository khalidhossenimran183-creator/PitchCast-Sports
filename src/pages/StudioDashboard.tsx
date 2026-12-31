import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection, MediaConnection } from 'peerjs';
import type { Session } from '@supabase/supabase-js';
import {
  Camera,
  Circle,
  ClipboardList,
  ExternalLink,
  Globe,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Radio,
  Rewind,
  Square,
  SwitchCamera,
  Video,
} from 'lucide-react';
import {
  ActiveBanner,
  BadmintonState,
  BroadcastSettings,
  BroadcastStatePayload,
  CameraControlMessage,
  CameraSlotInfo,
  ControlTab,
  CricketState,
  FootballState,
  Language,
  OverlayMode,
  RemoteAction,
  SportMode,
  TournamentFixture,
} from '../types/broadcast';
import {
  createDefaultCameraSlots,
  INITIAL_BADMINTON,
  INITIAL_CRICKET,
  INITIAL_FIXTURES,
  INITIAL_FOOTBALL,
  INITIAL_SETTINGS,
} from '../lib/defaultState';
import {
  applyBadmintonPoint,
  applyBadmintonUndo,
  applyCricketExtra,
  applyCricketRun,
  applyCricketUndo,
  applyCricketWicket,
  applyFootballCard,
  applyFootballGoal,
  makeBanner,
  setActiveBatterByName,
  startSecondInnings,
  switchOrAddBowler,
} from '../lib/scoreEngine';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  renderBroadcastFrame,
} from '../lib/canvasCompositor';
import { TRANSLATIONS } from '../lib/i18n';
import {
  buildTurnQuery,
  generateScorerToken,
  generateStudioId,
  getPeerOptions,
  getScopedSyncChannelName,
  OPEN_RELAY_ICE_SERVERS,
} from '../lib/peerStudio';
import {
  createRoom,
  deleteRoom,
  getRoomStorageKey,
  MatchRoomMeta,
  resolveActiveRoom,
  updateRoomMeta,
} from '../lib/rooms';
import { MultiViewGrid } from '../components/MultiViewGrid';
import { ScoreboardPanel } from '../components/ScoreboardPanel';
import { GraphicsPanel } from '../components/GraphicsPanel';
import { ReplayAudioPanel } from '../components/ReplayAudioPanel';
import { QrInviteModal } from '../components/QrInviteModal';
import { GoLiveModal, LiveStreamConfig } from '../components/GoLiveModal';
import { RoomSwitcherModal } from '../components/RoomSwitcherModal';
import { TurnSettingsModal } from '../components/TurnSettingsModal';
import { OrganizerLoginScreen } from '../components/OrganizerLoginScreen';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { exportScorecardPng } from '../lib/scorecardExport';
import { BroadcastSfxKind, getSfxStreamTrack, playBroadcastSfx } from '../lib/soundFx';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

function loadPersistedState(storageKey: string) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<{
      language: Language;
      sport: SportMode;
      cricket: CricketState;
      football: FootballState;
      badminton: BadmintonState;
      fixtures: TournamentFixture[];
      settings: BroadcastSettings;
      labels: string[];
    }>;
  } catch {
    return null;
  }
}

export const StudioDashboard: React.FC = () => {
  const initialRoomBundle = useRef(resolveActiveRoom());
  const [rooms, setRooms] = useState<MatchRoomMeta[]>(initialRoomBundle.current.rooms);
  const [activeRoom, setActiveRoom] = useState<MatchRoomMeta>(initialRoomBundle.current.activeRoom);
  const roomStorageKey = getRoomStorageKey(activeRoom.id);
  const persisted = useRef(loadPersistedState(roomStorageKey));

  const [language, setLanguage] = useState<Language>(persisted.current?.language ?? 'en');
  const [sport, setSport] = useState<SportMode>(persisted.current?.sport ?? 'cricket');
  const [controlTab, setControlTab] = useState<ControlTab>('scoreboard');
  const [overlay, setOverlay] = useState<OverlayMode>('none');

  const [cricket, setCricket] = useState<CricketState>(() => ({
    ...INITIAL_CRICKET,
    ...(persisted.current?.cricket ?? {}),
    fallOfWickets: persisted.current?.cricket?.fallOfWickets ?? [],
    partnershipRuns: persisted.current?.cricket?.partnershipRuns ?? 0,
    partnershipBalls: persisted.current?.cricket?.partnershipBalls ?? 0,
  }));
  const [football, setFootball] = useState<FootballState>(
    persisted.current?.football ?? INITIAL_FOOTBALL
  );
  const [badminton, setBadminton] = useState<BadmintonState>(
    persisted.current?.badminton ?? INITIAL_BADMINTON
  );
  const [fixtures, setFixtures] = useState<TournamentFixture[]>(
    persisted.current?.fixtures ?? INITIAL_FIXTURES
  );
  const [settings, setSettings] = useState<BroadcastSettings>(() => {
    const merged: BroadcastSettings = {
      ...INITIAL_SETTINGS,
      ...(persisted.current?.settings ?? {}),
    };
    const validDurations = [5, 10, 15, 20, 30, 60, 120, 300] as const;
    if (!validDurations.includes(merged.replayDurationSec as (typeof validDurations)[number])) {
      merged.replayDurationSec = 30;
    }
    merged.replaySpeed = 1;
    return merged;
  });

  const [slots, setSlots] = useState<CameraSlotInfo[]>(() => {
    const defaults = createDefaultCameraSlots();
    if (persisted.current?.labels && Array.isArray(persisted.current.labels)) {
      return defaults.map((s, idx) => ({
        ...s,
        label: persisted.current!.labels![idx] || s.label,
      }));
    }
    return defaults;
  });
  const [streams, setStreams] = useState<Record<number, MediaStream | null>>({});
  const [activeSlot, setActiveSlot] = useState<number>(1);
  const [banner, setBanner] = useState<ActiveBanner | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modals & clean output view
  const [qrModal, setQrModal] = useState<'camera' | 'scorer' | null>(null);
  const [showGoLive, setShowGoLive] = useState(false);
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showTurnModal, setShowTurnModal] = useState(false);
  const [cleanMode, setCleanMode] = useState(false);
  const [localFacingMode, setLocalFacingMode] = useState<'environment' | 'user'>('environment');
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(() => !isSupabaseConfigured);
  const [tempIceServers, setTempIceServers] = useState<RTCIceServer[]>(() => [
    ...OPEN_RELAY_ICE_SERVERS,
  ]);
  const [turnSource, setTurnSource] = useState<'openrelay' | 'metered'>('openrelay');
  const tempIceServersRef = useRef<RTCIceServer[]>(OPEN_RELAY_ICE_SERVERS);
  tempIceServersRef.current = tempIceServers;
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(() => {
    const reqPin = initialRoomBundle.current.activeRoom.pin;
    if (!reqPin) return true;
    try {
      return (
        sessionStorage.getItem(`pitchcast_pin_ok_${initialRoomBundle.current.activeRoom.id}`) ===
        reqPin
      );
    } catch {
      return false;
    }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // PeerJS WebRTC studio host + single-device scorer lock (isolated per Match Room)
  const [studioPeerId, setStudioPeerId] = useState<string>(initialRoomBundle.current.activeRoom.peerId);
  const [scorerToken, setScorerToken] = useState<string>(
    initialRoomBundle.current.activeRoom.scorerToken
  );
  const scorerTokenRef = useRef(scorerToken);
  scorerTokenRef.current = scorerToken;
  const [scorerConnected, setScorerConnected] = useState(false);
  const activeScorerConnRef = useRef<DataConnection | null>(null);
  const seenActionIdsRef = useRef<string[]>([]);
  const [peerReady, setPeerReady] = useState(false);
  const peerRef = useRef<Peer | null>(null);
  const dataConnsRef = useRef<DataConnection[]>([]);
  const camCtrlConnsRef = useRef<Record<number, DataConnection>>({});
  const mediaCallsRef = useRef<Record<number, MediaConnection>>({});
  const bcRef = useRef<BroadcastChannel | null>(null);

  // Instant 1x Replay rolling buffer (dual staggered 1s-chunked MediaRecorders up to 34s)
  const [replayReady, setReplayReady] = useState(false);
  const [replayActive, setReplayActive] = useState(false);
  const replayRecsRef = useRef<
    Array<{ rec: MediaRecorder; chunks: Blob[]; mimeType: string; startedAt: number }>
  >([]);
  const replayUrlRef = useRef<string | null>(null);
  const replayVideoRef = useRef<HTMLVideoElement | null>(null);
  const replayProgressRef = useRef(0);
  const replayActiveRef = useRef(false);
  const replayTimerRef = useRef<number | null>(null);

  // Local .webm recorder
  const [isRecordingLocal, setIsRecordingLocal] = useState(false);
  const localRecRef = useRef<MediaRecorder | null>(null);
  const localChunksRef = useRef<Blob[]>([]);

  // Live RTMP Streaming state
  const defaultRelay =
    typeof window !== 'undefined'
      ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/rtmp`
      : 'ws://localhost:3000/ws/rtmp';
  const [streamConfig, setStreamConfig] = useState<LiveStreamConfig>({
    platform: 'youtube',
    rtmpUrl: 'rtmp://a.rtmp.youtube.com/live2',
    streamKey: '',
    relayUrl: defaultRelay,
    bitrateKbps: 2500,
  });
  const [isLiveStreaming, setIsLiveStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState('Standby');
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamSeconds, setStreamSeconds] = useState(0);
  const [bytesSent, setBytesSent] = useState(0);
  const [measuredKbps, setMeasuredKbps] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const streamRecRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const bytesWindowRef = useRef(0);

  // Canvas & Hidden video elements for fast 1920x1080 compositing
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElsRef = useRef<Record<number, HTMLVideoElement>>({});
  const sponsorImgRef = useRef<HTMLImageElement | null>(null);
  const prevSlotRef = useRef<number>(1);
  const transitionStartRef = useRef<number>(0);
  const overlayOpenedAtRef = useRef<number>(0);
  const scoreboardShownAtRef = useRef<number>(0);
  const scoreFlashAtRef = useRef<number>(0);
  const prevScoreSigRef = useRef<string>('');
  const [overCompletePrompt, setOverCompletePrompt] = useState(false);
  const [pendingSlot, setPendingSlot] = useState<number | null>(null);
  const pendingSlotRef = useRef<number | null>(null);
  const switchTimerRef = useRef<number | null>(null);

  // Latest state ref for requestAnimationFrame loop (zero React re-render overhead!)
  const latestRef = useRef({
    sport,
    language,
    overlay,
    cricket,
    football,
    badminton,
    fixtures,
    settings,
    banner,
    activeSlot,
    slots,
    isLiveStreaming,
  });
  latestRef.current = {
    sport,
    language,
    overlay,
    cricket,
    football,
    badminton,
    fixtures,
    settings,
    banner,
    activeSlot,
    slots,
    isLiveStreaming,
  };

  const t = TRANSLATIONS[language];

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Load sponsor logo image whenever dataURL updates
  useEffect(() => {
    if (settings.sponsorLogoDataUrl) {
      const img = new Image();
      img.src = settings.sponsorLogoDataUrl;
      sponsorImgRef.current = img;
    } else {
      sponsorImgRef.current = null;
    }
  }, [settings.sponsorLogoDataUrl]);

  // Persist user setup strictly inside this Match Room's localStorage key
  useEffect(() => {
    try {
      localStorage.setItem(
        roomStorageKey,
        JSON.stringify({
          language,
          sport,
          cricket,
          football,
          badminton,
          fixtures,
          settings,
          labels: slots.map((s) => s.label),
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [roomStorageKey, language, sport, cricket, football, badminton, fixtures, settings, slots]);

  // Clear expired banners automatically
  useEffect(() => {
    if (!banner) return;
    const ms = Math.max(0, banner.expiresAt - Date.now());
    const id = window.setTimeout(() => {
      setBanner((cur) => (cur?.id === banner.id ? null : cur));
    }, ms + 50);
    return () => window.clearTimeout(id);
  }, [banner]);

  // Animate full-screen overlay cards whenever toggled
  useEffect(() => {
    if (overlay !== 'none') {
      overlayOpenedAtRef.current = performance.now();
    }
  }, [overlay]);

  // Animate TV scoreboard ticker slide-in when shown or sport switches
  useEffect(() => {
    if (settings.showScoreboard) {
      scoreboardShownAtRef.current = performance.now();
    }
  }, [settings.showScoreboard, sport]);

  // Trigger brief TV score-flash highlight when runs/wickets/goals/points change
  const scoreSig = `${sport}:${cricket.runs}/${cricket.wickets}/${cricket.legalBalls}:${football.goalsA}-${football.goalsB}:${badminton.sets.flat().join(',')}`;
  useEffect(() => {
    if (prevScoreSigRef.current && prevScoreSigRef.current !== scoreSig) {
      scoreFlashAtRef.current = performance.now();
    }
    prevScoreSigRef.current = scoreSig;
  }, [scoreSig]);

  // Football match clock
  useEffect(() => {
    if (!football.timerRunning) return;
    const id = window.setInterval(() => {
      setFootball((prev) => ({ ...prev, seconds: prev.seconds + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [football.timerRunning]);

  // Live stream duration & bitrate readout
  useEffect(() => {
    if (!isLiveStreaming) return;
    const id = window.setInterval(() => {
      setStreamSeconds((s) => s + 1);
      const kbps = Math.round((bytesWindowRef.current * 8) / 1000);
      setMeasuredKbps(kbps);
      bytesWindowRef.current = 0;
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLiveStreaming]);

  // Keep DOM-mounted hidden <video> elements synced to active MediaStreams for reliable mobile decoding
  useEffect(() => {
    const syncResolution = (slotNum: number, vid: HTMLVideoElement) => {
      if (vid.videoWidth > 0 && vid.videoHeight > 0) {
        setSlots((prev) =>
          prev.map((s) =>
            s.slot === slotNum
              ? { ...s, width: vid.videoWidth, height: vid.videoHeight }
              : s
          )
        );
      }
    };

    const tryPlay = (vid: HTMLVideoElement, slotNum: number) => {
      const slotMeta = latestRef.current.slots[slotNum - 1];
      vid.muted = slotMeta ? slotMeta.muted : true;
      vid.volume = slotMeta && typeof slotMeta.volume === 'number' ? slotMeta.volume : 0.8;
      vid.playsInline = true;
      const p = vid.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          // Mobile browsers reject unmuted autoplay before gesture; fall back to muted so video renders
          if (!vid.muted) {
            vid.muted = true;
            vid.play().catch(() => {});
          }
        });
      }
    };

    for (let i = 1; i <= 10; i++) {
      const stream = streams[i] || null;
      const vid = videoElsRef.current[i];
      if (!vid) continue;

      if (stream) {
        if (vid.srcObject !== stream) {
          vid.srcObject = stream;
        }
        tryPlay(vid, i);
        vid.onloadedmetadata = () => {
          tryPlay(vid, i);
          syncResolution(i, vid);
        };
        vid.oncanplay = () => {
          tryPlay(vid, i);
          syncResolution(i, vid);
        };
        stream.onaddtrack = () => {
          tryPlay(vid, i);
        };
      } else {
        vid.srcObject = null;
        vid.onloadedmetadata = null;
        vid.oncanplay = null;
      }
    }
  }, [streams]);

  // Retry decoding paused hidden videos on first user tap/click (iOS Safari / mobile Chrome autoplay policy)
  useEffect(() => {
    const unlockVideos = () => {
      for (let i = 1; i <= 10; i++) {
        const vid = videoElsRef.current[i];
        if (vid && vid.srcObject && vid.paused) {
          vid.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', unlockVideos, { passive: true });
    return () => window.removeEventListener('pointerdown', unlockVideos);
  }, []);

  // Commit an immediate Cut / Fade / TV Wipe transition onto the main program output
  const commitCameraSwitch = useCallback((nextSlot: number) => {
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
      switchTimerRef.current = null;
    }
    pendingSlotRef.current = null;
    setPendingSlot(null);
    setActiveSlot((prev) => {
      if (prev === nextSlot) return prev;
      prevSlotRef.current = prev;
      transitionStartRef.current = performance.now();
      return nextSlot;
    });
  }, []);

  // Make-Before-Break Zero-Glitch Switch:
  // Keeps current camera 100% live while waking up an Eco-throttled remote phone camera
  const switchCamera = useCallback(
    (nextSlot: number) => {
      if (nextSlot === latestRef.current.activeSlot) {
        if (switchTimerRef.current !== null) {
          window.clearTimeout(switchTimerRef.current);
          switchTimerRef.current = null;
        }
        pendingSlotRef.current = null;
        setPendingSlot(null);
        return;
      }

      const targetInfo = latestRef.current.slots[nextSlot - 1];
      const ctrlConn = camCtrlConnsRef.current[nextSlot];
      const needsPreWarm =
        latestRef.current.settings.ecoMode &&
        targetInfo?.sourceType === 'peer' &&
        targetInfo?.connected &&
        ctrlConn?.open;

      if (!needsPreWarm) {
        commitCameraSwitch(nextSlot);
        return;
      }

      // Cancel any previous pending switch
      if (switchTimerRef.current !== null) {
        window.clearTimeout(switchTimerRef.current);
        switchTimerRef.current = null;
      }

      pendingSlotRef.current = nextSlot;
      setPendingSlot(nextSlot);

      // Wake up target camera ONLY (current ON AIR camera stays active & live!)
      try {
        const wakeMsg: CameraControlMessage = {
          kind: 'CAM_CTRL',
          slot: nextSlot,
          isOnAir: true,
          ecoMode: false,
          ecoStrategy: latestRef.current.settings.ecoStrategy,
        };
        ctrlConn.send(wakeMsg);
      } catch {
        commitCameraSwitch(nextSlot);
        return;
      }

      const vid = videoElsRef.current[nextSlot];
      let done = false;
      const finish = () => {
        if (done || pendingSlotRef.current !== nextSlot) return;
        done = true;
        commitCameraSwitch(nextSlot);
      };

      // Safety max wait (1.5s) so switching never hangs on slow networks
      switchTimerRef.current = window.setTimeout(finish, 1500);

      // Wait for at least 1 crisp decoded video frame after wake-up (usually ~180-450ms)
      const waitVideo = vid as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      if (waitVideo && typeof waitVideo.requestVideoFrameCallback === 'function') {
        waitVideo.requestVideoFrameCallback(() => {
          // Wait one additional frame so resolution scales up cleanly before switching
          waitVideo.requestVideoFrameCallback(() => finish());
        });
      } else {
        window.setTimeout(finish, 420);
      }
    },
    [commitCameraSwitch]
  );

  // Keyboard shortcuts 1–9 and 0 (CAM 10) for instant live switching
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '9') {
        switchCamera(Number(e.key));
      } else if (e.key === '0') {
        switchCamera(10);
      } else if (e.key === 'Escape' && cleanMode) {
        setCleanMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [switchCamera, cleanMode]);

  // Main 1920x1080 Canvas Compositor Render Loop
  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const cur = latestRef.current;
        const fadeDur =
          cur.settings.transitionStyle === 'fade'
            ? 320
            : cur.settings.transitionStyle === 'wipe'
            ? 460
            : 0;
        const elapsed = now - transitionStartRef.current;
        const fadeProgress = fadeDur > 0 ? Math.min(1, elapsed / fadeDur) : 1;

        renderBroadcastFrame({
          ctx,
          activeVideo: videoElsRef.current[cur.activeSlot] || null,
          prevVideo:
            fadeProgress < 1 ? videoElsRef.current[prevSlotRef.current] || null : null,
          fadeProgress,
          transitionStyle: cur.settings.transitionStyle,
          replayVideo: replayVideoRef.current,
          replayActive: replayActiveRef.current,
          replayProgress: replayProgressRef.current,
          sport: cur.sport,
          language: cur.language,
          overlay: cur.overlay,
          overlayOpenedAt: overlayOpenedAtRef.current,
          scoreboardShownAt: scoreboardShownAtRef.current,
          scoreFlashAt: scoreFlashAtRef.current,
          cricket: cur.cricket,
          football: cur.football,
          badminton: cur.badminton,
          fixtures: cur.fixtures,
          settings: cur.settings,
          banner: cur.banner,
          activeSlotInfo: cur.slots[cur.activeSlot - 1] || cur.slots[0],
          isLiveStreaming: cur.isLiveStreaming,
          sponsorImage: sponsorImgRef.current,
        });
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Build state payload for Remote Scorers & Clean Output view
  const buildPayload = useCallback((): BroadcastStatePayload => {
    const cur = latestRef.current;
    return {
      sport: cur.sport,
      language: cur.language,
      overlay: cur.overlay,
      cricket: cur.cricket,
      football: cur.football,
      badminton: cur.badminton,
      fixtures: cur.fixtures,
      settings: cur.settings,
      banner: cur.banner,
      activeSlot: cur.activeSlot,
      replayActive: replayActiveRef.current,
      isLiveStreaming: cur.isLiveStreaming,
    };
  }, []);

  const broadcastState = useCallback(() => {
    const payload = buildPayload();
    for (const conn of dataConnsRef.current) {
      if (conn.open) {
        try {
          conn.send({ kind: 'STATE', state: payload });
        } catch {
          // ignore closed
        }
      }
    }
    bcRef.current?.postMessage({ kind: 'STATE', state: payload });
  }, [buildPayload]);

  // Push updates whenever visible match state changes
  useEffect(() => {
    broadcastState();
  }, [
    sport,
    language,
    overlay,
    cricket,
    football,
    badminton,
    fixtures,
    settings,
    banner,
    activeSlot,
    replayActive,
    isLiveStreaming,
    broadcastState,
  ]);

  // Instant Normal-Speed (1x) Replay Trigger & Stop — plays last 2s / 5s / 10s / 15s / 20s / 30s
  const stopReplay = useCallback(() => {
    if (replayTimerRef.current !== null) {
      window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
    replayActiveRef.current = false;
    setReplayActive(false);
    replayProgressRef.current = 0;
    const vid = replayVideoRef.current;
    if (vid) {
      vid.pause();
      vid.ontimeupdate = null;
      vid.onloadedmetadata = null;
      vid.onended = null;
      vid.onerror = null;
      vid.src = '';
    }
    if (replayUrlRef.current) {
      URL.revokeObjectURL(replayUrlRef.current);
      replayUrlRef.current = null;
    }
  }, []);

  const triggerReplay = useCallback(() => {
    const candidates = replayRecsRef.current.filter((e) => e.chunks.length >= 1);
    if (candidates.length === 0) {
      notify(language === 'bn' ? 'রিপ্লে বাফার এখনো তৈরি হয়নি' : 'Replay buffer still warming up');
      return;
    }
    // Pick the active recorder with the longest continuous history up to right now
    const best = candidates.reduce((a, b) => (b.chunks.length > a.chunks.length ? b : a));
    const blob = new Blob(best.chunks, { type: best.mimeType || 'video/webm' });
    if (blob.size < 1000) {
      notify(language === 'bn' ? 'রিপ্লে বাফার এখনো তৈরি হয়নি' : 'Replay buffer still warming up');
      return;
    }

    stopReplay();
    const url = URL.createObjectURL(blob);
    replayUrlRef.current = url;

    if (!replayVideoRef.current) {
      const v = document.createElement('video');
      v.playsInline = true;
      v.muted = true;
      replayVideoRef.current = v;
    }

    const vid = replayVideoRef.current;
    const wantedSec = latestRef.current.settings.replayDurationSec;
    const estimatedTotalSec = Math.max(1, (Date.now() - best.startedAt) / 1000);
    let winStart = Math.max(0, estimatedTotalSec - wantedSec);
    let winEnd = estimatedTotalSec;

    vid.src = url;
    vid.playbackRate = 1;

    const armSafetyTimeout = (playDurationSec: number) => {
      if (replayTimerRef.current !== null) window.clearTimeout(replayTimerRef.current);
      replayTimerRef.current = window.setTimeout(
        () => stopReplay(),
        Math.max(1500, Math.round((playDurationSec + 1.5) * 1000))
      );
    };

    vid.onloadedmetadata = () => {
      if (Number.isFinite(vid.duration) && vid.duration > 0) {
        winEnd = vid.duration;
        winStart = Math.max(0, winEnd - wantedSec);
      } else {
        winEnd = estimatedTotalSec;
        winStart = Math.max(0, winEnd - wantedSec);
      }
      if (winStart > 0.15) {
        try {
          vid.currentTime = winStart;
        } catch {
          // ignore seek errors on non-seekable streams
        }
      }
      armSafetyTimeout(Math.max(1, winEnd - winStart));
      vid.play().catch(() => stopReplay());
    };

    vid.ontimeupdate = () => {
      const span = Math.max(0.5, winEnd - winStart);
      replayProgressRef.current = Math.min(1, Math.max(0, (vid.currentTime - winStart) / span));
      if (vid.currentTime >= winEnd - 0.08) {
        stopReplay();
      }
    };
    vid.onended = () => stopReplay();
    vid.onerror = () => stopReplay();

    replayActiveRef.current = true;
    setReplayActive(true);
    armSafetyTimeout(Math.min(wantedSec, estimatedTotalSec));
    vid.play().catch(() => stopReplay());
  }, [language, notify, stopReplay]);

  // Dual overlapping 1s-chunked MediaRecorders (max 34s span) so 2s–30s replays are ALWAYS instant!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) return;

    let active = true;
    const cycleLifeMs = 310_000;
    const staggerMs = 155_000;
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : '';

    const startCycle = () => {
      if (!active) return;
      try {
        const stream = canvas.captureStream(24);
        const rec = mimeType
          ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_000_000 })
          : new MediaRecorder(stream);
        const entry = {
          rec,
          chunks: [] as Blob[],
          mimeType: mimeType || 'video/webm',
          startedAt: Date.now(),
        };
        replayRecsRef.current.push(entry);

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            entry.chunks.push(ev.data);
            if (!replayReady && entry.chunks.length >= 2) {
              setReplayReady(true);
            }
          }
        };
        rec.onstop = () => {
          replayRecsRef.current = replayRecsRef.current.filter((e) => e !== entry);
        };

        rec.start(1000);
        window.setTimeout(() => {
          if (rec.state === 'recording') {
            try {
              rec.stop();
            } catch {
              // ignore
            }
          }
        }, cycleLifeMs);
      } catch {
        // Unsupported browser codec
      }
    };

    startCycle();
    const intervalId = window.setInterval(startCycle, staggerMs);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      for (const entry of replayRecsRef.current) {
        try {
          if (entry.rec.state === 'recording') entry.rec.stop();
        } catch {
          // ignore
        }
      }
      replayRecsRef.current = [];
    };
  }, []);

  // Apply Remote Scorer actions cleanly (with actionId deduplication + full Dashboard parity!)
  const handleRemoteAction = useCallback(
    (action: RemoteAction) => {
      if (action.actionId) {
        const seen = seenActionIdsRef.current;
        if (seen.includes(action.actionId)) return;
        seen.push(action.actionId);
        if (seen.length > 200) seen.shift();
      }
      switch (action.type) {
        case 'REQUEST_STATE':
          broadcastState();
          break;
        case 'SET_SPORT':
          setSport(action.sport);
          break;
        case 'CRICKET_RUN':
          setCricket((prev) => {
            const res = applyCricketRun(prev, action.runs);
            if (res.banner) setBanner(res.banner);
            setOverCompletePrompt(
              res.state.legalBalls > prev.legalBalls &&
                res.state.legalBalls > 0 &&
                res.state.legalBalls % 6 === 0
            );
            return res.state;
          });
          break;
        case 'CRICKET_EXTRA':
          setCricket((prev) => {
            const next = applyCricketExtra(prev, action.extra, action.runs ?? 1).state;
            setOverCompletePrompt(
              next.legalBalls > prev.legalBalls &&
                next.legalBalls > 0 &&
                next.legalBalls % 6 === 0
            );
            return next;
          });
          break;
        case 'CRICKET_WICKET':
          setCricket((prev) => {
            const res = applyCricketWicket(prev, action.dismissal);
            setBanner(res.banner);
            setOverCompletePrompt(
              res.state.legalBalls > prev.legalBalls &&
                res.state.legalBalls > 0 &&
                res.state.legalBalls % 6 === 0
            );
            return res.state;
          });
          break;
        case 'CRICKET_UNDO':
          setCricket((prev) => applyCricketUndo(prev));
          setOverCompletePrompt(false);
          break;
        case 'CRICKET_SWAP_STRIKE':
          setCricket((prev) => ({
            ...prev,
            strikerIndex: prev.nonStrikerIndex,
            nonStrikerIndex: prev.strikerIndex,
          }));
          break;
        case 'CRICKET_CHANGE_BOWLER':
          setCricket((prev) => switchOrAddBowler(prev, action.bowlerName));
          setOverCompletePrompt(false);
          break;
        case 'FOOTBALL_GOAL':
          setFootball((prev) => {
            const res = applyFootballGoal(prev, action.team, action.player);
            setBanner(res.banner);
            return res.state;
          });
          break;
        case 'FOOTBALL_CARD':
          setFootball((prev) => {
            const res = applyFootballCard(prev, action.team, action.card, action.player);
            setBanner(res.banner);
            return res.state;
          });
          break;
        case 'FOOTBALL_TIMER_TOGGLE':
          setFootball((prev) => ({ ...prev, timerRunning: !prev.timerRunning }));
          break;
        case 'BADMINTON_POINT':
          setBadminton((prev) => {
            const res = applyBadmintonPoint(prev, action.team);
            if (res.banner) setBanner(res.banner);
            return res.state;
          });
          break;
        case 'BADMINTON_UNDO':
          setBadminton((prev) => applyBadmintonUndo(prev));
          break;
        case 'TRIGGER_REPLAY':
          triggerReplay();
          break;
      }
    },
    [broadcastState, triggerReplay]
  );

  // Store latest remote action handler in ref for PeerJS listener stability
  const actionHandlerRef = useRef(handleRemoteAction);
  actionHandlerRef.current = handleRemoteAction;

  // Track organizer Supabase Auth session (/cam and /score remain guest-accessible without login)
  useEffect(() => {
    if (!supabase) {
      setAuthChecked(true);
      return;
    }
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setAuthSession(data.session ?? null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (!active) return;
        setAuthChecked(true);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setAuthSession(nextSession ?? null);
      setAuthChecked(true);
      if (!nextSession) {
        setTempIceServers([...OPEN_RELAY_ICE_SERVERS]);
        setTurnSource('openrelay');
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  // Load ICE servers from /api/turn-credentials (returns free Open Relay by default,
  // or the signed-in organizer's dedicated Metered servers when a custom Secret Key is saved).
  useEffect(() => {
    let cancelled = false;
    const token = authSession?.access_token;
    const headers: Record<string, string> = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    fetch('/api/turn-credentials', {
      method: 'POST',
      headers,
      cache: 'no-store',
    })
      .then(async (resp) => {
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as {
          iceServers?: RTCIceServer[];
          source?: 'openrelay' | 'metered';
        };
        if (!cancelled && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          setTempIceServers(data.iceServers);
          setTurnSource(data.source === 'metered' ? 'metered' : 'openrelay');
        }
      })
      .catch(() => {
        // Keep built-in OPEN_RELAY_ICE_SERVERS active
      });

    return () => {
      cancelled = true;
    };
  }, [authSession?.access_token]);

  // Sync live ON AIR tally, Eco Mode, and temporary iceServers to all connected mobile cameras
  const pushCameraControls = useCallback(() => {
    const { activeSlot: curActive, settings: curSettings } = latestRef.current;
    const warmingSlot = pendingSlotRef.current;
    const tempIce = tempIceServersRef.current;
    for (const [slotStr, conn] of Object.entries(camCtrlConnsRef.current)) {
      const slotNum = Number(slotStr);
      if (conn && conn.open) {
        try {
          const isAwake = slotNum === curActive || slotNum === warmingSlot;
          const msg: CameraControlMessage = {
            kind: 'CAM_CTRL',
            slot: slotNum,
            isOnAir: isAwake,
            ecoMode: isAwake ? false : curSettings.ecoMode,
            ecoStrategy: curSettings.ecoStrategy,
            ...(tempIce.length > 0 ? { iceServers: tempIce, relayOnly: false } : {}),
          };
          conn.send(msg);
        } catch {
          // ignore closed connection
        }
      }
    }
  }, []);

  useEffect(() => {
    pushCameraControls();
  }, [
    activeSlot,
    pendingSlot,
    settings.ecoMode,
    settings.ecoStrategy,
    tempIceServers,
    pushCameraControls,
  ]);

  // Initialize PeerJS Host + BroadcastChannel (skip while organizer login screen is active)
  const isOrganizerReady = !isSupabaseConfigured || Boolean(authSession?.user?.id);
  useEffect(() => {
    if (!isOrganizerReady) {
      setPeerReady(false);
      return;
    }
    let destroyedByCleanup = false;
    let reconnectTimer: number | null = null;
    const scheduleReconnect = (delayMs = 1500) => {
      if (destroyedByCleanup || reconnectTimer !== null) return;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (!destroyedByCleanup && !peer.destroyed && peer.disconnected) {
          try {
            peer.reconnect();
          } catch {
            scheduleReconnect(3000);
          }
        }
      }, delayMs);
    };

    setPeerReady(false);
    const peer = new Peer(
      studioPeerId,
      getPeerOptions(
        settings.customPeerHost,
        settings.customPeerPort,
        {
          url: settings.turnUrl,
          username: settings.turnUsername,
          credential: settings.turnCredential,
        },
        tempIceServers
      )
    );
    peerRef.current = peer;

    peer.on('open', () => {
      setPeerReady(true);
    });

    peer.on('call', (call) => {
      const meta = (call.metadata || {}) as { slot?: number; label?: string };
      let targetSlot = Number(meta.slot);
      if (!targetSlot || targetSlot < 1 || targetSlot > 10) {
        const empty = latestRef.current.slots.find((s) => !s.connected);
        targetSlot = empty ? empty.slot : 1;
      }

      call.answer();
      mediaCallsRef.current[targetSlot] = call;

      const pc = call.peerConnection;
      if (pc) {
        pc.addEventListener('iceconnectionstatechange', () => {
          const st = pc.iceConnectionState;
          if (st === 'failed') {
            notify(
              latestRef.current.language === 'bn'
                ? `CAM ${String(targetSlot).padStart(2, '0')} মোবাইল নেটওয়ার্ক ব্লক হয়েছে — Wi-Fi বা নিজস্ব TURN সার্ভার দিন`
                : `CAM ${String(targetSlot).padStart(2, '0')} blocked by mobile network NAT — try Wi-Fi or dedicated TURN`
            );
          } else if (st === 'connected' || st === 'completed') {
            const vid = videoElsRef.current[targetSlot];
            if (vid && vid.srcObject) {
              vid.play().catch(() => {});
            }
          }
        });
      }

      call.on('stream', (remoteStream) => {
        setStreams((prev) => ({ ...prev, [targetSlot]: remoteStream }));
        setSlots((prev) =>
          prev.map((s) =>
            s.slot === targetSlot
              ? {
                  ...s,
                  label: meta.label || s.label,
                  sourceType: 'peer',
                  connected: true,
                  peerId: call.peer,
                }
              : s
          )
        );
        notify(`CAM ${String(targetSlot).padStart(2, '0')} connected`);
        window.setTimeout(() => pushCameraControls(), 400);
      });

      call.on('close', () => {
        setStreams((prev) => ({ ...prev, [targetSlot]: null }));
        setSlots((prev) =>
          prev.map((s) =>
            s.slot === targetSlot
              ? { ...s, sourceType: 'empty', connected: false, peerId: null, width: 0, height: 0 }
              : s
          )
        );
        delete mediaCallsRef.current[targetSlot];
        delete camCtrlConnsRef.current[targetSlot];
      });
    });

    peer.on('connection', (conn) => {
      const meta = (conn.metadata || {}) as {
        role?: string;
        slot?: number;
        peerId?: string;
        key?: string;
      };
      if (meta.role === 'cam-ctrl' && meta.slot) {
        const slotNum = Number(meta.slot);
        camCtrlConnsRef.current[slotNum] = conn;
        conn.on('open', () => {
          pushCameraControls();
        });
        conn.on('close', () => {
          if (camCtrlConnsRef.current[slotNum] === conn) {
            delete camCtrlConnsRef.current[slotNum];
          }
        });
        return;
      }

      if (meta.role === 'output') {
        const sendOutputStream = (targetPeerId?: string) => {
          const canvas = canvasRef.current;
          const destId = targetPeerId || meta.peerId || conn.peer;
          if (!canvas || !destId) return;
          try {
            const outStream = canvas.captureStream(latestRef.current.settings.fps);
            const tracks = [...outStream.getVideoTracks()];
            if (micStreamRef.current) {
              tracks.push(...micStreamRef.current.getAudioTracks());
            }
            peer.call(destId, new MediaStream(tracks));
          } catch {
            // ignore call errors
          }
        };
        conn.on('open', () => sendOutputStream());
        conn.on('data', (data) => {
          const msg = data as { type?: string; peerId?: string };
          if (msg?.type === 'REQUEST_OUTPUT_STREAM') {
            sendOutputStream(msg.peerId);
          }
        });
        return;
      }

      // Single-Device Scorer Security Lock:
      // 1) Require matching scorer token when provided by QR invite
      if (scorerTokenRef.current && meta.key !== scorerTokenRef.current) {
        conn.on('open', () => {
          conn.send({ kind: 'SCORER_KEY_INVALID' });
          window.setTimeout(() => conn.close(), 150);
        });
        return;
      }

      // 2) Allow ONLY ONE active scorer phone at a time
      const currentScorer = activeScorerConnRef.current;
      if (currentScorer && currentScorer.open && currentScorer.peer !== conn.peer) {
        conn.on('open', () => {
          conn.send({ kind: 'SCORER_LOCKED' });
          window.setTimeout(() => conn.close(), 150);
        });
        return;
      }

      activeScorerConnRef.current = conn;
      dataConnsRef.current.push(conn);
      conn.on('open', () => {
        setScorerConnected(true);
        conn.send({ kind: 'STATE', state: buildPayload() });
      });
      conn.on('data', (data) => {
        if (activeScorerConnRef.current !== conn) return;
        actionHandlerRef.current(data as RemoteAction);
      });
      conn.on('close', () => {
        dataConnsRef.current = dataConnsRef.current.filter((c) => c !== conn);
        if (activeScorerConnRef.current === conn) {
          activeScorerConnRef.current = null;
          setScorerConnected(false);
        }
      });
    });

    peer.on('disconnected', () => {
      setPeerReady(false);
      if (!destroyedByCleanup && !peer.destroyed) {
        scheduleReconnect(1200);
      }
    });

    peer.on('error', (err) => {
      setPeerReady(false);
      // Auto-recover if a previous tab/reload briefly still holds the old PeerJS ID
      if (err?.type === 'unavailable-id') {
        const fresh = generateStudioId();
        const updated = updateRoomMeta(activeRoom.id, { peerId: fresh });
        setRooms(updated);
        setActiveRoom((prev) => ({ ...prev, peerId: fresh }));
        setStudioPeerId(fresh);
        notify(
          latestRef.current.language === 'bn'
            ? `নতুন Studio ID তৈরি হয়েছে (${fresh}) — নতুন QR কোড স্ক্যান করুন`
            : `Studio ID refreshed to ${fresh} — scan the new QR code`
        );
      } else if (
        err?.type === 'network' ||
        err?.type === 'server-error' ||
        err?.type === 'socket-error' ||
        err?.type === 'socket-closed'
      ) {
        scheduleReconnect(2000);
      }
    });

    const handleWake = () => {
      if (
        document.visibilityState === 'visible' &&
        !destroyedByCleanup &&
        !peer.destroyed &&
        peer.disconnected
      ) {
        scheduleReconnect(300);
      }
    };
    window.addEventListener('online', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(getScopedSyncChannelName(studioPeerId));
      bcRef.current = bc;
      bc.onmessage = (e) => {
        if (e.data?.kind === 'ACTION' && e.data.action) {
          actionHandlerRef.current(e.data.action as RemoteAction);
        } else if (e.data?.kind === 'WHO_IS_STUDIO') {
          bc?.postMessage({ kind: 'STUDIO_HELLO', peerId: studioPeerId });
        }
      };
    }

    return () => {
      destroyedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.removeEventListener('online', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
      peer.destroy();
      bc?.close();
      dataConnsRef.current = [];
      activeScorerConnRef.current = null;
      setScorerConnected(false);
      camCtrlConnsRef.current = {};
      mediaCallsRef.current = {};
    };
  }, [
    activeRoom.id,
    isOrganizerReady,
    studioPeerId,
    settings.customPeerHost,
    settings.customPeerPort,
    settings.turnUrl,
    settings.turnUsername,
    settings.turnCredential,
    tempIceServers,
    buildPayload,
    notify,
    pushCameraControls,
  ]);

  // Attach Local Phone/Laptop Camera to any slot (supports front/back lens flip)
  const attachWebcam = async (slot: number, facingOverride?: 'environment' | 'user') => {
    const facing = facingOverride ?? localFacingMode;
    try {
      // Stop any previous local tracks on this slot before acquiring the new lens
      const prevStream = streams[slot];
      if (prevStream) {
        prevStream.getTracks().forEach((tr) => tr.stop());
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facing } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }
      setLocalFacingMode(facing);
      setStreams((prev) => ({ ...prev, [slot]: stream }));
      setSlots((prev) =>
        prev.map((s) =>
          s.slot === slot ? { ...s, sourceType: 'local', connected: true, peerId: 'local' } : s
        )
      );
      switchCamera(slot);
      notify(
        language === 'bn'
          ? `CAM ${String(slot).padStart(2, '0')} চালু (${facing === 'environment' ? 'ব্যাক' : 'ফ্রন্ট'} ক্যামেরা)`
          : `Camera attached to CAM ${String(slot).padStart(2, '0')} (${facing === 'environment' ? 'Back' : 'Front'})`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to access camera');
    }
  };

  const handleFlipPhoneLens = () => {
    const nextFacing = localFacingMode === 'environment' ? 'user' : 'environment';
    const targetSlot = slots.find((s) => s.slot === activeSlot && s.sourceType === 'local')?.slot ??
      slots.find((s) => s.sourceType === 'local')?.slot ??
      1;
    void attachWebcam(targetSlot, nextFacing);
  };

  // Attach Screen Share to any slot
  const attachScreen = async (slot: number) => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: true,
      });
      stream.getVideoTracks()[0].onended = () => disconnectSlot(slot);
      setStreams((prev) => ({ ...prev, [slot]: stream }));
      setSlots((prev) =>
        prev.map((s) =>
          s.slot === slot ? { ...s, sourceType: 'screen', connected: true, peerId: 'screen' } : s
        )
      );
      switchCamera(slot);
      notify(`Screen shared to CAM ${String(slot).padStart(2, '0')}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Screen share canceled');
    }
  };

  const disconnectSlot = (slot: number) => {
    mediaCallsRef.current[slot]?.close();
    delete mediaCallsRef.current[slot];
    const existing = streams[slot];
    if (existing) {
      existing.getTracks().forEach((tr) => tr.stop());
    }
    setStreams((prev) => ({ ...prev, [slot]: null }));
    setSlots((prev) =>
      prev.map((s) =>
        s.slot === slot
          ? { ...s, sourceType: 'empty', connected: false, peerId: null, width: 0, height: 0 }
          : s
      )
    );
  };

  const handleToggleMic = async () => {
    if (settings.micEnabled) {
      micStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      micStreamRef.current = null;
      setSettings((p) => ({ ...p, micEnabled: false }));
      return;
    }
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = mic;
      setSettings((p) => ({ ...p, micEnabled: true }));
      notify('Studio microphone enabled');
    } catch {
      notify('Microphone permission denied');
    }
  };

  // Local Full HD .webm Recording (no relay server needed!)
  const toggleLocalRecord = () => {
    if (isRecordingLocal && localRecRef.current) {
      localRecRef.current.stop();
      setIsRecordingLocal(false);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasStream = canvas.captureStream(settings.fps);
    const tracks = [...canvasStream.getVideoTracks()];
    if (micStreamRef.current) {
      tracks.push(...micStreamRef.current.getAudioTracks());
    }
    const combined = new MediaStream(tracks);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';
    const rec = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 4_000_000 });
    localChunksRef.current = [];
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) localChunksRef.current.push(ev.data);
    };
    rec.onstop = () => {
      const blob = new Blob(localChunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pitchcast-${sport}-${Date.now()}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      notify('Recording saved (.webm)');
    };
    rec.start(500);
    localRecRef.current = rec;
    setIsRecordingLocal(true);
    notify('Recording broadcast locally…');
  };

  // OBS-Free Direct RTMP Streaming via WebSocket Relay
  const stopLiveStream = useCallback(() => {
    if (streamRecRef.current && streamRecRef.current.state !== 'inactive') {
      try {
        streamRecRef.current.stop();
      } catch {
        // ignore
      }
    }
    streamRecRef.current = null;
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
    }
    wsRef.current = null;
    setIsLiveStreaming(false);
    setStreamStatus('Stopped');
    setMeasuredKbps(0);
  }, []);

  const startLiveStream = () => {
    setStreamError(null);
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!streamConfig.streamKey.trim()) {
      setStreamError('Please enter your YouTube / Facebook Stream Key.');
      return;
    }

    const targetRtmp = `${streamConfig.rtmpUrl.replace(/\/$/, '')}/${streamConfig.streamKey.trim()}`;
    setStreamStatus('Connecting to relay…');

    try {
      const wsUrl = new URL(streamConfig.relayUrl);
      wsUrl.searchParams.set('rtmp', targetRtmp);
      wsUrl.searchParams.set('bitrate', String(streamConfig.bitrateKbps));
      const ws = new WebSocket(wsUrl.toString());
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        setStreamStatus('Live Streaming');
        setIsLiveStreaming(true);
        setStreamSeconds(0);
        setBytesSent(0);
        bytesWindowRef.current = 0;

        const outStream = canvas.captureStream(settings.fps);
        const tracks = [...outStream.getVideoTracks()];
        if (micStreamRef.current) {
          tracks.push(...micStreamRef.current.getAudioTracks());
        }
        const sfxTrack = getSfxStreamTrack();
        if (sfxTrack) {
          tracks.push(sfxTrack);
        }
        const combined = new MediaStream(tracks);
        const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=h264,opus')
          ? 'video/webm;codecs=h264,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

        const rec = new MediaRecorder(combined, {
          mimeType,
          videoBitsPerSecond: streamConfig.bitrateKbps * 1000,
        });
        streamRecRef.current = rec;

        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
            ev.data.arrayBuffer().then((buf) => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(buf);
                bytesWindowRef.current += buf.byteLength;
                setBytesSent((b) => b + buf.byteLength);
              }
            });
          }
        };
        rec.start(250);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { error?: string; status?: string };
          if (msg.error) {
            setStreamError(msg.error);
            stopLiveStream();
          } else if (msg.status) {
            setStreamStatus(msg.status);
          }
        } catch {
          // ignore non-JSON frames
        }
      };

      ws.onerror = () => {
        setStreamError(
          'Could not reach the WebSocket RTMP relay. Start rtmp-relay-server.js (see Relay Setup Guide) or use local Record.'
        );
        stopLiveStream();
      };

      ws.onclose = () => {
        if (streamRecRef.current) stopLiveStream();
      };
    } catch (err) {
      setStreamError(err instanceof Error ? err.message : 'Invalid relay WebSocket URL');
      stopLiveStream();
    }
  };

  const connectedCount = slots.filter((s) => s.connected).length;
  const activeSlotInfo = slots[activeSlot - 1] || slots[0];
  const activeLocalSlot =
    slots.find((s) => s.slot === activeSlot && s.sourceType === 'local') ??
    slots.find((s) => s.sourceType === 'local') ??
    null;

  const handleCreateRoom = (name: string) => {
    const { room } = createRoom(name);
    window.location.assign(`/?room=${encodeURIComponent(room.id)}`);
  };

  const handleSwitchRoom = (roomId: string) => {
    window.location.assign(`/?room=${encodeURIComponent(roomId)}`);
  };

  const handleRenameRoom = (roomId: string, name: string) => {
    const updated = updateRoomMeta(roomId, { name });
    setRooms(updated);
    if (roomId === activeRoom.id) {
      setActiveRoom((prev) => ({ ...prev, name }));
    }
    notify(language === 'bn' ? `রুমের নাম: ${name}` : `Room renamed: ${name}`);
  };

  const handleDeleteRoom = (roomId: string) => {
    const updated = deleteRoom(roomId);
    setRooms(updated);
    notify(language === 'bn' ? 'রুম ডিলিট হয়েছে' : 'Match room deleted');
  };

  const handleUpdateRoomPin = (roomId: string, pin: string | undefined) => {
    const updated = updateRoomMeta(roomId, { pin });
    setRooms(updated);
    if (roomId === activeRoom.id) {
      setActiveRoom((prev) => ({ ...prev, pin }));
      if (pin) {
        try {
          sessionStorage.setItem(`pitchcast_pin_ok_${roomId}`, pin);
        } catch {
          // ignore
        }
        setPinUnlocked(true);
      }
    }
    notify(
      pin
        ? language === 'bn'
          ? 'রুম ৪-ডিজিট PIN দিয়ে লক করা হয়েছে'
          : 'Room locked with 4-digit PIN'
        : language === 'bn'
        ? 'রুম PIN লক বন্ধ করা হয়েছে'
        : 'Room PIN removed'
    );
  };

  const handlePlaySfx = (kind: BroadcastSfxKind) => {
    playBroadcastSfx(kind, settings.sfxVolume ?? 0.7);
  };

  const handleSlotAudioChange = (slotNum: number, patch: { muted?: boolean; volume?: number }) => {
    setSlots((prev) =>
      prev.map((s) => (s.slot === slotNum ? { ...s, ...patch } : s))
    );
    const vid = videoElsRef.current[slotNum];
    if (vid) {
      if (typeof patch.muted === 'boolean') vid.muted = patch.muted;
      if (typeof patch.volume === 'number') vid.volume = Math.max(0, Math.min(1, patch.volume));
    }
  };

  const handleExportScorecard = async () => {
    try {
      const outcome = await exportScorecardPng({
        sport,
        language,
        cricket,
        football,
        badminton,
        settings,
      });
      notify(
        outcome === 'shared'
          ? language === 'bn'
            ? 'স্কোরকার্ড শেয়ার করা হয়েছে'
            : 'Scorecard shared!'
          : language === 'bn'
          ? 'স্কোরকার্ড PNG ডাউনলোড হয়েছে'
          : 'Scorecard PNG downloaded!'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleRegenerateId = () => {
    const fresh = generateStudioId();
    const updated = updateRoomMeta(activeRoom.id, { peerId: fresh });
    setRooms(updated);
    setActiveRoom((prev) => ({ ...prev, peerId: fresh }));
    setStudioPeerId(fresh);
    notify(`New Studio ID: ${fresh}`);
  };

  const handleResetScorer = () => {
    const freshKey = generateScorerToken();
    const updated = updateRoomMeta(activeRoom.id, { scorerToken: freshKey });
    setRooms(updated);
    setActiveRoom((prev) => ({ ...prev, scorerToken: freshKey }));
    setScorerToken(freshKey);
    if (activeScorerConnRef.current) {
      try {
        activeScorerConnRef.current.send({ kind: 'SCORER_KEY_INVALID' });
        const oldConn = activeScorerConnRef.current;
        window.setTimeout(() => oldConn.close(), 120);
      } catch {
        // ignore close errors
      }
      activeScorerConnRef.current = null;
    }
    dataConnsRef.current = [];
    setScorerConnected(false);
    notify(
      language === 'bn'
        ? 'স্কোরার আনলক হয়েছে — নতুন QR তৈরি করা হয়েছে'
        : 'Scorer unlocked — new QR key generated'
    );
  };

  // Organizer Login Gate (runs before Studio & TURN setup; /cam & /score stay guest-accessible)
  if (isSupabaseConfigured && !authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080B10] text-sm text-slate-400">
        {language === 'bn' ? 'লোড হচ্ছে…' : 'Loading PitchCast Studio…'}
      </div>
    );
  }

  if (isSupabaseConfigured && authChecked && !authSession) {
    return (
      <OrganizerLoginScreen
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
      />
    );
  }

  if (activeRoom.pin && !pinUnlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#080B10] p-4 text-slate-100">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pinInput === activeRoom.pin) {
              try {
                sessionStorage.setItem(`pitchcast_pin_ok_${activeRoom.id}`, activeRoom.pin);
              } catch {
                // ignore
              }
              setPinUnlocked(true);
              setPinError(false);
            } else {
              setPinError(true);
            }
          }}
          className="w-full max-w-xs space-y-4 rounded-2xl border border-slate-800 bg-[#0D131D] p-6 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-white">{activeRoom.name}</h1>
            <p className="mt-1 text-xs text-slate-400">
              {language === 'bn'
                ? 'এই ম্যাচ রুমে ঢুকতে ৪-ডিজিট PIN দিন'
                : 'Enter the 4-digit Room PIN to continue'}
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            maxLength={4}
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinError(false);
            }}
            placeholder="••••"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-center font-mono-tabular text-2xl tracking-[0.5em] text-white focus:border-amber-400 focus:outline-none"
          />
          {pinError && (
            <p className="text-xs font-medium text-red-400">
              {language === 'bn' ? 'PIN সঠিক নয়' : 'Incorrect PIN'}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-xl bg-sky-600 text-sm font-bold text-white hover:bg-sky-500"
          >
            {language === 'bn' ? 'আনলক করুন' : 'Unlock Room'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#080B10] text-slate-100">
      {/* TOP HEADER BAR — Phone-first wrapping, zero overflow */}
      {!cleanMode && (
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0B1018]/95 px-2.5 py-2 backdrop-blur sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <h1 className="font-display text-lg font-extrabold tracking-wide text-white whitespace-nowrap shrink-0 sm:text-2xl">
              {t.appName}
            </h1>
            <button
              type="button"
              onClick={() => setShowRoomModal(true)}
              className="inline-flex min-h-[34px] max-w-[140px] items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2 py-1 text-[11px] font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:bg-sky-900/50 sm:max-w-[200px] sm:px-2.5 sm:text-xs"
              title={language === 'bn' ? 'ম্যাচ রুম পরিবর্তন বা নতুন রুম' : 'Switch or create match room'}
            >
              <Layers className="h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span className="truncate">{activeRoom.name}</span>
            </button>
            <span className="hidden items-center gap-1.5 text-xs font-medium text-slate-400 xl:inline-flex whitespace-nowrap shrink-0">
              <span className="font-mono-tabular font-semibold text-emerald-400">
                {connectedCount}/10
              </span>
              {t.connectedCameras}
            </span>
          </div>

          <div className="flex w-full items-center justify-end gap-1.5 overflow-x-auto pb-0.5 sm:w-auto sm:gap-2 sm:overflow-visible sm:pb-0 shrink-0">
            <button
              type="button"
              onClick={() => setQrModal('camera')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0 sm:px-3"
              aria-label={t.cameraInvite}
            >
              <Camera className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">{t.cameraInvite}</span>
            </button>

            <button
              type="button"
              onClick={() => setQrModal('scorer')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0 sm:px-3"
              aria-label={t.remoteScorer}
            >
              <ClipboardList className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden sm:inline">{t.remoteScorer}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowTurnModal(true)}
              className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                tempIceServers.length > 0
                  ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/40'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
              }`}
              aria-label={language === 'bn' ? 'TURN সেটিংস' : 'TURN Settings'}
              title={
                turnSource === 'metered'
                  ? 'Custom Metered TURN Active'
                  : 'Open Relay Free TURN Active'
              }
            >
              <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden lg:inline">TURN</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
            </button>

            {authSession && supabase && (
              <button
                type="button"
                onClick={() => {
                  void supabase?.auth.signOut();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white whitespace-nowrap shrink-0"
                aria-label={language === 'bn' ? 'লগআউট' : 'Sign Out'}
                title={authSession.user.email || 'Sign Out'}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{language === 'bn' ? 'লগআউট' : 'Sign Out'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 sm:gap-1.5 sm:px-3"
              aria-label="Switch language between English and Bangla"
            >
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              {t.langToggle}
            </button>

            <PWAInstallButton language={language} />

            <button
              type="button"
              onClick={() => setShowGoLive(true)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 sm:px-4 ${
                isLiveStreaming
                  ? 'bg-red-600 shadow-[0_0_16px_rgba(220,38,38,0.5)]'
                  : 'bg-red-600/90 hover:bg-red-500'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {isLiveStreaming ? t.liveOnAir : t.goLive}
            </button>
          </div>
        </header>
      )}

      {/* MAIN STUDIO WORKSPACE */}
      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-3 p-2.5 sm:gap-4 sm:p-4">
        <div
          className={
            cleanMode
              ? 'flex flex-1 flex-col justify-center'
              : 'grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,65%)_minmax(0,35%)] lg:items-start'
          }
        >
          {/* MAIN BROADCAST STAGE (65%) */}
          <section className="flex flex-col gap-2.5">
            <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-black shadow-2xl">
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                className="block aspect-video w-full bg-black object-contain"
              />
              {cleanMode && (
                <button
                  type="button"
                  onClick={() => setCleanMode(false)}
                  className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/75 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black"
                >
                  <Minimize2 className="h-3.5 w-3.5" />
                  Exit Clean View
                </button>
              )}
            </div>

            {/* Stage Quick Action Bar */}
            {!cleanMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0D131D] px-2.5 py-2 sm:px-3">
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <span className="shrink-0 rounded bg-red-600 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-white">
                    {t.onAir}
                  </span>
                  <span className="truncate font-semibold text-slate-100">
                    CAM {String(activeSlot).padStart(2, '0')} · {activeSlotInfo.label}
                  </span>
                  <span aria-hidden="true" className="hidden text-slate-600 sm:inline">
                    ·
                  </span>
                  <span className="hidden font-mono-tabular text-slate-400 sm:inline">
                    1920×1080 · {settings.fps}fps
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {/* 1-Tap Built-in Phone/Device Camera (Solo Mobile Broadcasting!) */}
                  <button
                    type="button"
                    onClick={() => {
                      if (activeLocalSlot) {
                        disconnectSlot(activeLocalSlot.slot);
                      } else {
                        void attachWebcam(activeSlot, localFacingMode);
                      }
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      activeLocalSlot
                        ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/50'
                        : 'border-sky-500/60 bg-sky-950/40 text-sky-200 hover:bg-sky-900/50'
                    }`}
                    title={
                      language === 'bn'
                        ? 'এই ফোনের ক্যামেরা দিয়েই সরাসরি লাইভ করুন'
                        : 'Use this phone camera directly'
                    }
                  >
                    <Video className="h-3.5 w-3.5" />
                    {activeLocalSlot
                      ? language === 'bn'
                        ? 'ফোন ক্যাম বন্ধ'
                        : 'Stop Cam'
                      : language === 'bn'
                      ? 'ফোন ক্যাম চালু'
                      : 'Phone Cam'}
                  </button>

                  {activeLocalSlot && (
                    <button
                      type="button"
                      onClick={handleFlipPhoneLens}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                      title={
                        language === 'bn'
                          ? 'ফ্রন্ট / ব্যাক ক্যামেরা পরিবর্তন করুন'
                          : 'Flip front / back camera lens'
                      }
                    >
                      <SwitchCamera className="h-3.5 w-3.5 text-sky-400" />
                      <span className="hidden sm:inline">
                        {localFacingMode === 'environment'
                          ? language === 'bn'
                            ? 'ফ্রন্ট লেন্স'
                            : 'Front'
                          : language === 'bn'
                          ? 'ব্যাক লেন্স'
                          : 'Back'}
                      </span>
                    </button>
                  )}

                  {/* Transition Cut / Fade / Wipe */}
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((p) => ({
                        ...p,
                        transitionStyle:
                          p.transitionStyle === 'cut'
                            ? 'fade'
                            : p.transitionStyle === 'fade'
                            ? 'wipe'
                            : 'cut',
                      }))
                    }
                    className="min-h-[38px] rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                  >
                    {settings.transitionStyle === 'fade'
                      ? t.fade
                      : settings.transitionStyle === 'wipe'
                      ? language === 'bn'
                        ? 'ওয়াইপ (TV)'
                        : 'TV Wipe'
                      : t.cut}
                  </button>

                  {/* 1-Click Slow-Mo Replay */}
                  {replayActive ? (
                    <button
                      type="button"
                      onClick={stopReplay}
                      className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 whitespace-nowrap"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      {t.stopReplay}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={triggerReplay}
                      disabled={!replayReady}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Rewind className="h-3.5 w-3.5" />
                      {t.replay} (
                      {settings.replayDurationSec >= 60
                        ? `${settings.replayDurationSec / 60}m`
                        : `${settings.replayDurationSec}s`}
                      )
                    </button>
                  )}

                  {/* Local Recording */}
                  <button
                    type="button"
                    onClick={toggleLocalRecord}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                      isRecordingLocal
                        ? 'border-red-500 bg-red-950/60 text-red-200'
                        : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    <Circle
                      className={`h-3 w-3 ${isRecordingLocal ? 'fill-red-500 text-red-500' : ''}`}
                    />
                    {isRecordingLocal ? t.stopRecord : t.recordLocal}
                  </button>

                  {/* Clean Output Fullscreen + Pop-out /output Link */}
                  <button
                    type="button"
                    onClick={() => setCleanMode(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
                    title={t.cleanOutput}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{t.cleanOutput}</span>
                  </button>
                  <a
                    href={`/output?host=${encodeURIComponent(studioPeerId)}${
                      settings.customPeerHost.trim()
                        ? `&peerHost=${encodeURIComponent(settings.customPeerHost.trim())}&peerPort=${encodeURIComponent(String(settings.customPeerPort || 9000))}`
                        : buildTurnQuery({
                            url: settings.turnUrl,
                            username: settings.turnUsername,
                            credential: settings.turnCredential,
                          })
                    }`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-sky-400"
                    title={t.popOut}
                    aria-label={t.popOut}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}
          </section>

          {/* LIVE CONTROL DECK (35%) */}
          {!cleanMode && (
            <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0D131D]">
              <div className="grid grid-cols-4 border-b border-slate-800 bg-[#0A0F17] lg:grid-cols-3">
                {(
                  [
                    { id: 'scoreboard', label: t.tabScoreboard },
                    { id: 'graphics', label: t.tabGraphics },
                    { id: 'replay', label: t.tabReplay },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setControlTab(tab.id)}
                    className={`min-h-[44px] border-b-2 px-2 py-3 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                      controlTab === tab.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
                <a
                  href="#cameras"
                  className="inline-flex min-h-[44px] items-center justify-center border-b-2 border-transparent px-2 py-3 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/10 whitespace-nowrap truncate lg:hidden"
                >
                  {language === 'bn' ? 'ক্যামেরা' : 'Cams'} ({connectedCount})
                </a>
              </div>

              <div className="max-h-[70vh] overflow-y-auto p-3 sm:p-4 lg:max-h-[540px]">
                {controlTab === 'scoreboard' && (
                  <ScoreboardPanel
                    language={language}
                    sport={sport}
                    cricket={cricket}
                    football={football}
                    badminton={badminton}
                    overCompletePrompt={overCompletePrompt}
                    onSportChange={setSport}
                    onCricketRun={(runs) =>
                      setCricket((prev) => {
                        const res = applyCricketRun(prev, runs);
                        if (res.banner) setBanner(res.banner);
                        if (runs === 4) playBroadcastSfx('four', settings.sfxVolume ?? 0.7);
                        else if (runs === 6) playBroadcastSfx('six', settings.sfxVolume ?? 0.7);
                        setOverCompletePrompt(
                          res.state.legalBalls > 0 && res.state.legalBalls % 6 === 0
                        );
                        return res.state;
                      })
                    }
                    onCricketExtra={(extra) =>
                      setCricket((prev) => {
                        const next = applyCricketExtra(prev, extra, 1).state;
                        if (extra === 'bye' && next.legalBalls > 0 && next.legalBalls % 6 === 0) {
                          setOverCompletePrompt(true);
                        }
                        return next;
                      })
                    }
                    onCricketWicket={() =>
                      setCricket((prev) => {
                        const res = applyCricketWicket(prev);
                        setBanner(res.banner);
                        playBroadcastSfx('wicket', settings.sfxVolume ?? 0.7);
                        setOverCompletePrompt(
                          res.state.legalBalls > 0 && res.state.legalBalls % 6 === 0
                        );
                        return res.state;
                      })
                    }
                    onCricketUndo={() => {
                      setCricket((prev) => applyCricketUndo(prev));
                      setOverCompletePrompt(false);
                    }}
                    onCricketSwapStrike={() =>
                      setCricket((prev) => ({
                        ...prev,
                        strikerIndex: prev.nonStrikerIndex,
                        nonStrikerIndex: prev.strikerIndex,
                      }))
                    }
                    onCricketChangeBowler={(bowlerName) => {
                      setCricket((prev) => switchOrAddBowler(prev, bowlerName));
                      setOverCompletePrompt(false);
                      notify(
                        language === 'bn'
                          ? `নতুন বোলার: ${bowlerName}`
                          : `Bowler: ${bowlerName}`
                      );
                    }}
                    onCricketSetBatter={(slot, batterName) => {
                      setCricket((prev) => setActiveBatterByName(prev, slot, batterName));
                      notify(
                        language === 'bn'
                          ? `ক্রীজে এসেছেন: ${batterName}`
                          : `Now Batting: ${batterName}`
                      );
                    }}
                    onCricketSecondInnings={() => {
                      setCricket((prev) => startSecondInnings(prev));
                      setOverCompletePrompt(false);
                    }}
                    onCricketUpdate={(patch) => setCricket((prev) => ({ ...prev, ...patch }))}
                    onCricketReset={() => {
                      setCricket(INITIAL_CRICKET);
                      setOverCompletePrompt(false);
                    }}
                    onFootballGoal={(team, player) =>
                      setFootball((prev) => {
                        const res = applyFootballGoal(prev, team, player);
                        setBanner(res.banner);
                        return res.state;
                      })
                    }
                    onFootballCard={(team, card, player) =>
                      setFootball((prev) => {
                        const res = applyFootballCard(prev, team, card, player);
                        setBanner(res.banner);
                        return res.state;
                      })
                    }
                    onFootballSub={(team, playerIn, playerOut) => {
                      const teamName = team === 'A' ? football.teamA : football.teamB;
                      setBanner(
                        makeBanner(
                          'sub',
                          'SUBSTITUTION',
                          'খেলোয়াড় বদলি',
                          `${teamName}: ${playerIn} IN · ${playerOut} OUT`,
                          `${teamName}: ${playerIn} ইন · ${playerOut} আউট`,
                          '#0EA5E9',
                          3600
                        )
                      );
                    }}
                    onFootballToggleTimer={() =>
                      setFootball((prev) => ({ ...prev, timerRunning: !prev.timerRunning }))
                    }
                    onFootballResetTimer={() =>
                      setFootball((prev) => ({ ...prev, seconds: 0, timerRunning: false }))
                    }
                    onFootballUpdate={(patch) => setFootball((prev) => ({ ...prev, ...patch }))}
                    onBadmintonPoint={(team) =>
                      setBadminton((prev) => {
                        const res = applyBadmintonPoint(prev, team);
                        if (res.banner) setBanner(res.banner);
                        return res.state;
                      })
                    }
                    onBadmintonUndo={() => setBadminton((prev) => applyBadmintonUndo(prev))}
                    onBadmintonNextSet={() =>
                      setBadminton((prev) => ({
                        ...prev,
                        currentSetIndex: Math.min(prev.bestOf - 1, prev.currentSetIndex + 1),
                      }))
                    }
                    onBadmintonSwitchServer={() =>
                      setBadminton((prev) => ({
                        ...prev,
                        server: prev.server === 'A' ? 'B' : 'A',
                      }))
                    }
                    onBadmintonUpdate={(patch) => setBadminton((prev) => ({ ...prev, ...patch }))}
                    onBadmintonReset={() => setBadminton(INITIAL_BADMINTON)}
                  />
                )}

                {controlTab === 'graphics' && (
                  <GraphicsPanel
                    language={language}
                    overlay={overlay}
                    settings={settings}
                    fixtures={fixtures}
                    onOverlayChange={setOverlay}
                    onSettingsChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                    onFixturesChange={setFixtures}
                    onExportScorecard={handleExportScorecard}
                  />
                )}

                {controlTab === 'replay' && (
                  <ReplayAudioPanel
                    language={language}
                    settings={settings}
                    slots={slots}
                    replayReady={replayReady}
                    replayActive={replayActive}
                    onTriggerReplay={triggerReplay}
                    onStopReplay={stopReplay}
                    onSettingsChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                    onToggleMic={handleToggleMic}
                    onSlotAudioChange={handleSlotAudioChange}
                    onPlaySfx={handlePlaySfx}
                  />
                )}
              </div>
            </aside>
          )}
        </div>

        {/* BOTTOM 2×5 MULTI-VIEW CAMERA SWITCHER GRID */}
        {!cleanMode && (
          <div id="cameras" className="scroll-mt-24">
            <MultiViewGrid
              slots={slots}
              streams={streams}
              activeSlot={activeSlot}
              pendingSlot={pendingSlot}
              language={language}
              ecoMode={settings.ecoMode}
              onToggleEco={() =>
                setSettings((prev) => ({ ...prev, ecoMode: !prev.ecoMode }))
              }
              onSelect={switchCamera}
              onRename={(slot, label) =>
                setSlots((prev) => prev.map((s) => (s.slot === slot ? { ...s, label } : s)))
              }
              onAttachWebcam={attachWebcam}
              onAttachScreen={attachScreen}
              onDisconnect={disconnectSlot}
            />
          </div>
        )}
      </main>

      {/* Modals */}
      {showTurnModal && (
        <TurnSettingsModal
          language={language}
          session={authSession}
          turnSource={turnSource}
          activeIceServers={tempIceServers}
          customPeerHost={settings.customPeerHost}
          customPeerPort={settings.customPeerPort}
          turnConfig={{
            url: settings.turnUrl,
            username: settings.turnUsername,
            credential: settings.turnCredential,
          }}
          onIceServersReady={(iceServers, source) => {
            setTempIceServers(iceServers);
            setTurnSource(source);
            notify(
              source === 'metered'
                ? language === 'bn'
                  ? 'কাস্টম Metered TURN চালু হয়েছে'
                  : 'Custom Metered TURN active'
                : language === 'bn'
                ? 'ফ্রি Open Relay TURN চালু হয়েছে'
                : 'Open Relay Free TURN active'
            );
          }}
          onClose={() => setShowTurnModal(false)}
        />
      )}

      {showRoomModal && (
        <RoomSwitcherModal
          language={language}
          rooms={rooms}
          activeRoom={activeRoom}
          onCreateRoom={handleCreateRoom}
          onSwitchRoom={handleSwitchRoom}
          onRenameRoom={handleRenameRoom}
          onUpdateRoomPin={handleUpdateRoomPin}
          onDeleteRoom={handleDeleteRoom}
          onClose={() => setShowRoomModal(false)}
        />
      )}

      {qrModal && (
        <QrInviteModal
          mode={qrModal}
          studioPeerId={studioPeerId}
          peerReady={peerReady}
          slots={slots}
          language={language}
          customPeerHost={settings.customPeerHost}
          customPeerPort={settings.customPeerPort}
          turnConfig={{
            url: settings.turnUrl,
            username: settings.turnUsername,
            credential: settings.turnCredential,
          }}
          scorerToken={scorerToken}
          scorerConnected={scorerConnected}
          onResetScorer={handleResetScorer}
          onClose={() => setQrModal(null)}
          onRegenerateId={handleRegenerateId}
        />
      )}

      {showGoLive && (
        <GoLiveModal
          language={language}
          isStreaming={isLiveStreaming}
          streamStatus={streamStatus}
          streamError={streamError}
          streamSeconds={streamSeconds}
          bytesSent={bytesSent}
          measuredKbps={measuredKbps}
          config={streamConfig}
          onConfigChange={setStreamConfig}
          onStartStream={startLiveStream}
          onStopStream={stopLiveStream}
          onClose={() => setShowGoLive(false)}
        />
      )}

      {/* In-viewport hidden video pool so iOS Safari & Android Chrome never throttle WebRTC hardware decoding */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 right-0 -z-10 flex h-12 w-20 flex-wrap overflow-hidden opacity-[0.01]"
      >
        {Array.from({ length: 10 }, (_, idx) => {
          const slotNum = idx + 1;
          return (
            <video
              key={slotNum}
              ref={(el) => {
                if (el) {
                  videoElsRef.current[slotNum] = el;
                } else {
                  delete videoElsRef.current[slotNum];
                }
              }}
              autoPlay
              playsInline
              muted
            />
          );
        })}
      </div>

      {/* Brief feedback toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-lg border border-slate-700 bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-slate-100 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
};
