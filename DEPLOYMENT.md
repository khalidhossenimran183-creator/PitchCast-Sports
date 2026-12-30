# PitchCast Studio — Deployment, Low-Bandwidth & RTMP Relay Guide

## 1. Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`:
- `/` — Main Broadcast Studio Dashboard (10 cameras, scoreboard, graphics, replay)
- `/cam?host=<PEER_ID>&slot=1` — Mobile Camera Node (open from any phone browser)
- `/score?host=<PEER_ID>` — Dedicated Remote Scorer Node
- `/output` — Clean Output monitor view

## 2. Best 100% Free Setup to Avoid Internet Lag

1. **Same 5 GHz Wi‑Fi Router (Zero Mobile Data Between Cameras & Laptop)**:
   - Connect all phone cameras and the studio laptop to the same local 5 GHz Wi‑Fi router.
   - WebRTC sends camera feeds directly across your LAN without using internet bandwidth.
2. **Separate Upload Link for Live Streaming (Optional)**:
   - Keep laptop Wi‑Fi on the field router for cameras, and plug in Ethernet or a USB-tethered 4G/5G phone strictly for the outgoing YouTube/Facebook live upload.
3. **Eco Mode (Built-In, Free)**:
   - Enabled by default (`Eco Saver: ON` above the Multi-View Grid).
   - Off-air mobile cameras automatically throttle down to ~150 kbps / 2 fps (or `0 Data` pause mode) while the active `ON AIR` camera streams at full selected quality.
   - Each phone also shows a real-time red **ON AIR** tally light when live.
4. **Offline Local Signaling (Zero Internet Required for Cameras)**:
   - To connect cameras on a Wi‑Fi router with no internet, run the free PeerJS server on your laptop:
     ```bash
     npx peerjs --port 9000
     ```
   - Enter your laptop's LAN IP (e.g. `192.168.1.10`) and port `9000` inside **Replay & Audio → Local Wi-Fi PeerServer**. QR codes will automatically include it.

## 3. Deploy Frontend (Vercel / Static Host)

1. Push this repository to GitHub.
2. Import into Vercel.
3. Build Command: `npm run build`
4. Output Directory: `dist`
5. Ensure SPA rewrites route `/cam`, `/score`, and `/output` to `/index.html`.

## 4. Deploy Standalone WebSocket-to-RTMP Relay (Free Tier)

For OBS-free live streaming to YouTube Live or Facebook Live:

1. Deploy `rtmp-relay-server.js` to Render, Railway, or a VPS with **FFmpeg** installed.
2. Start Command:
   ```bash
   node rtmp-relay-server.js
   ```
3. Copy your public WebSocket URL (e.g. `wss://your-relay.onrender.com`).
4. In PitchCast Studio, click **Go Live**, select **YouTube Live** or **Facebook Live**, pick **480p Data Saver (1.5 Mbps)** or **720p (2.5 Mbps)**, paste your **Relay WebSocket URL** and **Stream Key**, then click **Start Live Stream**.

> Tip: If you don't need live RTMP forwarding, use the **Record** button beneath the Main Stage to save a Full HD `.webm` file directly to your device.
