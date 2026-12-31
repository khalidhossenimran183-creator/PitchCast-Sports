export type Language = 'en' | 'bn';

export type SportMode = 'cricket' | 'football' | 'badminton';

export type OverlayMode =
  | 'none'
  | 'batting'
  | 'summary'
  | 'playingXI'
  | 'pointsTable'
  | 'fow'
  | 'potm'
  | 'slate';

export type ControlTab = 'scoreboard' | 'graphics' | 'replay';

export type TransitionStyle = 'cut' | 'fade' | 'wipe';

export interface BatsmanStats {
  id: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissal: string;
}

export interface BowlerStats {
  id: string;
  name: string;
  balls: number;
  maidens: number;
  runs: number;
  wickets: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  overText: string;
  batterName: string;
  bowlerName: string;
}

export interface CricketSnapshot {
  runs: number;
  wickets: number;
  legalBalls: number;
  wides: number;
  noBalls: number;
  byes: number;
  currentOverBalls: string[];
  batsmen: BatsmanStats[];
  strikerIndex: number;
  nonStrikerIndex: number;
  bowlers: BowlerStats[];
  currentBowlerIndex: number;
  fallOfWickets: FallOfWicket[];
  partnershipRuns: number;
  partnershipBalls: number;
}

export interface CricketState {
  battingTeam: string;
  battingShort: string;
  battingColor: string;
  bowlingTeam: string;
  bowlingShort: string;
  bowlingColor: string;
  innings: 1 | 2;
  maxOvers: number;
  target: number | null;
  runs: number;
  wickets: number;
  legalBalls: number;
  wides: number;
  noBalls: number;
  byes: number;
  currentOverBalls: string[];
  batsmen: BatsmanStats[];
  strikerIndex: number;
  nonStrikerIndex: number;
  bowlers: BowlerStats[];
  currentBowlerIndex: number;
  playingXIA: string[];
  playingXIB: string[];
  fallOfWickets: FallOfWicket[];
  partnershipRuns: number;
  partnershipBalls: number;
  history: CricketSnapshot[];
}

export type FootballHalf = '1st Half' | 'Half Time' | '2nd Half' | 'Extra Time' | 'Full Time';

export interface FootballEvent {
  id: string;
  minute: number;
  team: 'A' | 'B';
  type: 'goal' | 'yellow' | 'red' | 'sub';
  player: string;
  subOut?: string;
}

export interface FootballState {
  teamA: string;
  shortA: string;
  colorA: string;
  teamB: string;
  shortB: string;
  colorB: string;
  goalsA: number;
  goalsB: number;
  seconds: number;
  timerRunning: boolean;
  half: FootballHalf;
  events: FootballEvent[];
  lastSubText: string;
}

export interface BadmintonState {
  teamA: string;
  shortA: string;
  colorA: string;
  teamB: string;
  shortB: string;
  colorB: string;
  sets: Array<[number, number]>;
  currentSetIndex: number;
  server: 'A' | 'B';
  targetPoints: number;
  bestOf: 3 | 5;
  history: Array<{ sets: Array<[number, number]>; currentSetIndex: number; server: 'A' | 'B' }>;
}

export interface TournamentFixture {
  id: string;
  teamA: string;
  teamB: string;
  runsA: number;
  oversA: number;
  runsB: number;
  oversB: number;
  status: 'upcoming' | 'completed';
  dateLabel: string;
}

export interface PointsTableRow {
  team: string;
  matches: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
}

export interface ActiveBanner {
  id: string;
  kind: 'four' | 'six' | 'wicket' | 'goal' | 'yellow' | 'red' | 'sub' | 'point' | 'set' | 'info';
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  accent: string;
  createdAt: number;
  expiresAt: number;
}

export type CameraQuality = '360p' | '480p' | '720p' | '1080p';

export type EcoStrategy = 'throttle' | 'pause';

export interface CameraControlMessage {
  kind: 'CAM_CTRL';
  slot: number;
  isOnAir: boolean;
  ecoMode: boolean;
  ecoStrategy: EcoStrategy;
  iceServers?: RTCIceServer[];
  relayOnly?: boolean;
}

export interface TurnServerConfig {
  url: string;
  username: string;
  credential: string;
}

export interface BroadcastSettings {
  matchTitle: string;
  venue: string;
  showScoreboard: boolean;
  showSponsor: boolean;
  sponsorText: string;
  sponsorLogoDataUrl: string | null;
  transitionStyle: TransitionStyle;
  replayDurationSec: 5 | 10 | 15 | 20 | 30 | 60 | 120 | 300;
  replaySpeed: 1;
  fps: 30 | 60;
  resolution: '1080p' | '720p';
  micEnabled: boolean;
  micVolume: number;
  masterMuted: boolean;
  ecoMode: boolean;
  ecoStrategy: EcoStrategy;
  customPeerHost: string;
  customPeerPort: number;
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
  // Pro Broadcast Packs
  showTicker: boolean;
  tickerText: string;
  tossText: string;
  potmName: string;
  slateTitle: string;
  slateSubtitle: string;
  countdownTargetMs: number | null;
  sfxVolume: number;
}

export interface CameraSlotInfo {
  slot: number; // 1 to 10
  label: string;
  sourceType: 'empty' | 'peer' | 'local' | 'screen';
  connected: boolean;
  peerId: string | null;
  muted: boolean;
  volume?: number; // 0..1
  width: number;
  height: number;
  ecoThrottled?: boolean;
  quality?: CameraQuality;
}

export interface BroadcastStatePayload {
  sport: SportMode;
  language: Language;
  overlay: OverlayMode;
  cricket: CricketState;
  football: FootballState;
  badminton: BadmintonState;
  fixtures: TournamentFixture[];
  settings: BroadcastSettings;
  banner: ActiveBanner | null;
  activeSlot: number;
  replayActive: boolean;
  isLiveStreaming: boolean;
}

export type RemoteActionPayload =
  | { type: 'REQUEST_STATE' }
  | { type: 'CRICKET_RUN'; runs: number; isBoundary?: boolean }
  | { type: 'CRICKET_EXTRA'; extra: 'wide' | 'noball' | 'bye'; runs?: number }
  | { type: 'CRICKET_WICKET'; dismissal?: string }
  | { type: 'CRICKET_UNDO' }
  | { type: 'CRICKET_SWAP_STRIKE' }
  | { type: 'CRICKET_CHANGE_BOWLER'; bowlerName: string }
  | { type: 'FOOTBALL_GOAL'; team: 'A' | 'B'; player?: string }
  | { type: 'FOOTBALL_CARD'; team: 'A' | 'B'; card: 'yellow' | 'red'; player?: string }
  | { type: 'FOOTBALL_TIMER_TOGGLE' }
  | { type: 'BADMINTON_POINT'; team: 'A' | 'B' }
  | { type: 'BADMINTON_UNDO' }
  | { type: 'TRIGGER_REPLAY' }
  | { type: 'SET_SPORT'; sport: SportMode };

export type RemoteAction = RemoteActionPayload & { actionId?: string };
