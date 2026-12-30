# PitchCast Studio — Single-URL Desktop `.exe` Companion

This folder lets you build a lightweight **Windows `.exe`** that opens the **exact same hosted PitchCast Studio website URL** while running a silent local **FFmpeg RTMP relay** (`ws://127.0.0.1:8088`) on your laptop.

Because both the `.exe` and your mobile cameras use **one single URL**, you never have to maintain or sync two separate apps!

## Option A — No `.exe` Needed (Simplest)
Just open PitchCast Studio in **Chrome or Edge** on your laptop and click **Install App** in the top bar (PWA mode). It launches in its own clean standalone window with zero browser tabs or extensions.

## Option B — Build Windows `.exe` (Built-in FFmpeg for Direct YouTube/Facebook Live)
On a Windows PC with Node.js 20+ installed:

```bash
cd desktop
npm install
npm run dist
```

Your installer `.exe` will appear inside `desktop/dist/`.

### Custom Hosted URL
If you host PitchCast Studio on your own domain, update `DEFAULT_STUDIO_URL` in `desktop/main.js` or launch with:

```bash
set PITCHCAST_URL=https://your-studio-domain.com
```

### Connecting Go Live inside the `.exe`
1. Open the `.exe` (the local FFmpeg relay starts automatically in the background on `127.0.0.1:8088`).
2. Click **Go Live** inside PitchCast Studio.
3. Set **Relay Server URL** to `ws://127.0.0.1:8088`.
4. Paste your YouTube/Facebook RTMP URL and Stream Key, then click **Start Live Stream**.
