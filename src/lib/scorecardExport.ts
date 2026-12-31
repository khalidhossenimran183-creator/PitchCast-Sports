import {
  BadmintonState,
  BroadcastSettings,
  CricketState,
  FootballState,
  Language,
  SportMode,
} from '../types/broadcast';
import { calcRunRate, formatOvers, formatTimer } from './i18n';

function roundBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function suggestPlayerOfTheMatch(cricket: CricketState): {
  name: string;
  statLine: string;
} {
  let bestName = '';
  let bestScore = -1;
  let bestStat = '';

  const scores = new Map<string, { score: number; bat: string; bowl: string }>();
  for (const b of cricket.batsmen) {
    if (b.runs === 0 && b.balls === 0) continue;
    const pts = b.runs + b.sixes * 2 + b.fours;
    const prev = scores.get(b.name) ?? { score: 0, bat: '', bowl: '' };
    prev.score += pts;
    prev.bat = `${b.runs}(${b.balls})`;
    scores.set(b.name, prev);
  }
  for (const bw of cricket.bowlers) {
    if (bw.balls === 0 && bw.wickets === 0) continue;
    const pts = bw.wickets * 25 + bw.maidens * 10;
    const prev = scores.get(bw.name) ?? { score: 0, bat: '', bowl: '' };
    prev.score += pts;
    prev.bowl = `${bw.wickets}/${bw.runs} (${formatOvers(bw.balls)})`;
    scores.set(bw.name, prev);
  }

  for (const [name, info] of scores.entries()) {
    if (info.score > bestScore) {
      bestScore = info.score;
      bestName = name;
      bestStat = [info.bat, info.bowl].filter(Boolean).join('  ·  ');
    }
  }

  if (!bestName) {
    const first = cricket.batsmen[0];
    return {
      name: first?.name || 'TBD',
      statLine: first ? `${first.runs} (${first.balls})` : '',
    };
  }
  return { name: bestName, statLine: bestStat };
}

export interface ExportCardInput {
  sport: SportMode;
  language: Language;
  cricket: CricketState;
  football: FootballState;
  badminton: BadmintonState;
  settings: BroadcastSettings;
}

export async function exportScorecardPng(input: ExportCardInput): Promise<'shared' | 'downloaded'> {
  const { sport, language, cricket, football, badminton, settings } = input;
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const F_DISP = '"Barlow Condensed", "Noto Sans Bengali", sans-serif';
  const F_BODY = '"DM Sans", "Noto Sans Bengali", sans-serif';
  const F_MONO = '"JetBrains Mono", monospace';

  // Rich broadcast dark stadium gradient background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#091122');
  bg.addColorStop(0.5, '#0F1B33');
  bg.addColorStop(1, '#070C16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent glow
  const glow = ctx.createRadialGradient(W / 2, 120, 40, W / 2, 120, 620);
  glow.addColorStop(0, 'rgba(14, 165, 233, 0.25)');
  glow.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, 620);

  // Top Header Strip
  ctx.fillStyle = '#0EA5E9';
  ctx.fillRect(0, 0, W, 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#38BDF8';
  ctx.font = `700 26px ${F_BODY}`;
  ctx.fillText(settings.matchTitle.toUpperCase(), W / 2, 68);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 22px ${F_BODY}`;
  ctx.fillText(
    settings.tossText ? `${settings.venue}  ·  ${settings.tossText}` : settings.venue,
    W / 2,
    108
  );

  // Main Score Card Box
  roundBox(ctx, 56, 150, W - 112, 230, 26);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (sport === 'cricket') {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 54px ${F_DISP}`;
    ctx.fillText(`${cricket.battingTeam}  vs  ${cricket.bowlingTeam}`, W / 2, 206);

    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 96px ${F_MONO}`;
    ctx.fillText(`${cricket.runs}/${cricket.wickets}`, W / 2, 290);

    const crr = calcRunRate(cricket.runs, cricket.legalBalls);
    const metaParts = [
      `Overs ${formatOvers(cricket.legalBalls)}/${cricket.maxOvers}`,
      `CRR ${crr}`,
    ];
    if (cricket.target !== null) {
      metaParts.push(`Target ${cricket.target}`);
    }
    ctx.fillStyle = '#FBBF24';
    ctx.font = `700 26px ${F_BODY}`;
    ctx.fillText(metaParts.join('   ·   '), W / 2, 348);

    // Batting Section
    roundBox(ctx, 56, 412, W - 112, 390, 20);
    ctx.fillStyle = 'rgba(11, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 28px ${F_DISP}`;
    ctx.fillText(language === 'bn' ? 'ব্যাটিং তালিকা' : 'BATTING', 86, 452);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 20px ${F_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText('R', 690, 452);
    ctx.fillText('B', 765, 452);
    ctx.fillText('4s', 835, 452);
    ctx.fillText('6s', 900, 452);
    ctx.fillText('SR', 990, 452);

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.beginPath();
    ctx.moveTo(80, 476);
    ctx.lineTo(W - 80, 476);
    ctx.stroke();

    const batters = cricket.batsmen.slice(0, 7);
    batters.forEach((b, i) => {
      const y = 514 + i * 42;
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(0) : '0';
      ctx.textAlign = 'left';
      ctx.fillStyle = b.isOut ? '#CBD5E1' : '#FFFFFF';
      ctx.font = `600 23px ${F_BODY}`;
      ctx.fillText(b.isOut ? b.name : `${b.name}*`, 86, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 23px ${F_MONO}`;
      ctx.fillText(String(b.runs), 690, y);
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(String(b.balls), 765, y);
      ctx.fillText(String(b.fours), 835, y);
      ctx.fillText(String(b.sixes), 900, y);
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(sr, 990, y);
    });

    // Bowling Section
    roundBox(ctx, 56, 826, W - 112, 260, 20);
    ctx.fillStyle = 'rgba(11, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F59E0B';
    ctx.font = `800 28px ${F_DISP}`;
    ctx.fillText(language === 'bn' ? 'বোলিং তালিকা' : 'BOWLING', 86, 864);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `600 20px ${F_MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText('O', 690, 864);
    ctx.fillText('M', 765, 864);
    ctx.fillText('R', 835, 864);
    ctx.fillText('W', 900, 864);
    ctx.fillText('ECON', 990, 864);

    const bowlers = cricket.bowlers.slice(0, 4);
    bowlers.forEach((bw, i) => {
      const y = 918 + i * 40;
      const econ = bw.balls > 0 ? ((bw.runs / bw.balls) * 6).toFixed(2) : '0.00';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 23px ${F_BODY}`;
      ctx.fillText(bw.name, 86, y);

      ctx.textAlign = 'right';
      ctx.font = `700 23px ${F_MONO}`;
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(formatOvers(bw.balls), 690, y);
      ctx.fillText(String(bw.maidens), 765, y);
      ctx.fillText(String(bw.runs), 835, y);
      ctx.fillStyle = '#FBBF24';
      ctx.fillText(String(bw.wickets), 900, y);
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(econ, 990, y);
    });

    // FOW & POTM Footer Card
    roundBox(ctx, 56, 1110, W - 112, 130, 20);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.stroke();

    const potm = suggestPlayerOfTheMatch(cricket);
    const potmLabel = settings.potmName.trim() || potm.name;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FBBF24';
    ctx.font = `700 20px ${F_DISP}`;
    ctx.fillText(
      language === 'bn' ? 'সেরা খেলোয়াড় (POTM)' : 'PLAYER OF THE MATCH',
      86,
      1148
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 32px ${F_BODY}`;
    ctx.fillText(potmLabel, 86, 1192);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#CBD5E1';
    ctx.font = `600 20px ${F_MONO}`;
    const fowText =
      cricket.fallOfWickets.length > 0
        ? `FOW: ${cricket.fallOfWickets
            .slice(-3)
            .map((f) => `${f.wicketNumber}-${f.runs}`)
            .join(', ')}`
        : `P'ship: ${cricket.partnershipRuns} (${cricket.partnershipBalls})`;
    ctx.fillText(fowText, W - 86, 1166);
    if (potm.statLine && !settings.potmName.trim()) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillText(potm.statLine, W - 86, 1200);
    }
  } else if (sport === 'football') {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 54px ${F_DISP}`;
    ctx.fillText(`${football.teamA}  vs  ${football.teamB}`, W / 2, 206);
    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 104px ${F_MONO}`;
    ctx.fillText(`${football.goalsA}  -  ${football.goalsB}`, W / 2, 294);
    ctx.fillStyle = '#FBBF24';
    ctx.font = `700 26px ${F_BODY}`;
    ctx.fillText(`${football.half}  ·  ${formatTimer(football.seconds)}`, W / 2, 348);

    roundBox(ctx, 56, 430, W - 112, 740, 20);
    ctx.fillStyle = 'rgba(11, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 30px ${F_DISP}`;
    ctx.fillText(language === 'bn' ? 'ম্যাচ ইভেন্টস' : 'MATCH EVENTS', 90, 480);

    football.events.slice(-10).forEach((ev, idx) => {
      const y = 540 + idx * 58;
      ctx.fillStyle = ev.type === 'goal' ? '#34D399' : ev.type === 'red' ? '#F87171' : '#FBBF24';
      ctx.font = `700 26px ${F_MONO}`;
      ctx.fillText(`${ev.minute}'`, 90, y);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 26px ${F_BODY}`;
      const teamName = ev.team === 'A' ? football.shortA : football.shortB;
      ctx.fillText(`${ev.type.toUpperCase()}  ·  ${ev.player} (${teamName})`, 170, y);
    });
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 54px ${F_DISP}`;
    ctx.fillText(`${badminton.teamA}  vs  ${badminton.teamB}`, W / 2, 206);
    const cur = badminton.sets[badminton.currentSetIndex] || [0, 0];
    ctx.fillStyle = '#38BDF8';
    ctx.font = `800 104px ${F_MONO}`;
    ctx.fillText(`${cur[0]}  -  ${cur[1]}`, W / 2, 294);
    ctx.fillStyle = '#FBBF24';
    ctx.font = `700 26px ${F_BODY}`;
    ctx.fillText(`Set ${badminton.currentSetIndex + 1} · Best of ${badminton.bestOf}`, W / 2, 348);

    roundBox(ctx, 56, 440, W - 112, 460, 20);
    ctx.fillStyle = 'rgba(11, 17, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.stroke();

    badminton.sets.slice(0, badminton.bestOf).forEach((s, idx) => {
      const y = 550 + idx * 96;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 26px ${F_DISP}`;
      ctx.fillText(`SET ${idx + 1}`, W / 2, y - 28);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 44px ${F_MONO}`;
      ctx.fillText(`${s[0]}  -  ${s[1]}`, W / 2, y + 16);
    });
  }

  // Footer Sponsor Branding
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = `600 22px ${F_BODY}`;
  ctx.fillText(
    `${settings.sponsorText || 'PitchCast Studio'}  ·  LIVE BROADCAST SCORECARD`,
    W / 2,
    H - 52
  );

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not generate scorecard image');

  const fileName = `scorecard-${sport}-${Date.now()}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: settings.matchTitle,
        files: [file],
      });
      return 'shared';
    } catch {
      // User dismissed share sheet — fall through to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
