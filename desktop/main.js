const { app, BrowserWindow, session, Menu, shell } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const WebSocket = require('ws');

// Single-URL architecture: the .exe opens the SAME hosted web app that phones scan QR codes from.
// Override anytime via environment variable: PITCHCAST_URL=https://your-domain.com
const DEFAULT_STUDIO_URL =
  process.env.PITCHCAST_URL ||
  'https://ais-pre-wku6uqcvqlh7hj47yzbe3i-1061940640134.asia-east1.run.app';

const RELAY_HOST = '127.0.0.1';
const RELAY_PORT = Number(process.env.PITCHCAST_RELAY_PORT) || 8088;

let wss = null;

function resolveFfmpegPath() {
  try {
    const staticPath = require('ffmpeg-static');
    if (staticPath && fs.existsSync(staticPath)) {
      return staticPath.replace('app.asar', 'app.asar.unpacked');
    }
  } catch {
    // fallback to system ffmpeg
  }
  return 'ffmpeg';
}

function startLocalRtmpRelay() {
  const ffmpegBin = resolveFfmpegPath();
  wss = new WebSocket.Server({ host: RELAY_HOST, port: RELAY_PORT });

  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url || '/', `http://${RELAY_HOST}:${RELAY_PORT}`);
    const rtmpTarget = reqUrl.searchParams.get('rtmp') || '';
    const bitrate = Math.min(8000, Math.max(800, Number(reqUrl.searchParams.get('bitrate')) || 2500));

    if (!/^rtmps?:\/\/.+/.test(rtmpTarget)) {
      ws.send(JSON.stringify({ error: 'Invalid RTMP URL. Must start with rtmp:// or rtmps://.' }));
      ws.close();
      return;
    }

    let ffmpeg = null;
    try {
      ffmpeg = spawn(ffmpegBin, [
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

      ws.send(JSON.stringify({ status: `Local desktop FFmpeg relay connected (127.0.0.1:${RELAY_PORT})` }));

      ffmpeg.stderr.on('data', () => {
        // Keep stderr drained so FFmpeg never stalls
      });

      ffmpeg.on('error', (err) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ error: `FFmpeg error: ${err.message}` }));
          ws.close();
        }
      });

      ffmpeg.on('close', (code) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ status: `Local relay closed (code ${code ?? 0})` }));
          ws.close();
        }
      });
    } catch (err) {
      ws.send(JSON.stringify({ error: `Failed to start FFmpeg: ${err.message}` }));
      ws.close();
      return;
    }

    ws.on('message', (data) => {
      if (ffmpeg && ffmpeg.stdin.writable) {
        ffmpeg.stdin.write(Buffer.isBuffer(data) ? data : Buffer.from(data));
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

  wss.on('error', (err) => {
    console.error('[PitchCast Relay] Failed to start local relay:', err.message);
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#080B10',
    title: 'PitchCast Studio',
    icon: path.join(__dirname, '..', 'public', 'pwa-512x512.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  // Grant camera, microphone, and display media permissions for broadcasting
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    const allowed = ['media', 'mediaKeySystem', 'fullscreen', 'clipboard-sanitized-write'];
    callback(allowed.includes(permission));
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    // Allow internal /output pop-out window inside Electron, open external links in system browser
    try {
      const target = new URL(url);
      const studio = new URL(DEFAULT_STUDIO_URL);
      if (target.origin === studio.origin) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 1280,
            height: 720,
            backgroundColor: '#000000',
            autoHideMenuBar: true,
            title: 'PitchCast Clean Output',
          },
        };
      }
    } catch {
      // fallback
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  Menu.setApplicationMenu(null);
  win.loadURL(DEFAULT_STUDIO_URL);
}

app.whenReady().then(() => {
  startLocalRtmpRelay();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (wss) {
    try {
      wss.close();
    } catch {
      // ignore
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
