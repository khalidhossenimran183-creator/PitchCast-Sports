import React, { useEffect, useRef, useState } from 'react';
import Peer from 'peerjs';
import { BroadcastStatePayload } from '../types/broadcast';
import { CANVAS_HEIGHT, CANVAS_WIDTH, renderBroadcastFrame } from '../lib/canvasCompositor';
import {
  createDefaultCameraSlots,
  INITIAL_BADMINTON,
  INITIAL_CRICKET,
  INITIAL_FIXTURES,
  INITIAL_FOOTBALL,
  INITIAL_SETTINGS,
} from '../lib/defaultState';
import {
  getPeerOptions,
  getScopedSyncChannelName,
  readTurnFromSearch,
} from '../lib/peerStudio';

export const CleanOutputPage: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const initialHost = params.get('host') || '';
  const customPeerHost = params.get('peerHost') || '';
  const customPeerPort = Number(params.get('peerPort')) || 9000;
  const turnUrl = (params.get('turnUrl') || '').trim();
  const turnUser = (params.get('turnUser') || '').trim();
  const turnPass = (params.get('turnPass') || '').trim();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hostId, setHostId] = useState<string>(initialHost);
  const [hasLiveVideo, setHasLiveVideo] = useState<boolean>(false);
  const [connected, setConnected] = useState<boolean>(false);

  const stateRef = useRef<BroadcastStatePayload>({
    sport: 'cricket',
    language: 'en',
    overlay: 'none',
    cricket: INITIAL_CRICKET,
    football: INITIAL_FOOTBALL,
    badminton: INITIAL_BADMINTON,
    fixtures: INITIAL_FIXTURES,
    settings: INITIAL_SETTINGS,
    banner: null,
    activeSlot: 1,
    replayActive: false,
    isLiveStreaming: false,
  });

  // Listen to BroadcastChannel for instant state sync + auto-discover Studio Peer ID
  useEffect(() => {
    const bc = new BroadcastChannel(getScopedSyncChannelName(hostId));
    bc.onmessage = (e) => {
      if (e.data?.kind === 'STATE' && e.data.state) {
        stateRef.current = e.data.state;
        setConnected(true);
      }
      if (e.data?.kind === 'STUDIO_HELLO' && typeof e.data.peerId === 'string') {
        setHostId((prev) => prev || e.data.peerId);
      }
    };
    bc.postMessage({ kind: 'ACTION', action: { type: 'REQUEST_STATE' } });
    bc.postMessage({ kind: 'WHO_IS_STUDIO' });

    return () => bc.close();
  }, [hostId]);

  // Connect to Studio over PeerJS WebRTC to receive the REAL live composited 1920x1080 video stream
  useEffect(() => {
    if (!hostId) return;
    const turnConfig = readTurnFromSearch(new URLSearchParams(window.location.search));
    const peer = new Peer(getPeerOptions(customPeerHost, customPeerPort, turnConfig));

    peer.on('open', (myId) => {
      const ctrl = peer.connect(hostId, {
        reliable: true,
        metadata: { role: 'output', peerId: myId },
      });
      ctrl.on('open', () => {
        setConnected(true);
        ctrl.send({ type: 'REQUEST_OUTPUT_STREAM', peerId: myId });
      });
    });

    peer.on('call', (call) => {
      call.answer();
      call.on('stream', (remoteStream) => {
        setHasLiveVideo(true);
        setConnected(true);
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = remoteStream;
          vid.play().catch(() => {});
        }
      });
      call.on('close', () => {
        setHasLiveVideo(false);
      });
    });

    peer.on('disconnected', () => {
      if (!peer.destroyed) {
        try {
          peer.reconnect();
        } catch {
          // ignore
        }
      }
    });

    return () => {
      peer.destroy();
    };
  }, [hostId, customPeerHost, customPeerPort, turnUrl, turnUser, turnPass]);

  // Fallback Canvas graphics renderer until WebRTC live video stream attaches
  useEffect(() => {
    if (hasLiveVideo) return;
    const slots = createDefaultCameraSlots();
    let raf = 0;
    const render = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const s = stateRef.current;
        renderBroadcastFrame({
          ctx,
          activeVideo: null,
          prevVideo: null,
          fadeProgress: 1,
          replayVideo: null,
          replayActive: s.replayActive,
          replayProgress: 0,
          sport: s.sport,
          language: s.language,
          overlay: s.overlay,
          cricket: s.cricket,
          football: s.football,
          badminton: s.badminton,
          fixtures: s.fixtures,
          settings: s.settings,
          banner: s.banner,
          activeSlotInfo: slots[s.activeSlot - 1] || slots[0],
          isLiveStreaming: s.isLiveStreaming,
          sponsorImage: null,
        });
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [hasLiveVideo]);

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-black">
      <div className="relative aspect-video w-full max-w-full overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-contain ${hasLiveVideo ? 'block' : 'hidden'}`}
        />
        {!hasLiveVideo && (
          <canvas
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            className="h-full w-full object-contain"
          />
        )}
        {!connected && (
          <div className="pointer-events-none absolute top-4 right-4 rounded bg-black/75 px-3 py-1.5 text-xs text-slate-300">
            Waiting for Studio stream…
          </div>
        )}
      </div>
    </div>
  );
};
