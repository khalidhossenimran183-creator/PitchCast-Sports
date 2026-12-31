import {
  BadmintonState,
  BroadcastSettings,
  CameraSlotInfo,
  CricketState,
  FootballState,
  PointsTableRow,
  TournamentFixture,
} from '../types/broadcast';

export const DEFAULT_CAMERA_LABELS: string[] = [
  'Main Pitch Cam',
  'Bowler End Cam',
  'Boundary Left',
  'Boundary Right',
  'Square Leg Cam',
  'Dugout Cam',
  'Crowd Wide',
  'Commentary Cam',
  'Scoreboard Cam',
  'Drone / Sky Cam',
];

export function createDefaultCameraSlots(): CameraSlotInfo[] {
  return DEFAULT_CAMERA_LABELS.map((label, idx) => ({
    slot: idx + 1,
    label,
    sourceType: 'empty',
    connected: false,
    peerId: null,
    muted: true,
    width: 0,
    height: 0,
  }));
}

export const INITIAL_CRICKET: CricketState = {
  battingTeam: 'Dhaka Strikers',
  battingShort: 'DHK',
  battingColor: '#0EA5E9',
  bowlingTeam: 'Chattogram Kings',
  bowlingShort: 'CTG',
  bowlingColor: '#E11D48',
  innings: 1,
  maxOvers: 20,
  target: null,
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  wides: 0,
  noBalls: 0,
  byes: 0,
  currentOverBalls: [],
  batsmen: [
    { id: 'bat-1', name: 'Tamim Rahman (C)', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
    { id: 'bat-2', name: 'Litton Das (WK)', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
    { id: 'bat-3', name: 'Shakib Hasan', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
    { id: 'bat-4', name: 'Mushfiq Rahim', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
    { id: 'bat-5', name: 'Mahmudullah', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
    { id: 'bat-6', name: 'Towhid Hridoy', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
  ],
  strikerIndex: 0,
  nonStrikerIndex: 1,
  bowlers: [
    { id: 'bwl-1', name: 'Taskin Ahmed', balls: 0, maidens: 0, runs: 0, wickets: 0 },
    { id: 'bwl-2', name: 'Mustafizur R.', balls: 0, maidens: 0, runs: 0, wickets: 0 },
    { id: 'bwl-3', name: 'Shoriful Islam', balls: 0, maidens: 0, runs: 0, wickets: 0 },
    { id: 'bwl-4', name: 'Mehidy Miraz', balls: 0, maidens: 0, runs: 0, wickets: 0 },
  ],
  currentBowlerIndex: 0,
  playingXIA: [
    'Tamim Rahman (C)',
    'Litton Das (WK)',
    'Shakib Hasan',
    'Mushfiq Rahim',
    'Mahmudullah',
    'Towhid Hridoy',
    'Afif Hossain',
    'Tanzim Sakib',
    'Hasan Mahmud',
    'Rishad Hossain',
    'Nahid Rana',
  ],
  playingXIB: [
    'Najmul Shanto (C)',
    'Tanzid Tamim',
    'Soumya Sarkar',
    'Zakir Hasan',
    'Shamim Hossain',
    'Mahedi Hasan',
    'Mehidy Miraz',
    'Taskin Ahmed',
    'Mustafizur R.',
    'Shoriful Islam',
    'Nasum Ahmed',
  ],
  fallOfWickets: [],
  partnershipRuns: 0,
  partnershipBalls: 0,
  history: [],
};

export const INITIAL_FOOTBALL: FootballState = {
  teamA: 'Bashundhara FC',
  shortA: 'BSK',
  colorA: '#DC2626',
  teamB: 'Abahani Ltd',
  shortB: 'ABA',
  colorB: '#0284C7',
  goalsA: 0,
  goalsB: 0,
  seconds: 0,
  timerRunning: false,
  half: '1st Half',
  events: [],
  lastSubText: '',
};

export const INITIAL_BADMINTON: BadmintonState = {
  teamA: 'A. Karim',
  shortA: 'AKR',
  colorA: '#0EA5E9',
  teamB: 'R. Hossain',
  shortB: 'RHS',
  colorB: '#F59E0B',
  sets: [
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  currentSetIndex: 0,
  server: 'A',
  targetPoints: 21,
  bestOf: 3,
  history: [],
};

export const INITIAL_FIXTURES: TournamentFixture[] = [
  {
    id: 'fix-1',
    teamA: 'Dhaka Strikers',
    teamB: 'Sylhet Riders',
    runsA: 168,
    oversA: 20,
    runsB: 152,
    oversB: 20,
    status: 'completed',
    dateLabel: 'Match 1',
  },
  {
    id: 'fix-2',
    teamA: 'Chattogram Kings',
    teamB: 'Rajshahi Royals',
    runsA: 145,
    oversA: 18.2,
    runsB: 141,
    oversB: 20,
    status: 'completed',
    dateLabel: 'Match 2',
  },
  {
    id: 'fix-3',
    teamA: 'Dhaka Strikers',
    teamB: 'Chattogram Kings',
    runsA: 0,
    oversA: 0,
    runsB: 0,
    oversB: 0,
    status: 'upcoming',
    dateLabel: 'Match 3 (Live)',
  },
];

export const INITIAL_SETTINGS: BroadcastSettings = {
  matchTitle: 'Premier Champions Cup 2026',
  venue: 'National Stadium · Ground 1',
  showScoreboard: true,
  showSponsor: true,
  sponsorText: 'PitchCast Sports',
  sponsorLogoDataUrl: null,
  transitionStyle: 'fade',
  replayDurationSec: 30,
  replaySpeed: 1,
  fps: 30,
  resolution: '1080p',
  micEnabled: false,
  micVolume: 1,
  masterMuted: true,
  ecoMode: true,
  ecoStrategy: 'throttle',
  customPeerHost: '',
  customPeerPort: 9000,
  turnUrl: '',
  turnUsername: '',
  turnCredential: '',
  showTicker: false,
  tickerText: 'LIVE · Welcome to Premier Champions Cup 2026 · Subscribe for updates & match highlights!',
  tossText: '',
  potmName: '',
  slateTitle: 'MATCH STARTS SOON',
  slateSubtitle: 'Live coverage will begin shortly',
  countdownTargetMs: null,
  sfxVolume: 0.7,
};

function oversToDecimal(overs: number): number {
  const safe = Number.isFinite(overs) && overs > 0 ? overs : 0;
  const whole = Math.floor(safe);
  const balls = Math.max(0, Math.min(5, Math.round((safe - whole) * 10)));
  return whole + balls / 6;
}

export function calculatePointsTable(fixtures: TournamentFixture[]): PointsTableRow[] {
  const stats = new Map<
    string,
    {
      team: string;
      matches: number;
      won: number;
      lost: number;
      tied: number;
      runsFor: number;
      oversFor: number;
      runsAgainst: number;
      oversAgainst: number;
    }
  >();

  const ensureTeam = (name: string) => {
    if (!stats.has(name)) {
      stats.set(name, {
        team: name,
        matches: 0,
        won: 0,
        lost: 0,
        tied: 0,
        runsFor: 0,
        oversFor: 0,
        runsAgainst: 0,
        oversAgainst: 0,
      });
    }
    return stats.get(name)!;
  };

  for (const fx of fixtures) {
    if (!fx.teamA || !fx.teamB) continue;
    const a = ensureTeam(fx.teamA);
    const b = ensureTeam(fx.teamB);
    if (fx.status !== 'completed') continue;

    a.matches += 1;
    b.matches += 1;

    const oa = Math.max(oversToDecimal(fx.oversA), 1 / 6);
    const ob = Math.max(oversToDecimal(fx.oversB), 1 / 6);

    a.runsFor += Math.max(0, fx.runsA);
    a.oversFor += oa;
    a.runsAgainst += Math.max(0, fx.runsB);
    a.oversAgainst += ob;

    b.runsFor += Math.max(0, fx.runsB);
    b.oversFor += ob;
    b.runsAgainst += Math.max(0, fx.runsA);
    b.oversAgainst += oa;

    if (fx.runsA > fx.runsB) {
      a.won += 1;
      b.lost += 1;
    } else if (fx.runsB > fx.runsA) {
      b.won += 1;
      a.lost += 1;
    } else {
      a.tied += 1;
      b.tied += 1;
    }
  }

  return Array.from(stats.values())
    .map((s) => {
      const rateFor = s.oversFor > 0 ? s.runsFor / s.oversFor : 0;
      const rateAgainst = s.oversAgainst > 0 ? s.runsAgainst / s.oversAgainst : 0;
      const nrr = s.matches > 0 ? Number((rateFor - rateAgainst).toFixed(3)) : 0;
      return {
        team: s.team,
        matches: s.matches,
        won: s.won,
        lost: s.lost,
        tied: s.tied,
        points: s.won * 2 + s.tied,
        nrr,
      };
    })
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return b.nrr - a.nrr;
    });
}
