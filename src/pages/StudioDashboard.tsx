import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection, MediaConnection } from 'peerjs';
import {
  Camera,
  Circle,
  ClipboardList,
  ExternalLink,
  Globe,
  Maximize2,
  Minimize2,
  Radio,
  Rewind,
  Square,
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
  generateStudioId,
  getOrCreateStudioPeerId,
  getPeerOptions,
  saveStudioPeerId,
  SYNC_CHANNEL_NAME,
} from '../lib/peerStudio';
import { MultiViewGrid } from '../components/MultiViewGrid';
import { ScoreboardPanel } from '../components/ScoreboardPanel';
import { GraphicsPanel } from '../components/GraphicsPanel';
import { ReplayAudioPanel } from '../components/ReplayAudioPanel';
import { QrInviteModal } from '../components/QrInviteModal';
import { GoLiveModal, LiveStreamConfig } from '../components/GoLiveModal';
import { PWAInstallButton } from '../components/PWAInstallButton';

const STORAGE_KEY = 'pitchcast_studio_state_v1';

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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
  const persisted = useRef(loadPersistedState());

  const [language, setLanguage] = useState<Language>(persisted.current?.language ?? 'en');
  const [sport, setSport] = useState<SportMode>(persisted.current?.sport ?? 'cricket');
  const [controlTab, setControlTab] = useState<ControlTab>('scoreboard');
  const [overlay, setOverlay] = useState<OverlayMode>('none');

  const [cricket, setCricket] = useState<CricketState>(
    persisted.current?.cricket ?? INITIAL_CRICKET
  );
  const [football, setFootball] = useState<FootballState>(
    persisted.current?.football ?? INITIAL_FOOTBALL
  );
  const [badminton, setBadminton] = useState<BadmintonState>(
    persisted.current?.badminton ?? INITIAL_BADMINTON
  );
  const [fixtures, setFixtures] = useState<TournamentFixture[]>(
    persisted.current?.fixtures ?? INITIAL_FIXTURES
  );
  const [settings, setSettings] = useState<BroadcastSettings>(() => ({
    ...INITIAL_SETTINGS,
    ...(persisted.current?.settings ?? {}),
  }));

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
  const [cleanMode, setCleanMode] = useState(false);

  // PeerJS WebRTC studio host
  const [studioPeerId, setStudioPeerId] = useState<string>(() => getOrCreateStudioPeerId());
  const [peerReady, setPeerReady] = useState(false);
  const peerRef = useRef<Peer | null>(null);
  const dataConnsRef = useRef<DataConnection[]>([]);
  const camCtrlConnsRef = useRef<Record<number, DataConnection>>({});
  const mediaCallsRef = useRef<Record<number, MediaConnection>>({});
  const bcRef = useRef<BroadcastChannel | null>(null);

  // Replay buffer (dual staggered MediaRecorders for guaranteed playable WebM header!)
  const [replayReady, setReplayReady] = useState(false);
  const [replayActive, setReplayActive] = useState(false);
  const replayBlobRef = useRef<Blob | null>(null);
  const replayUrlRef = useRef<string | null>(null);
  const replayVideoRef = useRef<HTMLVideoElement | null>(null);
  const replayProgressRef = useRef(0);
  const replayActiveRef = useRef(false);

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

  // Persist user setup to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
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
  }, [language, sport, cricket, football, badminton, fixtures, settings, slots]);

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

  // Keep hidden HTMLVideoElement instances synced to active MediaStreams for canvas drawing
  useEffect(() => {
    for (let i = 1; i <= 10; i++) {
      const stream = streams[i] || null;
      let vid = videoElsRef.current[i];
      if (stream) {
        if (!vid) {
          vid = document.createElement('video');
          vid.autoplay = true;
          vid.playsInline = true;
          vid.muted = true;
          videoElsRef.current[i] = vid;
        }
        if (vid.srcObject !== stream) {
          vid.srcObject = stream;
          vid.play().catch(() => {});
        }
        vid.onloadedmetadata = () => {
          setSlots((prev) =>
            prev.map((s) =>
              s.slot === i
                ? { ...s, width: vid.videoWidth, height: vid.videoHeight }
                : s
            )
          );
        };
      } else if (vid) {
        vid.srcObject = null;
      }
    }
  }, [streams]);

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

  // Instant Slow-Motion Replay Trigger & Stop
  const stopReplay = useCallback(() => {
    replayActiveRef.current = false;
    setReplayActive(false);
    replayProgressRef.current = 0;
    const vid = replayVideoRef.current;
    if (vid) {
      vid.pause();
      vid.src = '';
    }
    if (replayUrlRef.current) {
      URL.revokeObjectURL(replayUrlRef.current);
      replayUrlRef.current = null;
    }
  }, []);

  const triggerReplay = useCallback(() => {
    const blob = replayBlobRef.current;
    if (!blob || blob.size < 1000) {
      notify(language === 'bn' ? 'রিপ্লে বাফার এখনো তৈরি হয়নি' : 'Replay buffer still warming up');
      return;
    }
    if (replayUrlRef.current) {
      URL.revokeObjectURL(replayUrlRef.current);
    }
    const url = URL.createObjectURL(blob);
    replayUrlRef.current = url;

    if (!replayVideoRef.current) {
      const v = document.createElement('video');
      v.playsInline = true;
      v.muted = true;
      replayVideoRef.current = v;
    }
    const vid = replayVideoRef.current;
    vid.src = url;
    vid.playbackRate = latestRef.current.settings.replaySpeed;
    vid.ontimeupdate = () => {
      if (vid.duration > 0) {
        replayProgressRef.current = vid.currentTime / vid.duration;
      }
    };
    vid.onended = () => {
      stopReplay();
    };
    vid.onerror = () => {
      stopReplay();
    };

    replayActiveRef.current = true;
    setReplayActive(true);
    vid.play().catch(() => stopReplay());
  }, [language, notify, stopReplay]);

  // Dual overlapping MediaRecorder rolling buffer for guaranteed playable slow-mo replay!
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || !canvas.captureStream) return;

    let active = true;
    const windowMs = settings.replayDurationSec * 1000;
    const halfMs = Math.max(4000, Math.floor(windowMs / 2));
    const recorders = new Set<MediaRecorder>();

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : '';

    const startCycle = () => {
      if (!active || replayActiveRef.current) return;
      try {
        const stream = canvas.captureStream(24);
        const rec = mimeType
          ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_800_000 })
          : new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorders.add(rec);

        rec.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = () => {
          recorders.delete(rec);
          if (!active) return;
          if (chunks.length > 0 && !replayActiveRef.current) {
            replayBlobRef.current = new Blob(chunks, {
              type: mimeType || 'video/webm',
            });
            setReplayReady(true);
          }
        };
        rec.start();
        window.setTimeout(() => {
          if (rec.state === 'recording') {
            try {
              rec.stop();
            } catch {
              // ignore
            }
          }
        }, windowMs);
      } catch {
        // Unsupported browser codec
      }
    };

    // Start first cycle immediately, then stagger overlapping cycles every half-window
    startCycle();
    const intervalId = window.setInterval(startCycle, halfMs);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      for (const rec of recorders) {
        try {
          if (rec.state === 'recording') rec.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [settings.replayDurationSec]);

  // Apply Remote Scorer actions cleanly
  const handleRemoteAction = useCallback(
    (action: RemoteAction) => {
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
            return res.state;
          });
          break;
        case 'CRICKET_EXTRA':
          setCricket((prev) => applyCricketExtra(prev, action.extra, action.runs ?? 1).state);
          break;
        case 'CRICKET_WICKET':
          setCricket((prev) => {
            const res = applyCricketWicket(prev, action.dismissal);
            setBanner(res.banner);
            return res.state;
          });
          break;
        case 'CRICKET_UNDO':
          setCricket((prev) => applyCricketUndo(prev));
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

  // Sync live ON AIR tally & Eco Mode bandwidth policy to all connected mobile cameras
  const pushCameraControls = useCallback(() => {
    const { activeSlot: curActive, settings: curSettings } = latestRef.current;
    const warmingSlot = pendingSlotRef.current;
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
  }, [activeSlot, pendingSlot, settings.ecoMode, settings.ecoStrategy, pushCameraControls]);

  // Initialize PeerJS Host + BroadcastChannel
  useEffect(() => {
    setPeerReady(false);
    const peer = new Peer(
      studioPeerId,
      getPeerOptions(settings.customPeerHost, settings.customPeerPort, {
        url: settings.turnUrl,
        username: settings.turnUsername,
        credential: settings.turnCredential,
      })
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
      const meta = (conn.metadata || {}) as { role?: string; slot?: number; peerId?: string };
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

      dataConnsRef.current.push(conn);
      conn.on('open', () => {
        conn.send({ kind: 'STATE', state: buildPayload() });
      });
      conn.on('data', (data) => {
        actionHandlerRef.current(data as RemoteAction);
      });
      conn.on('close', () => {
        dataConnsRef.current = dataConnsRef.current.filter((c) => c !== conn);
      });
    });

    peer.on('error', () => {
      setPeerReady(false);
    });

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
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
      peer.destroy();
      bc?.close();
      dataConnsRef.current = [];
      camCtrlConnsRef.current = {};
      mediaCallsRef.current = {};
    };
  }, [
    studioPeerId,
    settings.customPeerHost,
    settings.customPeerPort,
    settings.turnUrl,
    settings.turnUsername,
    settings.turnCredential,
    buildPayload,
    notify,
    pushCameraControls,
  ]);

  // Attach Local Webcam to any slot
  const attachWebcam = async (slot: number) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      setStreams((prev) => ({ ...prev, [slot]: stream }));
      setSlots((prev) =>
        prev.map((s) =>
          s.slot === slot ? { ...s, sourceType: 'local', connected: true, peerId: 'local' } : s
        )
      );
      switchCamera(slot);
      notify(`Webcam attached to CAM ${String(slot).padStart(2, '0')}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to access webcam');
    }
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

  const handleRegenerateId = () => {
    const fresh = generateStudioId();
    saveStudioPeerId(fresh);
    setStudioPeerId(fresh);
    notify(`New Studio ID: ${fresh}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#080B10] text-slate-100">
      {/* TOP HEADER BAR — Clean, single-line controls */}
      {!cleanMode && (
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-800/90 bg-[#0B1018]/95 px-4 py-2.5 backdrop-blur">
          <div className="flex min-w-0 items-center gap-4">
            <h1 className="font-display text-2xl font-extrabold tracking-wide text-white whitespace-nowrap shrink-0">
              {t.appName}
            </h1>
            <span className="hidden items-center gap-1.5 text-xs font-medium text-slate-400 sm:inline-flex whitespace-nowrap shrink-0">
              <span className="font-mono-tabular font-semibold text-emerald-400">
                {connectedCount}/10
              </span>
              {t.connectedCameras}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setQrModal('camera')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Camera className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden md:inline">{t.cameraInvite}</span>
            </button>

            <button
              type="button"
              onClick={() => setQrModal('scorer')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ClipboardList className="h-3.5 w-3.5 text-amber-400" />
              <span className="hidden md:inline">{t.remoteScorer}</span>
            </button>

            <button
              type="button"
              onClick={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              aria-label="Switch language between English and Bangla"
            >
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              {t.langToggle}
            </button>

            <PWAInstallButton language={language} />

            <button
              type="button"
              onClick={() => setShowGoLive(true)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 ${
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
      <main className="mx-auto flex w-full max-w-[1680px] flex-1 flex-col gap-4 p-4">
        <div
          className={
            cleanMode
              ? 'flex flex-1 flex-col justify-center'
              : 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,65%)_minmax(0,35%)] lg:items-start'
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0D131D] px-3 py-2">
                <div className="flex min-w-0 items-center gap-2.5 text-xs">
                  <span className="rounded bg-red-600 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-white">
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

                <div className="flex flex-wrap items-center gap-2">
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
                    className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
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
                      {t.replay}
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
              <div className="grid grid-cols-3 border-b border-slate-800 bg-[#0A0F17]">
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
                    className={`border-b-2 px-2 py-3 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                      controlTab === tab.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-300'
                        : 'border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="max-h-[540px] overflow-y-auto p-4">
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
                  />
                )}

                {controlTab === 'replay' && (
                  <ReplayAudioPanel
                    language={language}
                    settings={settings}
                    replayReady={replayReady}
                    replayActive={replayActive}
                    onTriggerReplay={triggerReplay}
                    onStopReplay={stopReplay}
                    onSettingsChange={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
                    onToggleMic={handleToggleMic}
                  />
                )}
              </div>
            </aside>
          )}
        </div>

        {/* BOTTOM 2×5 MULTI-VIEW CAMERA SWITCHER GRID */}
        {!cleanMode && (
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
        )}
      </main>

      {/* Modals */}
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
