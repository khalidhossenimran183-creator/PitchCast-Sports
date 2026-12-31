import http from 'http';
import path from 'path';
import fs from 'fs';
import { spawn, execFile, ChildProcessWithoutNullStreams } from 'child_process';
import { fileURLToPath } from 'url';
import express from 'express';
import { WebSocketServer } from 'ws';
import turnSettingsHandler from './api/settings/turn.js';
import turnCredentialsHandler from './api/turn-credentials.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pitchcast-studio' });
  });

  // Organizer Metered Open Relay / optional BYOK TURN endpoints (mirrors Vercel /api/* routes)
  app.all('/api/settings/turn', (req, res) => {
    turnSettingsHandler(req, res).catch(() => {
      if (!res.headersSent) res.status(500).json({ error: 'Internal server error.' });
    });
  });
  app.all('/api/turn-credentials', (req, res) => {
    turnCredentialsHandler(req, res).catch(() => {
      if (!res.headersSent) res.status(500).json({ error: 'Internal server error.' });
    });
  });

  // Honest RTMP / FFmpeg availability check (no shell interpolation)
  app.get('/api/rtmp-status', (_req, res) => {
    execFile('ffmpeg', ['-version'], { timeout: 3000 }, (err, stdout) => {
      if (err) {
        res.json({
          ffmpegAvailable: false,
          message: 'FFmpeg is not installed on this host. Run rtmp-relay-server.js on a host with FFmpeg for direct RTMP streaming.',
        });
        return;
      }
      const firstLine = (stdout || '').split('\n')[0]?.trim() || 'FFmpeg detected';
      res.json({
        ffmpegAvailable: true,
        version: firstLine,
        message: 'Built-in /ws/rtmp relay is ready on this host.',
      });
    });
  });

  // WebSocket -> FFmpeg RTMP relay endpoint (/ws/rtmp?rtmp=rtmp://...&bitrate=2500)
  const wss = new WebSocketServer({ server, path: '/ws/rtmp' });

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/ws/rtmp', `http://${req.headers.host || 'localhost'}`);
    const rtmpTarget = reqUrl.searchParams.get('rtmp') || '';
    const bitrate = Math.min(8000, Math.max(800, Number(reqUrl.searchParams.get('bitrate')) || 2500));

    if (!/^rtmps?:\/\/.+/.test(rtmpTarget)) {
      ws.send(JSON.stringify({ error: 'Invalid RTMP URL. Must start with rtmp:// or rtmps://.' }));
      ws.close();
      return;
    }

    let ffmpeg: ChildProcessWithoutNullStreams | null = null;

    try {
      ffmpeg = spawn('ffmpeg', [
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
        rtmpTarget,
      ]);

      ws.send(JSON.stringify({ status: 'Connected to RTMP relay' }));

      ffmpeg.stderr.on('data', () => {
        // Keep stderr drained so FFmpeg never blocks on pipe buffer
      });

      ffmpeg.on('error', (err) => {
        if (ws.readyState === ws.OPEN) {
          ws.send(
            JSON.stringify({
              error: `FFmpeg not available on this host (${err.message}). Deploy rtmp-relay-server.js on a host with FFmpeg installed.`,
            })
          );
          ws.close();
        }
      });

      ffmpeg.on('close', (code) => {
        if (ws.readyState === ws.OPEN) {
          ws.send(JSON.stringify({ status: `Relay closed (code ${code ?? 0})` }));
          ws.close();
        }
      });
    } catch (err) {
      ws.send(
        JSON.stringify({
          error: `Failed to start FFmpeg: ${err instanceof Error ? err.message : String(err)}`,
        })
      );
      ws.close();
      return;
    }

    ws.on('message', (data) => {
      if (ffmpeg && ffmpeg.stdin.writable && Buffer.isBuffer(data)) {
        ffmpeg.stdin.write(data);
      } else if (ffmpeg && ffmpeg.stdin.writable && data instanceof ArrayBuffer) {
        ffmpeg.stdin.write(Buffer.from(data));
      }
    });

    ws.on('close', () => {
      if (ffmpeg) {
        try {
          ffmpeg.stdin.end();
          ffmpeg.kill('SIGINT');
        } catch {
          // ignore cleanup errors
        }
      }
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PitchCast Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
