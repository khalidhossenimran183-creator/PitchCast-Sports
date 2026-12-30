/**
 * Standalone WebSocket-to-RTMP Relay Server for PitchCast Studio
 * Compatible with Render, Railway, Fly.io, VPS, or local machine with FFmpeg installed.
 *
 * Usage:
 *   npm install express ws
 *   PORT=8080 node rtmp-relay-server.js
 */

import http from 'http';
import { spawn } from 'child_process';
import express from 'express';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT) || 8080;
const app = express();
const server = http.createServer(app);

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'pitchcast-rtmp-relay' });
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const rtmpUrl = reqUrl.searchParams.get('rtmp') || '';
  const bitrate = Math.min(8000, Math.max(800, Number(reqUrl.searchParams.get('bitrate')) || 2500));

  if (!/^rtmps?:\/\/.+/.test(rtmpUrl)) {
    ws.send(JSON.stringify({ error: 'Invalid RTMP URL. Expected rtmp:// or rtmps:// endpoint.' }));
    ws.close();
    return;
  }

  console.log(`[relay] Starting FFmpeg stream at ${bitrate}k bitrate`);

  const ffmpeg = spawn('ffmpeg', [
    '-i', 'pipe:0',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-tune', 'zerolatency',
    '-b:v', `${bitrate}k`,
    '-maxrate', `${bitrate}k`,
    '-bufsize', `${bitrate * 2}k`,
    '-pix_fmt', 'yuv420p',
    '-g', '60',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ar', '44100',
    '-f', 'flv',
    rtmpUrl,
  ]);

  ws.send(JSON.stringify({ status: 'Streaming to RTMP destination' }));

  ffmpeg.stderr.on('data', (chunk) => {
    const line = chunk.toString();
    if (line.includes('Error') || line.includes('failed')) {
      console.error('[ffmpeg]', line.trim());
    }
  });

  ffmpeg.on('error', (err) => {
    console.error('[relay] FFmpeg launch error:', err.message);
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ error: `FFmpeg error: ${err.message}` }));
      ws.close();
    }
  });

  ffmpeg.on('close', (code) => {
    console.log(`[relay] FFmpeg exited with code ${code}`);
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ status: `Stream ended (${code})` }));
      ws.close();
    }
  });

  ws.on('message', (data) => {
    if (!ffmpeg.stdin.writable) return;
    if (Buffer.isBuffer(data)) {
      ffmpeg.stdin.write(data);
    } else if (data instanceof ArrayBuffer) {
      ffmpeg.stdin.write(Buffer.from(data));
    }
  });

  ws.on('close', () => {
    console.log('[relay] Client disconnected, closing FFmpeg.');
    try {
      ffmpeg.stdin.end();
      ffmpeg.kill('SIGINT');
    } catch {
      // ignore
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PitchCast RTMP Relay Server listening on port ${PORT}`);
});
