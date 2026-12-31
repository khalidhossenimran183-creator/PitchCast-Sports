import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection, MediaConnection } from 'peerjs';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  Leaf,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Square,
  SwitchCamera,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { CameraControlMessage, CameraQuality, EcoStrategy, Language } from '../types/broadcast';
import { TRANSLATIONS } from '../lib/i18n';
import {
  CAMERA_QUALITY_PRESETS,
  getPeerOptions,
  OPEN_RELAY_ICE_SERVERS,
  readTurnFromSearch,
} from '../lib/peerStudio';

export const MobileCameraPage: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const hostId = params.get('host') || '';
  const initialSlot = Math.min(10, Math.max(1, Number(params.get('slot')) || 1));
  const customPeerHost = params.get('peerHost') || '';
  const customPeerPort = Number(params.get('peerPort')) || 9000;
  const turnConfig = readTurnFromSearch(params);

  const [language, setLanguage] = useState<Language>('en');
  const [slot, setSlot] = useState<number>(initialSlot);
  const [label, setLabel] = useState<string>(`Mobile Cam ${initialSlot}`);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [quality, setQuality] = useState<CameraQuality>('480p');
  const [fps, setFps] = useState<15 | 24 | 30>(24);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [wakeActive, setWakeActive] = useState<boolean>(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [streaming, setStreaming] = useState<boolean>(false);
  const [hasLocalVideo, setHasLocalVideo] = useState<boolean>(false);

  // Real studio tally & Eco bandwidth state pushed via PeerJS DataChannel
  const [isOnAir, setIsOnAir] = useState<boolean>(false);
  const [ecoActive, setEcoActive] = useState<boolean>(false);
  const [ecoStrategy, setEcoStrategy] = useState<EcoStrategy>('throttle');
  const [appliedBitrateKbps, setAppliedBitrateKbps] = useState<number>(800);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const callRef = useRef<MediaConnection | null>(null);
  const ctrlConnRef = useRef<DataConnection | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const manualStopRef = useRef<boolean>(false);
  const retryTimerRef = useRef<number | null>(null);
  const retryAttemptRef = useRef<number>(0);
  const tempIceServersRef = useRef<RTCIceServer[]>([...OPEN_RELAY_ICE_SERVERS]);
  const tempIceSignatureRef = useRef<string>(JSON.stringify(OPEN_RELAY_ICE_SERVERS));
  const [relayBadge, setRelayBadge] = useState<'OPEN RELAY' | 'CUSTOM TURN'>('OPEN RELAY');

  const qualityRef = useRef<CameraQuality>(quality);
  const fpsRef = useRef<number>(fps);
  qualityRef.current = quality;
  fpsRef.current = fps;

  const t = TRANSLATIONS[language];

  const applySenderBandwidth = useCallback(
    async (opts: { onAir: boolean; eco: boolean; strategy: EcoStrategy }) => {
      const stream = streamRef.current;
      const vTrack = stream?.getVideoTracks()[0];
      const preset = CAMERA_QUALITY_PRESETS[qualityRef.current];

      // Determine target bitrate & framerate
      const shouldThrottle = opts.eco && !opts.onAir;
      const shouldPauseTrack = shouldThrottle && opts.strategy === 'pause';

      if (vTrack) {
        vTrack.enabled = !shouldPauseTrack;
      }

      const targetBitrate = shouldThrottle
        ? shouldPauseTrack
          ? 80_000
          : 150_000
        : preset.maxBitrateBps;
      const targetFps = shouldThrottle ? (shouldPauseTrack ? 1 : 2) : fpsRef.current;
      const scaleDown = shouldThrottle ? 4 : 1;

      setAppliedBitrateKbps(shouldPauseTrack ? 0 : Math.round(targetBitrate / 1000));

      const pc = callRef.current?.peerConnection;
      if (!pc) return;
      const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (!videoSender || typeof videoSender.getParameters !== 'function') return;

      try {
        const parameters = videoSender.getParameters();
        if (!parameters.encodings || parameters.encodings.length === 0) {
          parameters.encodings = [{}];
        }
        parameters.encodings[0].maxBitrate = targetBitrate;
        parameters.encodings[0].maxFramerate = targetFps;
        parameters.encodings[0].scaleResolutionDownBy = scaleDown;
        await videoSender.setParameters(parameters);
      } catch {
        // Some mobile browsers silently ignore partial encoding parameters
      }
    },
    []
  );

  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator && navigator.wakeLock?.request) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
        setWakeActive(true);
        wakeLockRef.current.addEventListener('release', () => setWakeActive(false));
      }
    } catch {
      setWakeActive(false);
    }
  }, []);

  const stopCameraTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setTorchOn(false);
    setTorchSupported(false);
    setHasLocalVideo(false);
  }, []);

  const startLocalPreview = useCallback(
    async (
      nextFacing: 'environment' | 'user',
      nextQuality: CameraQuality,
      nextFps: 15 | 24 | 30
    ) => {
      stopCameraTracks();
      const preset = CAMERA_QUALITY_PRESETS[nextQuality];

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: nextFacing },
            width: { ideal: preset.width },
            height: { ideal: preset.height },
            frameRate: { ideal: nextFps },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: nextFacing } },
            audio: true,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      stream.getAudioTracks().forEach((tr) => {
        tr.enabled = !micMuted;
      });

      streamRef.current = stream;
      setHasLocalVideo(stream.getVideoTracks().length > 0);
      setErrorMsg(null);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const vTrack = stream.getVideoTracks()[0];
      if (vTrack && typeof vTrack.getCapabilities === 'function') {
        const caps = vTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
        setTorchSupported(Boolean(caps.torch));
      }

      if (callRef.current?.peerConnection) {
        const senders = callRef.current.peerConnection.getSenders();
        const newVideoTrack = stream.getVideoTracks()[0];
        const newAudioTrack = stream.getAudioTracks()[0];
        for (const sender of senders) {
          if (sender.track?.kind === 'video' && newVideoTrack) {
            await sender.replaceTrack(newVideoTrack).catch(() => {});
          } else if (sender.track?.kind === 'audio' && newAudioTrack) {
            await sender.replaceTrack(newAudioTrack).catch(() => {});
          }
        }
        await applySenderBandwidth({
          onAir: isOnAir,
          eco: ecoActive,
          strategy: ecoStrategy,
        });
      }
      return stream;
    },
    [micMuted, stopCameraTracks, applySenderBandwidth, isOnAir, ecoActive, ecoStrategy]
  );

  const disconnect = useCallback(() => {
    manualStopRef.current = true;
    retryAttemptRef.current = 0;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    ctrlConnRef.current?.close();
    ctrlConnRef.current = null;
    callRef.current?.close();
    callRef.current = null;
    peerRef.current?.destroy();
    peerRef.current = null;
    setStreaming(false);
    setStatus('idle');
    setIsOnAir(false);
    setEcoActive(false);
    if (streamRef.current) {
      const vt = streamRef.current.getVideoTracks()[0];
      if (vt) vt.enabled = true;
    }
    try {
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
    } catch {
      // ignore
    }
  }, []);

  const startStreaming = async (isAutoRetry = false) => {
    if (!isAutoRetry) {
      manualStopRef.current = false;
      retryAttemptRef.current = 0;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setErrorMsg(null);
    if (!hostId) {
      setErrorMsg('Missing ?host=PEER_ID in URL. Scan the Camera QR code from the Studio.');
      return;
    }
    setStatus('connecting');
    try {
      const stream = streamRef.current || (await startLocalPreview(facingMode, quality, fps));
      stream.getVideoTracks().forEach((tr) => {
        tr.enabled = true;
      });
      await requestWakeLock();

      peerRef.current?.destroy();
      const peer = new Peer(
        getPeerOptions(customPeerHost, customPeerPort, turnConfig, tempIceServersRef.current)
      );
      peerRef.current = peer;

      let iceWatchdog: number | null = null;
      const clearWatchdog = () => {
        if (iceWatchdog !== null) {
          window.clearTimeout(iceWatchdog);
          iceWatchdog = null;
        }
      };

      const scheduleAutoReconnect = (reasonBn: string, reasonEn: string) => {
        if (manualStopRef.current) return;
        if (retryAttemptRef.current >= 5) {
          setStatus('error');
          setStreaming(false);
          setErrorMsg(language === 'bn' ? reasonBn : reasonEn);
          return;
        }
        retryAttemptRef.current += 1;
        const delaySec = retryAttemptRef.current === 1 ? 3 : retryAttemptRef.current === 2 ? 6 : 10;
        setStatus('connecting');
        setErrorMsg(
          language === 'bn'
            ? `স্টুডিও খুঁজছে… ${delaySec} সেকেন্ড পর আবার চেষ্টা করা হচ্ছে (${retryAttemptRef.current}/5)`
            : `Waiting for Studio… retrying in ${delaySec}s (${retryAttemptRef.current}/5)`
        );
        if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = window.setTimeout(() => {
          if (!manualStopRef.current) {
            void startStreaming(true);
          }
        }, delaySec * 1000);
      };

      peer.on('open', () => {
        const call = peer.call(hostId, stream, {
          metadata: {
            slot,
            label: label.trim() || `Mobile Cam ${slot}`,
            quality,
          },
        });
        callRef.current = call;
        setStreaming(true);
        setStatus('connecting');

        // Track REAL WebRTC ICE connection state instead of faking green "connected" immediately
        const pc = call.peerConnection;
        let mediaSettled = false;

        const markConnected = () => {
          if (mediaSettled) return;
          mediaSettled = true;
          retryAttemptRef.current = 0;
          clearWatchdog();
          setStatus('connected');
          setErrorMsg(null);
          applySenderBandwidth({
            onAir: true,
            eco: false,
            strategy: 'throttle',
          });
        };

        const markIceFailed = (reasonBn: string, reasonEn: string) => {
          clearWatchdog();
          scheduleAutoReconnect(reasonBn, reasonEn);
        };

        if (pc) {
          const checkIce = () => {
            const st = pc.iceConnectionState;
            if (st === 'connected' || st === 'completed') {
              markConnected();
            } else if (st === 'failed') {
              markIceFailed(
                'মোবাইল নেটওয়ার্ক (4G/5G) ভিডিও সংযোগ ব্লক করেছে। Wi-Fi ট্রাই করুন অথবা স্টুডিওতে নিজস্ব ফ্রি TURN সার্ভার যোগ করুন।',
                'Mobile network firewall blocked WebRTC video. Try switching Wi-Fi/data or add a free dedicated TURN server in Studio settings.'
              );
            } else if (st === 'disconnected') {
              setStatus('connecting');
            }
          };
          pc.addEventListener('iceconnectionstatechange', checkIce);
          checkIce();
        }

        // Watchdog: warn clearly if ICE is still stuck checking after 12s on strict mobile CGNAT
        iceWatchdog = window.setTimeout(() => {
          if (!mediaSettled) {
            markIceFailed(
              'সংযোগে দেরি হচ্ছে (কালো স্ক্রিন হতে পারে)। মোবাইল ডেটা রিস্টার্ট করুন বা স্টুডিওতে নিজস্ব ফ্রি Metered TURN দিন।',
              'Video connection timed out on mobile network (CGNAT). Reconnect, switch network, or configure a dedicated free TURN server in Studio settings.'
            );
          }
        }, 12000);

        // Open companion control DataChannel for live Tally + Eco auto-throttling
        const ctrlConn = peer.connect(hostId, {
          reliable: true,
          metadata: { role: 'cam-ctrl', slot },
        });
        ctrlConnRef.current = ctrlConn;

        ctrlConn.on('data', (data) => {
          const msg = data as CameraControlMessage;
          if (msg?.kind === 'CAM_CTRL') {
            if (Array.isArray(msg.iceServers) && msg.iceServers.length > 0) {
              const nextSig = JSON.stringify(msg.iceServers);
              const changed = nextSig !== tempIceSignatureRef.current;
              const isOpenRelay = nextSig === JSON.stringify(OPEN_RELAY_ICE_SERVERS);
              tempIceServersRef.current = msg.iceServers;
              tempIceSignatureRef.current = nextSig;
              setRelayBadge(isOpenRelay ? 'OPEN RELAY' : 'CUSTOM TURN');

              // If Studio signaled a new set of custom ICE servers, reconnect using them
              if (changed && !manualStopRef.current) {
                clearWatchdog();
                retryAttemptRef.current = 0;
                window.setTimeout(() => {
                  if (!manualStopRef.current) {
                    void startStreaming(true);
                  }
                }, 150);
                return;
              }
            }
            setIsOnAir(msg.isOnAir);
            setEcoActive(msg.ecoMode);
            setEcoStrategy(msg.ecoStrategy);
            if (mediaSettled) {
              applySenderBandwidth({
                onAir: msg.isOnAir,
                eco: msg.ecoMode,
                strategy: msg.ecoStrategy,
              });
            }
          }
        });

        call.on('close', () => {
          clearWatchdog();
          setIsOnAir(false);
          if (!manualStopRef.current) {
            scheduleAutoReconnect(
              'স্টুডিওর সাথে সংযোগ বিচ্ছিন্ন হয়েছে।',
              'Disconnected from Studio.'
            );
          } else {
            setStreaming(false);
            setStatus('idle');
          }
        });
        call.on('error', (err) => {
          clearWatchdog();
          if (!manualStopRef.current) {
            scheduleAutoReconnect(err.message || 'WebRTC call error', err.message || 'WebRTC call error');
          } else {
            setErrorMsg(err.message || 'WebRTC call error');
            setStatus('error');
          }
        });
      });

      peer.on('disconnected', () => {
        if (!manualStopRef.current && !peer.destroyed) {
          try {
            peer.reconnect();
          } catch {
            // fallback to full retry timer
          }
        }
      });

      peer.on('error', (err) => {
        clearWatchdog();
        if (err?.type === 'peer-unavailable') {
          scheduleAutoReconnect(
            `স্টুডিও (${hostId}) এখন অনলাইনে পাওয়া যাচ্ছে না। Studio পেজটি খোলা রাখুন অথবা নতুন QR কোড স্ক্যান করুন।`,
            `Could not find Studio (${hostId}). Keep the Studio page open or scan a fresh QR code from Studio.`
          );
          return;
        }
        if (
          !manualStopRef.current &&
          (err?.type === 'network' || err?.type === 'server-error' || err?.type === 'socket-error')
        ) {
          scheduleAutoReconnect(
            'নেটওয়ার্ক সংযোগ বিচ্ছিন্ন হয়েছে। আবার চেষ্টা করা হচ্ছে…',
            'Network connection dropped. Reconnecting…'
          );
          return;
        }
        setErrorMsg(err.message || 'Could not reach studio host.');
        setStatus('error');
        setStreaming(false);
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Camera permission denied.';
      setErrorMsg(msg);
      setStatus('error');
    }
  };

  useEffect(() => {
    startLocalPreview(facingMode, quality, fps).catch((err) => {
      const msg =
        err instanceof Error
          ? err.message
          : language === 'bn'
          ? 'ক্যামেরা পারমিশন দিন অথবা নিচের বাটনে ট্যাপ করুন।'
          : 'Camera permission needed. Tap Enable Camera below.';
      setErrorMsg(msg);
      setHasLocalVideo(false);
    });
    return () => {
      disconnect();
      stopCameraTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFlipCamera = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    try {
      await startLocalPreview(next, quality, fps);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to switch camera.');
    }
  };

  const handleQualityChange = async (nextQ: CameraQuality) => {
    setQuality(nextQ);
    qualityRef.current = nextQ;
    setAppliedBitrateKbps(Math.round(CAMERA_QUALITY_PRESETS[nextQ].maxBitrateBps / 1000));
    try {
      await startLocalPreview(facingMode, nextQ, fps);
    } catch {
      // ignore if stream not yet opened
    }
  };

  const handleFpsChange = async (nextFps: 15 | 24 | 30) => {
    setFps(nextFps);
    fpsRef.current = nextFps;
    try {
      await startLocalPreview(facingMode, quality, nextFps);
    } catch {
      // ignore
    }
  };

  const handleToggleTorch = async () => {
    const vTrack = streamRef.current?.getVideoTracks()[0];
    if (!vTrack || !torchSupported) return;
    const next = !torchOn;
    try {
      await vTrack.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleToggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    streamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };

  const isThrottled = streaming && ecoActive && !isOnAir;

  return (
    <div
      className={`flex min-h-screen flex-col bg-[#080B10] text-slate-100 ${
        isOnAir ? 'ring-4 ring-inset ring-red-600' : ''
      }`}
    >
      {/* Compact Header */}
      <header className="flex items-center justify-between border-b border-slate-800 bg-[#0D131D] px-4 py-3">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-sky-400" />
          <span className="font-display text-xl font-bold tracking-wide">{t.camPageTitle}</span>
        </div>
        <button
          type="button"
          onClick={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 whitespace-nowrap"
        >
          {t.langToggle}
        </button>
      </header>

      {/* Camera Viewfinder */}
      <div className="relative flex-1 bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={() => {
            videoRef.current?.play().catch(() => {});
          }}
          className={`h-full max-h-[54vh] min-h-[260px] w-full object-cover transition-opacity ${
            isThrottled && ecoStrategy === 'pause' ? 'opacity-35' : 'opacity-100'
          }`}
        />

        {!hasLocalVideo && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/90 px-6 text-center">
            <Camera className="h-10 w-10 text-sky-400 opacity-80" />
            <p className="text-xs leading-relaxed text-slate-300">
              {errorMsg ||
                (language === 'bn'
                  ? 'ক্যামেরা চালু করতে নিচের বাটনে ট্যাপ করুন (ব্রাউজার পারমিশন Allow করুন)।'
                  : 'Tap below to enable your camera (allow browser camera permission).')}
            </p>
            <button
              type="button"
              onClick={() => {
                startLocalPreview(facingMode, quality, fps).catch((err) => {
                  setErrorMsg(err instanceof Error ? err.message : 'Unable to open camera.');
                });
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-sky-600 px-5 text-xs font-bold text-white shadow-lg hover:bg-sky-500"
            >
              <RefreshCw className="h-4 w-4" />
              {language === 'bn' ? 'ক্যামেরা চালু করুন' : 'Enable Camera'}
            </button>
          </div>
        )}

        {/* Top status strip over camera */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            {status === 'connected' ? (
              <Wifi className="h-4 w-4 text-emerald-400" />
            ) : (
              <WifiOff className="h-4 w-4 text-slate-400" />
            )}
            {status === 'connected'
              ? t.camConnected
              : status === 'connecting'
              ? t.camConnecting
              : t.camDisconnected}
          </span>
          <span className="font-mono-tabular text-sky-300">
            CAM {String(slot).padStart(2, '0')} · {quality} · {appliedBitrateKbps} kbps · {relayBadge}
          </span>
        </div>

        {/* Real Broadcast Tally Banner for Cameraman */}
        {streaming && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4">
            {isOnAir ? (
              <div className="rounded-lg bg-red-600 px-5 py-1.5 font-display text-lg font-extrabold tracking-widest text-white shadow-lg">
                {language === 'bn' ? '● লাইভে আছেন (ON AIR)' : '● ON AIR — LIVE'}
              </div>
            ) : isThrottled ? (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-black/80 px-4 py-1.5 text-xs font-semibold text-amber-300">
                <Leaf className="h-3.5 w-3.5" />
                {ecoStrategy === 'pause'
                  ? language === 'bn'
                    ? 'ইকো মোড · ডেটা সেভ (পজ)'
                    : 'ECO STANDBY · Video Paused'
                  : language === 'bn'
                  ? 'ইকো মোড · কম ডেটা (2 fps)'
                  : 'ECO STANDBY · Low Bitrate'}
              </div>
            ) : (
              <div className="rounded-lg bg-emerald-700/90 px-4 py-1 text-xs font-semibold text-white">
                {language === 'bn' ? 'স্ট্যান্ডবাই · প্রস্তুত' : 'STANDBY · READY'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Mobile Touch Controls */}
      <div className="space-y-3.5 border-t border-slate-800 bg-[#0D131D] p-4 pb-6">
        {errorMsg && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Slot</label>
            <select
              disabled={streaming}
              value={slot}
              onChange={(e) => {
                const n = Number(e.target.value);
                setSlot(n);
                setLabel(`Mobile Cam ${n}`);
              }}
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs text-slate-100 disabled:opacity-50"
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  CAM {String(n).padStart(2, '0')}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Quality</label>
            <select
              value={quality}
              onChange={(e) => handleQualityChange(e.target.value as CameraQuality)}
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2 font-mono-tabular text-xs text-slate-100"
            >
              <option value="360p">360p (~0.4M)</option>
              <option value="480p">480p (~0.8M)</option>
              <option value="720p">720p (~1.8M)</option>
              <option value="1080p">1080p (~3.2M)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">FPS</label>
            <select
              value={fps}
              onChange={(e) => handleFpsChange(Number(e.target.value) as 15 | 24 | 30)}
              className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-900 px-2 font-mono-tabular text-xs text-slate-100"
            >
              <option value={15}>15 fps</option>
              <option value={24}>24 fps</option>
              <option value={30}>30 fps</option>
            </select>
          </div>
        </div>

        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Camera label (e.g. Pitch Cam)"
          className="min-h-[42px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100"
        />

        {/* Quick Hardware Toggles */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleFlipCamera}
            className="flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-slate-200 active:bg-slate-800"
          >
            <SwitchCamera className="h-4 w-4 text-sky-400" />
            <span className="truncate">{t.camSwitchLens}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleTorch}
            disabled={!torchSupported}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium disabled:opacity-40 ${
              torchOn
                ? 'border-amber-500 bg-amber-600/20 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-200'
            }`}
          >
            {torchOn ? <Flashlight className="h-4 w-4" /> : <FlashlightOff className="h-4 w-4" />}
            <span>{torchSupported ? (torchOn ? t.camTorchOff : t.camTorchOn) : 'No Torch'}</span>
          </button>
          <button
            type="button"
            onClick={handleToggleMic}
            className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium ${
              micMuted
                ? 'border-red-500/60 bg-red-950/30 text-red-300'
                : 'border-slate-700 bg-slate-900 text-slate-200'
            }`}
          >
            {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-emerald-400" />}
            <span>{micMuted ? 'Muted' : 'Mic On'}</span>
          </button>
        </div>

        {/* Connect / Stop Button */}
        {streaming ? (
          <button
            type="button"
            onClick={disconnect}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-base font-bold text-white active:bg-red-500"
          >
            <Square className="h-5 w-5 fill-current" />
            {t.disconnect}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void startStreaming(false)}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-base font-bold text-white active:bg-emerald-500"
          >
            {status === 'connecting' ? (
              <RefreshCw className="h-5 w-5 animate-spin" />
            ) : (
              <Radio className="h-5 w-5" />
            )}
            {t.camConnectBtn}
          </button>
        )}

        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-mono-tabular">
            Host: {hostId || '—'}
            {customPeerHost ? ` · Local (${customPeerHost})` : ''}
          </span>
          <span>{wakeActive ? t.camWakeActive : 'Screen auto-lock default'}</span>
        </div>
      </div>
    </div>
  );
};
