import {
  ActiveBanner,
  BadmintonState,
  BroadcastSettings,
  CameraSlotInfo,
  CricketState,
  FootballState,
  Language,
  OverlayMode,
  SportMode,
  TournamentFixture,
} from '../types/broadcast';
import { calculatePointsTable } from './defaultState';
import { calcRunRate, formatOvers, formatTimer } from './i18n';
import { suggestPlayerOfTheMatch } from './scorecardExport';

export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1080;

export interface CompositorFrameInput {
  ctx: CanvasRenderingContext2D;
  activeVideo: HTMLVideoElement | null;
  prevVideo: HTMLVideoElement | null;
  fadeProgress: number; // 0..1 when transitioning
  transitionStyle?: 'cut' | 'fade' | 'wipe';
  replayVideo: HTMLVideoElement | null;
  replayActive: boolean;
  replayProgress: number; // 0..1
  sport: SportMode;
  language: Language;
  overlay: OverlayMode;
  overlayOpenedAt?: number;
  scoreboardShownAt?: number;
  scoreFlashAt?: number;
  cricket: CricketState;
  football: FootballState;
  badminton: BadmintonState;
  fixtures: TournamentFixture[];
  settings: BroadcastSettings;
  banner: ActiveBanner | null;
  activeSlotInfo: CameraSlotInfo;
  isLiveStreaming: boolean;
  sponsorImage: HTMLImageElement | null;
}

const FONT_DISPLAY = '"Barlow Condensed", "Noto Sans Bengali", sans-serif';
const FONT_BODY = '"DM Sans", "Noto Sans Bengali", sans-serif';
const FONT_MONO = '"JetBrains Mono", monospace';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawSlantedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  skew = 22
) {
  ctx.beginPath();
  ctx.moveTo(x + skew, y);
  ctx.lineTo(x + w + skew, y);
  ctx.lineTo(x + w - skew, y + h);
  ctx.lineTo(x - skew, y + h);
  ctx.closePath();
}

function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  alpha = 1
) {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return false;
  }
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const scale = Math.max(CANVAS_WIDTH / vw, CANVAS_HEIGHT / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = (CANVAS_WIDTH - dw) / 2;
  const dy = (CANVAS_HEIGHT - dh) / 2;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(video, dx, dy, dw, dh);
  ctx.restore();
  return true;
}

function drawBroadcastWipeBar(ctx: CanvasRenderingContext2D, progress: number, accent: string) {
  const p = easeOutCubic(progress);
  const sweepX = -320 + p * (CANVAS_WIDTH + 640);
  ctx.save();
  // Diagonal dark trailing wipe bar + crisp bright leading edge
  drawSlantedRect(ctx, sweepX - 160, -20, 170, CANVAS_HEIGHT + 40, 260);
  const grad = ctx.createLinearGradient(sweepX - 160, 0, sweepX + 30, 0);
  grad.addColorStop(0, 'rgba(14, 165, 233, 0)');
  grad.addColorStop(0.6, accent);
  grad.addColorStop(1, '#FFFFFF');
  ctx.globalAlpha = 0.85 * Math.sin(clamp01(progress) * Math.PI);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawStandbyBackground(
  ctx: CanvasRenderingContext2D,
  slotInfo: CameraSlotInfo,
  settings: BroadcastSettings,
  language: Language
) {
  const grad = ctx.createLinearGradient(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  grad.addColorStop(0, '#09101A');
  grad.addColorStop(0.5, '#0F1829');
  grad.addColorStop(1, '#060A10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.save();
  // Subtle ambient moving light beam across standby studio canvas
  const now = performance.now();
  const beamX = ((now * 0.09) % (CANVAS_WIDTH + 900)) - 450;
  const beam = ctx.createLinearGradient(beamX - 240, 0, beamX + 240, 0);
  beam.addColorStop(0, 'rgba(56, 189, 248, 0)');
  beam.addColorStop(0.5, 'rgba(56, 189, 248, 0.045)');
  beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle technical broadcast framing grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.lineWidth = 1.5;
  for (let x = 160; x < CANVAS_WIDTH; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_HEIGHT);
    ctx.stroke();
  }
  for (let y = 120; y < CANVAS_HEIGHT; y += 120) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_WIDTH, y);
    ctx.stroke();
  }

  // Safe-title corner ticks
  const m = 88;
  const tick = 38;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(m, m + tick); ctx.lineTo(m, m); ctx.lineTo(m + tick, m);
  ctx.moveTo(CANVAS_WIDTH - m - tick, m); ctx.lineTo(CANVAS_WIDTH - m, m); ctx.lineTo(CANVAS_WIDTH - m, m + tick);
  ctx.moveTo(m, CANVAS_HEIGHT - m - tick); ctx.lineTo(m, CANVAS_HEIGHT - m); ctx.lineTo(m + tick, CANVAS_HEIGHT - m);
  ctx.moveTo(CANVAS_WIDTH - m - tick, CANVAS_HEIGHT - m); ctx.lineTo(CANVAS_WIDTH - m, CANVAS_HEIGHT - m); ctx.lineTo(CANVAS_WIDTH - m, CANVAS_HEIGHT - m - tick);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 28px ${FONT_MONO}`;
  ctx.fillText(`CAM ${String(slotInfo.slot).padStart(2, '0')} · ${slotInfo.label}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 72);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 68px ${FONT_DISPLAY}`;
  ctx.fillText(settings.matchTitle || 'PitchCast Studio', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 26px ${FONT_BODY}`;
  const hint =
    language === 'bn'
      ? 'এই স্লটে কোনো ক্যামেরা যুক্ত নেই · মোবাইল কিউআর স্ক্যান করুন বা ওয়েবক্যাম চালু করুন'
      : 'No active camera feed on this slot · Scan Camera QR or attach Webcam / Screen';
  ctx.fillText(hint, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 68);

  if (settings.venue) {
    ctx.fillStyle = '#64748B';
    ctx.font = `500 22px ${FONT_BODY}`;
    ctx.fillText(settings.venue, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 118);
  }
  ctx.restore();
}

function drawSponsorAndLiveBadge(
  ctx: CanvasRenderingContext2D,
  settings: BroadcastSettings,
  isLiveStreaming: boolean,
  sponsorImage: HTMLImageElement | null,
  language: Language
) {
  if (isLiveStreaming) {
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.008);
    ctx.save();
    roundRectPath(ctx, 48, 36, 156, 50, 8);
    ctx.fillStyle = '#DC2626';
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${pulse})`;
    ctx.beginPath();
    ctx.arc(76, 61, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 24px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(language === 'bn' ? 'লাইভ' : 'ON AIR', 94, 62);
    ctx.restore();
  }

  if (settings.showSponsor && (settings.sponsorText || sponsorImage)) {
    ctx.save();
    ctx.font = `700 22px ${FONT_BODY}`;
    const boxW = sponsorImage ? 270 : Math.max(210, ctx.measureText(settings.sponsorText).width + 90);
    const x = CANVAS_WIDTH - boxW - 48;
    const y = 36;
    roundRectPath(ctx, x, y, boxW, 56, 8);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (sponsorImage && sponsorImage.complete && sponsorImage.naturalWidth > 0) {
      ctx.drawImage(sponsorImage, x + 14, y + 10, 36, 36);
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(settings.sponsorText.slice(0, 20), x + 62, y + 29);
    } else {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(x + 24, y + 28, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(settings.sponsorText.slice(0, 24), x + 42, y + 29);
    }
    ctx.restore();
  }
}

function drawCricketTicker(
  ctx: CanvasRenderingContext2D,
  c: CricketState,
  language: Language,
  entryProgress: number,
  scoreFlashProgress: number // 0..1 fading flash
) {
  const slideOffset = (1 - easeOutCubic(entryProgress)) * 160;
  const barX = 48;
  const barW = CANVAS_WIDTH - 96;
  const barH = 114;
  const barY = CANVAS_HEIGHT - barH - 36 + slideOffset;

  ctx.save();
  ctx.globalAlpha = clamp01(entryProgress * 1.3);

  // Subtle broadcast drop shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;

  roundRectPath(ctx, barX, barY, barW, barH, 12);
  ctx.fillStyle = 'rgba(8, 13, 24, 0.96)';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Top metallic hairline glow
  const topLineGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  topLineGrad.addColorStop(0, c.battingColor || '#0EA5E9');
  topLineGrad.addColorStop(0.5, 'rgba(248, 250, 252, 0.45)');
  topLineGrad.addColorStop(1, c.bowlingColor || '#E11D48');
  ctx.fillStyle = topLineGrad;
  ctx.fillRect(barX + 12, barY, barW - 24, 3);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, barX, barY, barW, barH, 12);
  ctx.stroke();

  roundRectPath(ctx, barX, barY, barW, barH, 12);
  ctx.clip();

  // Slanted team color wing on left
  ctx.fillStyle = c.battingColor || '#0EA5E9';
  ctx.beginPath();
  ctx.moveTo(barX, barY);
  ctx.lineTo(barX + 26, barY);
  ctx.lineTo(barX + 10, barY + barH);
  ctx.lineTo(barX, barY + barH);
  ctx.closePath();
  ctx.fill();

  // Main score compartment
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(barX + 18, barY, 444, barH);

  // Brief TV score-change flash pulse
  if (scoreFlashProgress > 0) {
    ctx.fillStyle = `rgba(56, 189, 248, ${scoreFlashProgress * 0.32})`;
    ctx.fillRect(barX + 18, barY, 224, barH);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `700 21px ${FONT_BODY}`;
  ctx.fillText(
    `${c.battingShort.toUpperCase()} vs ${c.bowlingShort.toUpperCase()} · INN ${c.innings}`,
    barX + 38,
    barY + 30
  );

  // Slight pop scale when score changes
  const scoreScale = 1 + scoreFlashProgress * 0.08;
  ctx.save();
  ctx.translate(barX + 115, barY + 76);
  ctx.scale(scoreScale, scoreScale);
  ctx.fillStyle = scoreFlashProgress > 0.35 ? '#FDE047' : '#FFFFFF';
  ctx.font = `800 58px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${c.runs}/${c.wickets}`, 0, 0);
  ctx.restore();

  const oversStr = formatOvers(c.legalBalls);
  const crrStr = calcRunRate(c.runs, c.legalBalls);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 28px ${FONT_MONO}`;
  ctx.fillText(`${oversStr}`, barX + 244, barY + 62);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 17px ${FONT_BODY}`;
  ctx.fillText(
    `${language === 'bn' ? 'ওভার' : 'OV'} (${c.maxOvers})`,
    barX + 244,
    barY + 90
  );

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 20px ${FONT_MONO}`;
  if (c.target && c.target > 0) {
    const needRuns = Math.max(c.target - c.runs, 0);
    const ballsLeft = Math.max(c.maxOvers * 6 - c.legalBalls, 0);
    const rrr =
      needRuns === 0
        ? '0.00'
        : ballsLeft > 0
          ? (needRuns / (ballsLeft / 6)).toFixed(2)
          : '—';
    ctx.fillText(`${language === 'bn' ? 'লক্ষ্য' : 'TGT'} ${c.target}`, barX + 338, barY + 42);
    ctx.fillStyle = '#FBBF24';
    ctx.font = `600 18px ${FONT_MONO}`;
    ctx.fillText(`RRR ${rrr}`, barX + 338, barY + 76);
  } else {
    ctx.fillText(`CRR ${crrStr}`, barX + 338, barY + 62);
  }

  // Divider
  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.fillRect(barX + 464, barY + 14, 2, barH - 28);

  // Batsmen section
  const striker = c.batsmen[c.strikerIndex];
  const nonStriker = c.batsmen[c.nonStrikerIndex];
  const drawBatterLine = (
    name: string,
    runs: number,
    balls: number,
    isStrike: boolean,
    y: number
  ) => {
    ctx.fillStyle = isStrike ? '#FACC15' : '#CBD5E1';
    ctx.font = `${isStrike ? 700 : 500} 25px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${isStrike ? '▸ ' : ''}${name.slice(0, 18)}`, barX + 492, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 26px ${FONT_MONO}`;
    ctx.fillText(`${runs}`, barX + 868, y);
    ctx.fillStyle = '#94A3B8';
    ctx.font = `500 20px ${FONT_MONO}`;
    ctx.fillText(`(${balls})`, barX + 932, y);
  };

  if (striker) drawBatterLine(striker.name, striker.runs, striker.balls, true, barY + 39);
  if (nonStriker) drawBatterLine(nonStriker.name, nonStriker.runs, nonStriker.balls, false, barY + 79);

  // Divider
  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.fillRect(barX + 960, barY + 14, 2, barH - 28);

  // Bowler section
  const bowler = c.bowlers[c.currentBowlerIndex];
  ctx.textAlign = 'left';
  if (bowler) {
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 24px ${FONT_BODY}`;
    ctx.fillText(bowler.name.slice(0, 18), barX + 988, barY + 38);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.fillText(
      `${bowler.wickets}-${bowler.runs} (${formatOvers(bowler.balls)})`,
      barX + 1255,
      barY + 38
    );
  }

  // This over balls
  const recentBalls = c.currentOverBalls.slice(-8);
  let bx = barX + 988;
  const by = barY + 80;
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 18px ${FONT_BODY}`;
  ctx.fillText(language === 'bn' ? 'ওভার:' : 'OVER:', bx, by);
  bx += language === 'bn' ? 68 : 74;

  recentBalls.forEach((ball, idx) => {
    let bg = '#1E293B';
    let fg = '#F1F5F9';
    if (ball === '4') { bg = '#0284C7'; fg = '#FFFFFF'; }
    else if (ball === '6') { bg = '#D97706'; fg = '#FFFFFF'; }
    else if (ball === 'W') { bg = '#DC2626'; fg = '#FFFFFF'; }
    else if (ball.startsWith('Wd') || ball.startsWith('Nb')) { bg = '#475569'; fg = '#FEF08A'; }

    const isNewest = idx === recentBalls.length - 1;
    const pop = isNewest ? 1 + scoreFlashProgress * 0.2 : 1;
    const pillW = Math.max(40, ball.length * 14 + 22);

    ctx.save();
    ctx.translate(bx + pillW / 2, by);
    ctx.scale(pop, pop);
    roundRectPath(ctx, -pillW / 2, -18, pillW, 36, 18);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(ball, 0, 1);
    ctx.restore();

    bx += pillW + 8;
  });

  // Slanted bowling accent wing on right
  ctx.fillStyle = c.bowlingColor || '#E11D48';
  ctx.beginPath();
  ctx.moveTo(barX + barW - 10, barY);
  ctx.lineTo(barX + barW, barY);
  ctx.lineTo(barX + barW, barY + barH);
  ctx.lineTo(barX + barW - 26, barY + barH);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawFootballBug(
  ctx: CanvasRenderingContext2D,
  f: FootballState,
  isLiveStreaming: boolean,
  entryProgress: number,
  scoreFlashProgress: number
) {
  const slideX = -(1 - easeOutCubic(entryProgress)) * 220;
  const x = 48 + slideX;
  const y = isLiveStreaming ? 104 : 40;
  const h = 68;

  ctx.save();
  ctx.globalAlpha = clamp01(entryProgress * 1.4);
  roundRectPath(ctx, x, y, 610, h, 8);
  ctx.fillStyle = 'rgba(9, 14, 24, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRectPath(ctx, x, y, 610, h, 8);
  ctx.clip();

  ctx.fillStyle = f.colorA || '#DC2626';
  ctx.fillRect(x, y, 12, h);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 34px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(f.shortA.toUpperCase(), x + 28, y + h / 2 + 1);

  ctx.fillStyle = scoreFlashProgress > 0 ? 'rgba(16, 185, 129, 0.45)' : '#1E293B';
  ctx.fillRect(x + 150, y, 130, h);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 40px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${f.goalsA} - ${f.goalsB}`, x + 215, y + h / 2 + 1);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 34px ${FONT_DISPLAY}`;
  ctx.textAlign = 'right';
  ctx.fillText(f.shortB.toUpperCase(), x + 402, y + h / 2 + 1);
  ctx.fillStyle = f.colorB || '#0284C7';
  ctx.fillRect(x + 418, y, 12, h);

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(x + 430, y, 180, h);
  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 30px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText(formatTimer(f.seconds), x + 520, y + 25);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 16px ${FONT_BODY}`;
  ctx.fillText(f.half.toUpperCase(), x + 520, y + 51);
  ctx.restore();
}

function drawBadmintonBug(
  ctx: CanvasRenderingContext2D,
  b: BadmintonState,
  isLiveStreaming: boolean,
  entryProgress: number,
  scoreFlashProgress: number
) {
  const slideX = -(1 - easeOutCubic(entryProgress)) * 220;
  const x = 48 + slideX;
  const y = isLiveStreaming ? 104 : 40;
  const setCount = b.bestOf;
  const w = 310 + setCount * 76 + 96;
  const h = 112;

  ctx.save();
  ctx.globalAlpha = clamp01(entryProgress * 1.4);
  roundRectPath(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(9, 14, 24, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRectPath(ctx, x, y, w, h, 8);
  ctx.clip();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.fillRect(x, y + h / 2, w, 1.5);

  const drawRow = (side: 'A' | 'B', name: string, color: string, rowY: number) => {
    const isServing = b.server === side;
    ctx.fillStyle = color;
    ctx.fillRect(x, rowY, 10, h / 2);

    if (isServing) {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(x + 28, rowY + h / 4, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 28px ${FONT_DISPLAY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 18), x + 46, rowY + h / 4 + 1);

    for (let i = 0; i < setCount; i++) {
      const sx = x + 310 + i * 76;
      const val = b.sets[i]?.[side === 'A' ? 0 : 1] ?? 0;
      const isActiveSet = i === b.currentSetIndex;
      if (isActiveSet) {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.24)';
        ctx.fillRect(sx, rowY, 72, h / 2);
      }
      ctx.fillStyle = isActiveSet ? '#FFFFFF' : '#94A3B8';
      ctx.font = `700 30px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(val), sx + 36, rowY + h / 4 + 1);
    }

    const curVal = b.sets[b.currentSetIndex]?.[side === 'A' ? 0 : 1] ?? 0;
    const px = x + 310 + setCount * 76;
    ctx.fillStyle = scoreFlashProgress > 0 && isServing ? 'rgba(250, 204, 21, 0.35)' : '#0F172A';
    ctx.fillRect(px, rowY, 96, h / 2);
    ctx.fillStyle = '#FACC15';
    ctx.font = `800 34px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(curVal), px + 48, rowY + h / 4 + 1);
  };

  drawRow('A', b.teamA, b.colorA, y);
  drawRow('B', b.teamB, b.colorB, y + h / 2);
  ctx.restore();
}

function drawAnimatedBanner(
  ctx: CanvasRenderingContext2D,
  banner: ActiveBanner,
  language: Language
) {
  const now = Date.now();
  const remaining = banner.expiresAt - now;
  if (remaining <= 0) return;

  const elapsed = now - (banner.createdAt || banner.expiresAt - 3800);
  const inT = easeOutBack(elapsed / 380);
  const outT = remaining < 360 ? easeInCubic(remaining / 360) : 1;

  const cx = CANVAS_WIDTH / 2;
  const baseY = CANVAS_HEIGHT - 295;
  const slideY = (1 - inT) * 70 + (1 - outT) * 90;
  const cy = baseY + slideY;
  const scale = (0.86 + 0.14 * inT) * (0.94 + 0.06 * outT);

  const w = 900;
  const h = 164;

  ctx.save();
  ctx.globalAlpha = clamp01(Math.min(elapsed / 180, outT));

  // Celebratory radial energy burst behind FOUR / SIX / GOAL / OUT
  if (
    banner.kind === 'four' ||
    banner.kind === 'six' ||
    banner.kind === 'goal' ||
    banner.kind === 'wicket'
  ) {
    const burstR = 460 + Math.sin(elapsed * 0.012) * 35;
    const radial = ctx.createRadialGradient(cx, cy, 40, cx, cy, burstR);
    radial.addColorStop(0, `${banner.accent}66`);
    radial.addColorStop(0.55, `${banner.accent}22`);
    radial.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radial;
    ctx.fillRect(cx - burstR, cy - burstR * 0.45, burstR * 2, burstR * 0.9);
  }

  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Outer angled broadcast glow plate
  drawSlantedRect(ctx, -w / 2 - 12, -h / 2 - 6, w + 24, h + 12, 34);
  ctx.fillStyle = `${banner.accent}44`;
  ctx.fill();

  // Main angled broadcast body plate
  drawSlantedRect(ctx, -w / 2, -h / 2, w, h, 32);
  const bgGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  bgGrad.addColorStop(0, '#090F1B');
  bgGrad.addColorStop(0.5, '#111C30');
  bgGrad.addColorStop(1, '#090F1B');
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = banner.accent;
  ctx.stroke();

  // Clip inner shine + accent bars
  drawSlantedRect(ctx, -w / 2, -h / 2, w, h, 32);
  ctx.clip();

  // Top & bottom crisp accent rails
  ctx.fillStyle = banner.accent;
  ctx.fillRect(-w / 2 - 40, -h / 2, w + 80, 12);
  ctx.fillRect(-w / 2 - 40, h / 2 - 8, w + 80, 8);

  // Side kinetic stripes
  ctx.fillStyle = `${banner.accent}CC`;
  drawSlantedRect(ctx, -w / 2 + 12, -h / 2, 24, h, 28);
  ctx.fill();
  drawSlantedRect(ctx, w / 2 - 36, -h / 2, 24, h, 28);
  ctx.fill();

  // Diagonal glossy light-sheen sweep repeating smoothly
  const sheenPhase = ((elapsed - 120) % 1600) / 800;
  if (sheenPhase >= 0 && sheenPhase <= 1.2) {
    const sx = -w / 2 - 180 + sheenPhase * (w + 360);
    drawSlantedRect(ctx, sx, -h / 2, 120, h, 50);
    const sheen = ctx.createLinearGradient(sx - 60, 0, sx + 120, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fill();
  }

  const title = language === 'bn' ? banner.titleBn : banner.titleEn;
  const subtitle = language === 'bn' ? banner.subtitleBn : banner.subtitleEn;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = `${banner.accent}99`;
  ctx.shadowBlur = 18;
  ctx.font = `800 84px ${FONT_DISPLAY}`;
  ctx.fillText(title, 0, -14);
  ctx.shadowColor = 'transparent';

  ctx.fillStyle = '#E2E8F0';
  ctx.font = `600 28px ${FONT_BODY}`;
  ctx.fillText(subtitle, 0, 44);
  ctx.restore();
}

function drawFullScreenOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: OverlayMode,
  overlayElapsedMs: number,
  cricket: CricketState,
  football: FootballState,
  fixtures: TournamentFixture[],
  settings: BroadcastSettings,
  language: Language,
  sport: SportMode
) {
  if (overlay === 'none') return;

  const panelT = easeOutCubic(overlayElapsedMs / 360);
  const cardX = 136;
  const cardY = 114 + (1 - panelT) * 56;
  const cardW = CANVAS_WIDTH - 272;
  const cardH = CANVAS_HEIGHT - 294;

  ctx.save();
  ctx.fillStyle = `rgba(4, 7, 12, ${0.65 * panelT})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.globalAlpha = panelT;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.fillStyle = 'rgba(10, 16, 28, 0.97)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.clip();

  // Animated header band wipe
  const headerW = cardW * easeOutCubic(overlayElapsedMs / 420);
  const hdrGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  hdrGrad.addColorStop(0, '#0F172A');
  hdrGrad.addColorStop(1, '#16243B');
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(cardX, cardY, cardW, 110);
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(cardX, cardY + 106, headerW, 4);

  let heading = '';
  if (overlay === 'batting') {
    heading = language === 'bn' ? 'ব্যাটিং ও বোলিং স্কোরকার্ড' : 'BATTING & BOWLING SCORECARD';
  } else if (overlay === 'summary') {
    heading = language === 'bn' ? 'ম্যাচের সারসংক্ষেপ' : 'MATCH SUMMARY';
  } else if (overlay === 'playingXI') {
    heading = language === 'bn' ? 'দুই দলের একাদশ ও ব্যাটিং ক্রম' : 'PLAYING XI & BATTING ORDER';
  } else if (overlay === 'pointsTable') {
    heading = language === 'bn' ? 'টুর্নামেন্ট পয়েন্ট টেবিল' : 'TOURNAMENT POINTS TABLE';
  } else if (overlay === 'fow') {
    heading = language === 'bn' ? 'উইকেট পতন ও পার্টনারশিপ' : 'FALL OF WICKETS & PARTNERSHIP';
  } else if (overlay === 'potm') {
    heading = language === 'bn' ? 'ম্যান অব দ্য ম্যাচ' : 'PLAYER OF THE MATCH';
  } else if (overlay === 'slate') {
    heading = settings.slateTitle || (language === 'bn' ? 'ম্যাচ শুরু হচ্ছে' : 'MATCH STARTS SOON');
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 44px ${FONT_DISPLAY}`;
  ctx.fillText(heading, cardX + 48, cardY + 46);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 22px ${FONT_BODY}`;
  ctx.fillText(`${settings.matchTitle} · ${settings.venue}`, cardX + 48, cardY + 84);

  const bodyY = cardY + 148;

  if (overlay === 'batting') {
    const headers = language === 'bn'
      ? ['ব্যাটার', 'অবস্থা', 'রান', 'বল', '৪/৬', 'স্ট্রা.রেট']
      : ['BATTER', 'STATUS', 'R', 'B', '4s/6s', 'SR'];
    const cols = [cardX + 48, cardX + 420, cardX + 760, cardX + 860, cardX + 960, cardX + 1090];

    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 22px ${FONT_BODY}`;
    headers.forEach((h, i) => ctx.fillText(h, cols[i], bodyY));
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(cardX + 48, bodyY + 24, cardW - 96, 2);

    const rows = cricket.batsmen.slice(0, 8);
    rows.forEach((bat, idx) => {
      const rt = easeOutCubic((overlayElapsedMs - 80 - idx * 45) / 280);
      const rx = (1 - rt) * -40;
      const ry = bodyY + 62 + idx * 58;
      ctx.save();
      ctx.globalAlpha = panelT * rt;
      ctx.translate(rx, 0);
      if (idx % 2 === 1) {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.48)';
        ctx.fillRect(cardX + 48, ry - 26, cardW - 96, 52);
      }
      const sr = bat.balls > 0 ? ((bat.runs / bat.balls) * 100).toFixed(1) : '0.0';
      const isActive = idx === cricket.strikerIndex || idx === cricket.nonStrikerIndex;
      ctx.fillStyle = isActive ? '#FACC15' : '#F8FAFC';
      ctx.font = `700 25px ${FONT_BODY}`;
      ctx.fillText(bat.name + (idx === cricket.strikerIndex ? ' *' : ''), cols[0], ry);

      ctx.fillStyle = bat.isOut ? '#F87171' : '#34D399';
      ctx.font = `500 22px ${FONT_BODY}`;
      ctx.fillText(bat.isOut ? bat.dismissal.slice(0, 22) : (language === 'bn' ? 'অপরাজিত' : 'Not Out'), cols[1], ry);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 26px ${FONT_MONO}`;
      ctx.fillText(String(bat.runs), cols[2], ry);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = `500 24px ${FONT_MONO}`;
      ctx.fillText(String(bat.balls), cols[3], ry);
      ctx.fillText(`${bat.fours}/${bat.sixes}`, cols[4], ry);
      ctx.fillText(sr, cols[5], ry);
      ctx.restore();
    });

    const bx = cardX + 1230;
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 22px ${FONT_BODY}`;
    ctx.fillText(language === 'bn' ? 'বোলিং' : 'BOWLERS', bx, bodyY);
    cricket.bowlers.slice(0, 6).forEach((bw, idx) => {
      const rt = easeOutCubic((overlayElapsedMs - 140 - idx * 55) / 280);
      const ry = bodyY + 62 + idx * 72;
      const econ = bw.balls > 0 ? (bw.runs / (bw.balls / 6)).toFixed(2) : '0.00';
      ctx.save();
      ctx.globalAlpha = panelT * rt;
      ctx.translate((1 - rt) * 35, 0);
      ctx.fillStyle = idx === cricket.currentBowlerIndex ? '#FACC15' : '#F8FAFC';
      ctx.font = `700 24px ${FONT_BODY}`;
      ctx.fillText(bw.name + (idx === cricket.currentBowlerIndex ? ' •' : ''), bx, ry);
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 20px ${FONT_MONO}`;
      ctx.fillText(
        `${formatOvers(bw.balls)} ov · M${bw.maidens} · ${bw.wickets}-${bw.runs} · ${econ}`,
        bx,
        ry + 30
      );
      ctx.restore();
    });
  } else if (overlay === 'summary') {
    if (sport === 'football') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `800 58px ${FONT_DISPLAY}`;
      ctx.fillText(`${football.teamA}  ${football.goalsA} - ${football.goalsB}  ${football.teamB}`, CANVAS_WIDTH / 2, bodyY + 90);
      ctx.fillStyle = '#38BDF8';
      ctx.font = `700 32px ${FONT_MONO}`;
      ctx.fillText(`${football.half} · ${formatTimer(football.seconds)}`, CANVAS_WIDTH / 2, bodyY + 150);

      ctx.textAlign = 'left';
      football.events.slice(0, 6).forEach((ev, idx) => {
        const rt = easeOutCubic((overlayElapsedMs - 120 - idx * 45) / 260);
        const ey = bodyY + 230 + idx * 52;
        ctx.save();
        ctx.globalAlpha = panelT * rt;
        ctx.fillStyle = '#CBD5E1';
        ctx.font = `600 26px ${FONT_BODY}`;
        ctx.fillText(`${ev.minute}' · ${ev.type.toUpperCase()} · ${ev.player}`, cardX + 120 + (1 - rt) * -30, ey);
        ctx.restore();
      });
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = cricket.battingColor;
      ctx.font = `700 34px ${FONT_BODY}`;
      ctx.fillText(cricket.battingTeam.toUpperCase(), CANVAS_WIDTH / 2, bodyY + 60);

      const popScale = 0.88 + 0.12 * easeOutBack(overlayElapsedMs / 400);
      ctx.save();
      ctx.translate(CANVAS_WIDTH / 2, bodyY + 170);
      ctx.scale(popScale, popScale);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 124px ${FONT_DISPLAY}`;
      ctx.fillText(`${cricket.runs}/${cricket.wickets}`, 0, 0);
      ctx.restore();

      ctx.fillStyle = '#38BDF8';
      ctx.font = `700 36px ${FONT_MONO}`;
      ctx.fillText(
        `${formatOvers(cricket.legalBalls)} / ${cricket.maxOvers} OV · CRR ${calcRunRate(cricket.runs, cricket.legalBalls)}`,
        CANVAS_WIDTH / 2,
        bodyY + 260
      );

      if (cricket.target) {
        ctx.fillStyle = '#FACC15';
        ctx.font = `700 32px ${FONT_BODY}`;
        const need = Math.max(cricket.target - cricket.runs, 0);
        const left = Math.max(cricket.maxOvers * 6 - cricket.legalBalls, 0);
        ctx.fillText(
          language === 'bn'
            ? `জয়ের জন্য প্রয়োজন ${need} রান (${left} বলে)`
            : `${cricket.battingTeam} need ${need} runs from ${left} balls`,
          CANVAS_WIDTH / 2,
          bodyY + 324
        );
      }

      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 24px ${FONT_MONO}`;
      ctx.fillText(
        `EXTRAS: Wd ${cricket.wides} · Nb ${cricket.noBalls} · Bye ${cricket.byes}`,
        CANVAS_WIDTH / 2,
        bodyY + 412
      );
    }
  } else if (overlay === 'playingXI') {
    const colA = cardX + 74;
    const colB = cardX + cardW / 2 + 56;

    ctx.fillStyle = cricket.battingColor;
    ctx.font = `800 34px ${FONT_DISPLAY}`;
    ctx.fillText(`${cricket.battingTeam.toUpperCase()} (${language === 'bn' ? 'ব্যাটিং ক্রম' : 'BATTING ORDER'})`, colA, bodyY + 6);

    ctx.fillStyle = cricket.bowlingColor;
    ctx.fillText(`${cricket.bowlingTeam.toUpperCase()} (${language === 'bn' ? 'বোলিং দল' : 'BOWLING XI'})`, colB, bodyY + 6);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(cardX + cardW / 2, bodyY, 2, cardH - 210);

    const outSet = new Set(
      cricket.batsmen.filter((b) => b.isOut).map((b) => b.name.trim().toLowerCase())
    );
    const battingSet = new Set(
      [
        cricket.batsmen[cricket.strikerIndex]?.name,
        cricket.batsmen[cricket.nonStrikerIndex]?.name,
      ]
        .filter(Boolean)
        .map((n) => n!.trim().toLowerCase())
    );
    const currentBowlerName = cricket.bowlers[cricket.currentBowlerIndex]?.name.trim().toLowerCase();

    for (let i = 0; i < 11; i++) {
      const rt = easeOutCubic((overlayElapsedMs - 60 - i * 32) / 260);
      const py = bodyY + 58 + i * 44;
      const pA = cricket.playingXIA[i] || '—';
      const pB = cricket.playingXIB[i] || '—';
      const keyA = pA.trim().toLowerCase();
      const keyB = pB.trim().toLowerCase();

      ctx.save();
      ctx.globalAlpha = panelT * rt;

      // Left team batting order + status badge
      ctx.fillStyle = '#64748B';
      ctx.font = `700 22px ${FONT_MONO}`;
      ctx.fillText(`${String(i + 1).padStart(2, '0')}`, colA + (1 - rt) * -28, py);

      const isBattingA = battingSet.has(keyA);
      const isOutA = outSet.has(keyA);
      ctx.fillStyle = isBattingA ? '#FACC15' : isOutA ? '#64748B' : '#F8FAFC';
      ctx.font = `${isBattingA ? 700 : 600} 25px ${FONT_BODY}`;
      ctx.fillText(pA, colA + 48 + (1 - rt) * -28, py);

      if (isBattingA) {
        ctx.fillStyle = '#FACC15';
        ctx.font = `700 17px ${FONT_MONO}`;
        ctx.fillText(language === 'bn' ? 'ব্যাটিং' : 'BATTING', colA + 470, py);
      } else if (isOutA) {
        ctx.fillStyle = '#F87171';
        ctx.font = `700 17px ${FONT_MONO}`;
        ctx.fillText(language === 'bn' ? 'আউট' : 'OUT', colA + 470, py);
      }

      // Right team squad + active bowler highlight
      ctx.fillStyle = '#64748B';
      ctx.font = `700 22px ${FONT_MONO}`;
      ctx.fillText(`${String(i + 1).padStart(2, '0')}`, colB + (1 - rt) * 28, py);
      const isBowlingNow = keyB === currentBowlerName;
      ctx.fillStyle = isBowlingNow ? '#38BDF8' : '#F8FAFC';
      ctx.font = `${isBowlingNow ? 700 : 600} 25px ${FONT_BODY}`;
      ctx.fillText(pB, colB + 48 + (1 - rt) * 28, py);
      if (isBowlingNow) {
        ctx.fillStyle = '#38BDF8';
        ctx.font = `700 17px ${FONT_MONO}`;
        ctx.fillText(language === 'bn' ? 'বোলিং' : 'BOWLING', colB + 470, py);
      }
      ctx.restore();
    }
  } else if (overlay === 'pointsTable') {
    const rows = calculatePointsTable(fixtures);
    const cols = [cardX + 60, cardX + 740, cardX + 900, cardX + 1060, cardX + 1220, cardX + 1380];
    const headers = language === 'bn'
      ? ['দল', 'ম্যাচ', 'জয়', 'হার', 'পয়েন্ট', 'নেট রান রেট']
      : ['TEAM', 'M', 'W', 'L', 'PTS', 'NRR'];

    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 24px ${FONT_BODY}`;
    headers.forEach((h, i) => ctx.fillText(h, cols[i], bodyY + 10));
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(cardX + 60, bodyY + 38, cardW - 120, 2);

    rows.slice(0, 8).forEach((row, idx) => {
      const rt = easeOutCubic((overlayElapsedMs - 80 - idx * 45) / 280);
      const ry = bodyY + 86 + idx * 62;
      ctx.save();
      ctx.globalAlpha = panelT * rt;
      ctx.translate((1 - rt) * -32, 0);
      if (idx % 2 === 1) {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.45)';
        ctx.fillRect(cardX + 60, ry - 28, cardW - 120, 56);
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 28px ${FONT_BODY}`;
      ctx.fillText(`${idx + 1}. ${row.team}`, cols[0], ry);
      ctx.font = `600 26px ${FONT_MONO}`;
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(String(row.matches), cols[1], ry);
      ctx.fillStyle = '#34D399';
      ctx.fillText(String(row.won), cols[2], ry);
      ctx.fillStyle = '#F87171';
      ctx.fillText(String(row.lost), cols[3], ry);
      ctx.fillStyle = '#FACC15';
      ctx.font = `800 28px ${FONT_MONO}`;
      ctx.fillText(String(row.points), cols[4], ry);
      ctx.fillStyle = row.nrr >= 0 ? '#38BDF8' : '#FB7185';
      ctx.fillText(`${row.nrr >= 0 ? '+' : ''}${row.nrr.toFixed(3)}`, cols[5], ry);
      ctx.restore();
    });
  } else if (overlay === 'fow') {
    // Live Partnership banner
    roundRectPath(ctx, cardX + 48, bodyY - 8, cardW - 96, 86, 14);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const pRuns = cricket.partnershipRuns ?? 0;
    const pBalls = cricket.partnershipBalls ?? 0;
    const sName = cricket.batsmen[cricket.strikerIndex]?.name || '—';
    const nsName = cricket.batsmen[cricket.nonStrikerIndex]?.name || '—';

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 22px ${FONT_BODY}`;
    ctx.fillText(language === 'bn' ? 'বর্তমান পার্টনারশিপ' : 'CURRENT PARTNERSHIP', cardX + 80, bodyY + 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 28px ${FONT_BODY}`;
    ctx.fillText(`${sName}  &  ${nsName}`, cardX + 80, bodyY + 54);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FACC15';
    ctx.font = `800 42px ${FONT_MONO}`;
    ctx.fillText(`${pRuns} (${pBalls})`, cardX + cardW - 80, bodyY + 36);

    const fowList = cricket.fallOfWickets ?? [];
    if (fowList.length === 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 30px ${FONT_BODY}`;
      ctx.fillText(
        language === 'bn' ? 'এখনও কোনো উইকেট পড়েনি' : 'No wickets fallen yet',
        CANVAS_WIDTH / 2,
        bodyY + 260
      );
    } else {
      fowList.slice(0, 10).forEach((f, idx) => {
        const col = idx < 5 ? 0 : 1;
        const row = idx % 5;
        const fx = cardX + 48 + col * ((cardW - 120) / 2 + 24);
        const fy = bodyY + 128 + row * 82;
        const fw = (cardW - 120) / 2;
        const rt = easeOutCubic((overlayElapsedMs - 90 - idx * 45) / 280);
        ctx.save();
        ctx.globalAlpha = panelT * rt;
        roundRectPath(ctx, fx, fy, fw, 68, 12);
        ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#EF4444';
        ctx.font = `800 26px ${FONT_MONO}`;
        ctx.fillText(`${f.wicketNumber}-${f.runs}`, fx + 22, fy + 34);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 23px ${FONT_BODY}`;
        ctx.fillText(`${f.batterName}`, fx + 150, fy + 24);
        ctx.fillStyle = '#94A3B8';
        ctx.font = `500 18px ${FONT_BODY}`;
        ctx.fillText(`b ${f.bowlerName} · ${f.overText} ov`, fx + 150, fy + 50);
        ctx.restore();
      });
    }
  } else if (overlay === 'potm') {
    const suggested = suggestPlayerOfTheMatch(cricket);
    const displayName = settings.potmName.trim() || suggested.name;
    const displayStats = settings.potmName.trim()
      ? settings.tossText || `${cricket.battingTeam} vs ${cricket.bowlingTeam}`
      : suggested.statLine || `${cricket.runs}/${cricket.wickets}`;

    const pop = easeOutBack(Math.min(1, overlayElapsedMs / 520));
    ctx.save();
    ctx.translate(CANVAS_WIDTH / 2, cardY + cardH / 2 + 30);
    ctx.scale(0.88 + pop * 0.12, 0.88 + pop * 0.12);
    ctx.textAlign = 'center';

    roundRectPath(ctx, -460, -140, 920, 300, 28);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#FBBF24';
    ctx.font = `800 28px ${FONT_DISPLAY}`;
    ctx.fillText(
      language === 'bn' ? '★ সেরা পারফর্মার ★' : '★ MATCH STANDOUT ★',
      0,
      -76
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 66px ${FONT_DISPLAY}`;
    ctx.fillText(displayName.toUpperCase(), 0, 8);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 32px ${FONT_MONO}`;
    ctx.fillText(displayStats, 0, 84);
    ctx.restore();
  } else if (overlay === 'slate') {
    ctx.textAlign = 'center';
    const remainingSec = settings.countdownTargetMs
      ? Math.max(0, Math.ceil((settings.countdownTargetMs - Date.now()) / 1000))
      : null;

    ctx.fillStyle = '#38BDF8';
    ctx.font = `700 34px ${FONT_DISPLAY}`;
    ctx.fillText(
      `${cricket.battingTeam}   VS   ${cricket.bowlingTeam}`,
      CANVAS_WIDTH / 2,
      bodyY + 80
    );

    if (remainingSec !== null && remainingSec > 0) {
      const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
      const ss = String(remainingSec % 60).padStart(2, '0');
      roundRectPath(ctx, CANVAS_WIDTH / 2 - 220, bodyY + 135, 440, 150, 24);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.18)';
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 96px ${FONT_MONO}`;
      ctx.fillText(`${mm}:${ss}`, CANVAS_WIDTH / 2, bodyY + 212);
    } else {
      ctx.fillStyle = '#FBBF24';
      ctx.font = `800 64px ${FONT_DISPLAY}`;
      ctx.fillText(
        settings.slateTitle || (language === 'bn' ? 'বিরতি চলছে' : 'STAND BY'),
        CANVAS_WIDTH / 2,
        bodyY + 210
      );
    }

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `600 30px ${FONT_BODY}`;
    ctx.fillText(
      settings.slateSubtitle || (language === 'bn' ? 'শীঘ্রই লাইভ শুরু হবে' : 'Coverage resumes shortly'),
      CANVAS_WIDTH / 2,
      bodyY + 350
    );
    if (settings.tossText) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = `500 24px ${FONT_BODY}`;
      ctx.fillText(settings.tossText, CANVAS_WIDTH / 2, bodyY + 410);
    }
  }

  ctx.restore();
}

function drawScrollingTicker(
  ctx: CanvasRenderingContext2D,
  text: string,
  accent: string,
  nowMs: number
) {
  const clean = text.trim();
  if (!clean) return;
  const barH = 40;
  const y = CANVAS_HEIGHT - barH;
  ctx.save();
  ctx.fillStyle = 'rgba(7, 11, 20, 0.94)';
  ctx.fillRect(0, y, CANVAS_WIDTH, barH);
  ctx.fillStyle = accent || '#0EA5E9';
  ctx.fillRect(0, y, CANVAS_WIDTH, 3);

  ctx.font = `700 22px ${FONT_BODY}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F8FAFC';
  const joined = `${clean}     •     ${clean}     •     `;
  const textW = Math.max(400, ctx.measureText(joined).width / 2);
  const offset = ((nowMs * 0.11) % textW);
  ctx.fillText(joined, CANVAS_WIDTH * 0.1 - offset, y + barH / 2 + 1);
  ctx.fillText(joined, CANVAS_WIDTH * 0.1 - offset + textW, y + barH / 2 + 1);

  // Crisp left LIVE tag masking scroll start
  ctx.fillStyle = '#DC2626';
  ctx.fillRect(0, y, 128, barH);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = `800 20px ${FONT_DISPLAY}`;
  ctx.fillText('NEWS', 64, y + barH / 2 + 1);
  ctx.restore();
}

function drawReplayOverlay(
  ctx: CanvasRenderingContext2D,
  progress: number,
  language: Language,
  durationSec: number
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.78)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, CANVAS_WIDTH - 10, CANVAS_HEIGHT - 10);

  const badgeW = language === 'bn' ? 350 : 370;
  const x = (CANVAS_WIDTH - badgeW) / 2;
  const y = 38;
  drawSlantedRect(ctx, x, y, badgeW, 60, 18);
  ctx.fillStyle = 'rgba(217, 119, 6, 0.96)';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 30px ${FONT_DISPLAY}`;
  const lenLabel =
    durationSec >= 60
      ? language === 'bn'
        ? `${durationSec / 60} মিঃ`
        : `${durationSec / 60}m`
      : language === 'bn'
      ? `${durationSec} সেঃ`
      : `${durationSec}s`;
  ctx.fillText(
    language === 'bn' ? `রিপ্লে · শেষ ${lenLabel}` : `REPLAY · LAST ${lenLabel}`,
    CANVAS_WIDTH / 2,
    y + 30
  );

  ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.fillRect(0, CANVAS_HEIGHT - 10, CANVAS_WIDTH, 10);
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, CANVAS_HEIGHT - 10, CANVAS_WIDTH * clamp01(progress), 10);
  ctx.restore();
}

export function renderBroadcastFrame(input: CompositorFrameInput) {
  const { ctx } = input;
  const now = performance.now();
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  if (input.replayActive && input.replayVideo) {
    const drew = drawVideoCover(ctx, input.replayVideo, 1);
    if (!drew) {
      drawStandbyBackground(ctx, input.activeSlotInfo, input.settings, input.language);
    }
    drawReplayOverlay(
      ctx,
      input.replayProgress,
      input.language,
      input.settings.replayDurationSec
    );
    // TV broadcast stinger sweep when replay enters
    if (input.replayProgress < 0.06) {
      drawBroadcastWipeBar(
        ctx,
        clamp01(input.replayProgress / 0.06),
        '#F59E0B'
      );
    }
  } else {
    let drewAny = false;
    const style = input.transitionStyle || input.settings.transitionStyle;
    if (input.prevVideo && input.fadeProgress < 1) {
      if (style === 'wipe') {
        drewAny = drawVideoCover(ctx, input.prevVideo, 1);
        if (input.activeVideo) {
          ctx.save();
          const cutX = input.fadeProgress * (CANVAS_WIDTH + 320) - 160;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(cutX + 180, 0);
          ctx.lineTo(cutX - 180, CANVAS_HEIGHT);
          ctx.lineTo(0, CANVAS_HEIGHT);
          ctx.closePath();
          ctx.clip();
          const nextDrew = drawVideoCover(ctx, input.activeVideo, 1);
          drewAny = drewAny || nextDrew;
          ctx.restore();
        }
        drawBroadcastWipeBar(ctx, input.fadeProgress, input.cricket.battingColor || '#0EA5E9');
      } else {
        drewAny = drawVideoCover(ctx, input.prevVideo, 1);
        if (input.activeVideo) {
          const nextDrew = drawVideoCover(ctx, input.activeVideo, input.fadeProgress);
          drewAny = drewAny || nextDrew;
        }
      }
    } else if (input.activeVideo) {
      drewAny = drawVideoCover(ctx, input.activeVideo, 1);
    }
    if (!drewAny) {
      drawStandbyBackground(ctx, input.activeSlotInfo, input.settings, input.language);
    }
  }

  // Measured bottom gradient scrim for broadcast legibility
  if (input.settings.showScoreboard) {
    const scrim = ctx.createLinearGradient(0, CANVAS_HEIGHT - 220, 0, CANVAS_HEIGHT);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, CANVAS_HEIGHT - 220, CANVAS_WIDTH, 220);
  }

  drawSponsorAndLiveBadge(
    ctx,
    input.settings,
    input.isLiveStreaming,
    input.sponsorImage,
    input.language
  );

  // Full-screen overlay card with staggered row animations
  if (input.overlay !== 'none') {
    const elapsed = input.overlayOpenedAt ? Math.max(0, now - input.overlayOpenedAt) : 1000;
    drawFullScreenOverlay(
      ctx,
      input.overlay,
      elapsed,
      input.cricket,
      input.football,
      input.fixtures,
      input.settings,
      input.language,
      input.sport
    );
  }

  // Animated TV Scoreboard Ticker / Bug
  if (input.settings.showScoreboard) {
    const tickerEntry = input.scoreboardShownAt
      ? clamp01((now - input.scoreboardShownAt) / 360)
      : 1;
    const flashProg = input.scoreFlashAt
      ? clamp01(1 - (now - input.scoreFlashAt) / 650)
      : 0;

    if (input.sport === 'cricket') {
      drawCricketTicker(ctx, input.cricket, input.language, tickerEntry, flashProg);
    } else if (input.sport === 'football') {
      drawFootballBug(ctx, input.football, input.isLiveStreaming, tickerEntry, flashProg);
    } else {
      drawBadmintonBug(ctx, input.badminton, input.isLiveStreaming, tickerEntry, flashProg);
    }
  }

  // Scrolling News / Sponsor Ticker Bar
  if (input.settings.showTicker && input.settings.tickerText.trim()) {
    drawScrollingTicker(
      ctx,
      input.settings.tickerText,
      input.cricket.battingColor || '#0EA5E9',
      now
    );
  }

  // Kinetic Event Banner (FOUR!, SIX!, OUT!, GOAL!)
  if (input.banner && input.banner.expiresAt > Date.now()) {
    drawAnimatedBanner(ctx, input.banner, input.language);
  }
}
