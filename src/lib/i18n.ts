import { Language } from '../types/broadcast';

export interface Translations {
  appName: string;
  connectedCameras: string;
  cameraInvite: string;
  remoteScorer: string;
  goLive: string;
  liveOnAir: string;
  langToggle: string;
  mainStage: string;
  cleanOutput: string;
  popOut: string;
  replay: string;
  stopReplay: string;
  slowMoBadge: string;
  replayReady: string;
  replayBuffering: string;
  recordLocal: string;
  stopRecord: string;
  cut: string;
  fade: string;
  tabScoreboard: string;
  tabGraphics: string;
  tabReplay: string;
  cricket: string;
  football: string;
  badminton: string;
  undo: string;
  swapStrike: string;
  nextInnings: string;
  resetMatch: string;
  wide: string;
  noBall: string;
  bye: string;
  wicket: string;
  four: string;
  six: string;
  dot: string;
  battingTeam: string;
  bowlingTeam: string;
  target: string;
  maxOvers: string;
  overs: string;
  crr: string;
  rrr: string;
  striker: string;
  nonStriker: string;
  bowler: string;
  thisOver: string;
  goal: string;
  yellowCard: string;
  redCard: string;
  substitution: string;
  startTimer: string;
  pauseTimer: string;
  resetTimer: string;
  half: string;
  point: string;
  setPoint: string;
  server: string;
  switchServer: string;
  newSet: string;
  overlayCards: string;
  overlayNone: string;
  battingCard: string;
  matchSummary: string;
  playingXI: string;
  pointsTable: string;
  showScoreboard: string;
  showSponsor: string;
  sponsorText: string;
  uploadLogo: string;
  removeLogo: string;
  matchTitle: string;
  venue: string;
  fixturesTitle: string;
  addFixture: string;
  replaySettings: string;
  replayDuration: string;
  replaySpeed: string;
  audioSettings: string;
  studioMic: string;
  masterMute: string;
  streamSettings: string;
  addWebcam: string;
  shareScreen: string;
  disconnect: string;
  multiView: string;
  connected: string;
  standby: string;
  onAir: string;
  previewHint: string;
  close: string;
  copyLink: string;
  copied: string;
  openPage: string;
  selectSlot: string;
  qrModalCamTitle: string;
  qrModalCamDesc: string;
  qrModalScoreTitle: string;
  qrModalScoreDesc: string;
  studioPeerId: string;
  regenerateId: string;
  goLiveTitle: string;
  platform: string;
  rtmpUrl: string;
  streamKey: string;
  relayUrl: string;
  quality: string;
  startLive: string;
  stopLive: string;
  streamHealth: string;
  duration: string;
  bitrate: string;
  status: string;
  deployGuide: string;
  bannerFour: string;
  bannerSix: string;
  bannerWicket: string;
  bannerGoal: string;
  bannerYellow: string;
  bannerRed: string;
  bannerSub: string;
  bannerSet: string;
  camPageTitle: string;
  camConnectBtn: string;
  camConnected: string;
  camConnecting: string;
  camDisconnected: string;
  camSwitchLens: string;
  camTorchOn: string;
  camTorchOff: string;
  camTorchUnsupported: string;
  camWakeActive: string;
  scorePageTitle: string;
  scoreSynced: string;
  scoreWaiting: string;
  scoreReconnect: string;
  emptySlotHint: string;
  editLabel: string;
  keyboardTip: string;
  teamSetup: string;
  saveFixture: string;
  completed: string;
  upcoming: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    appName: 'PitchCast Studio',
    connectedCameras: 'Connected',
    cameraInvite: 'Camera QR',
    remoteScorer: 'Scorer QR',
    goLive: 'Go Live',
    liveOnAir: 'LIVE',
    langToggle: 'বাংলা',
    mainStage: 'Main Program Output',
    cleanOutput: 'Clean Output',
    popOut: 'Open Clean View',
    replay: 'Replay',
    stopReplay: 'Stop Replay',
    slowMoBadge: 'SLOW-MO REPLAY',
    replayReady: 'Buffer Ready',
    replayBuffering: 'Buffering…',
    recordLocal: 'Record',
    stopRecord: 'Stop Rec',
    cut: 'Cut',
    fade: 'Fade',
    tabScoreboard: 'Scoreboard',
    tabGraphics: 'Graphics',
    tabReplay: 'Replay & Audio',
    cricket: 'Cricket',
    football: 'Football',
    badminton: 'Badminton',
    undo: 'Undo',
    swapStrike: 'Swap Strike',
    nextInnings: '2nd Innings',
    resetMatch: 'Reset Match',
    wide: 'Wide (+1)',
    noBall: 'No Ball (+1)',
    bye: 'Bye (+1)',
    wicket: 'Wicket',
    four: 'FOUR',
    six: 'SIX',
    dot: 'Dot',
    battingTeam: 'Batting Team',
    bowlingTeam: 'Bowling Team',
    target: 'Target',
    maxOvers: 'Max Overs',
    overs: 'Overs',
    crr: 'CRR',
    rrr: 'RRR',
    striker: 'Striker',
    nonStriker: 'Non-Striker',
    bowler: 'Bowler',
    thisOver: 'This Over',
    goal: 'GOAL',
    yellowCard: 'Yellow Card',
    redCard: 'Red Card',
    substitution: 'Substitution',
    startTimer: 'Start Timer',
    pauseTimer: 'Pause Timer',
    resetTimer: 'Reset',
    half: 'Period',
    point: 'Point +1',
    setPoint: 'SET',
    server: 'Server',
    switchServer: 'Switch Server',
    newSet: 'Next Set',
    overlayCards: 'Full-Screen Overlays',
    overlayNone: 'Hide Overlay',
    battingCard: 'Batting & Bowling Card',
    matchSummary: 'Match Summary',
    playingXI: 'Playing XI',
    pointsTable: 'Points Table',
    showScoreboard: 'On-Screen Scoreboard',
    showSponsor: 'Sponsor Bug',
    sponsorText: 'Sponsor Label',
    uploadLogo: 'Upload Logo',
    removeLogo: 'Remove',
    matchTitle: 'Tournament / Match Title',
    venue: 'Venue',
    fixturesTitle: 'Tournament Fixtures & Results',
    addFixture: 'Add Match',
    replaySettings: 'Instant Slow-Motion Replay',
    replayDuration: 'Buffer Window',
    replaySpeed: 'Playback Speed',
    audioSettings: 'Audio Mixer',
    studioMic: 'Studio Microphone',
    masterMute: 'Mute Preview Audio',
    streamSettings: 'Output Canvas',
    addWebcam: 'Webcam',
    shareScreen: 'Screen',
    disconnect: 'Disconnect',
    multiView: 'Multi-View Switcher (10 Cameras)',
    connected: 'Connected',
    standby: 'Standby',
    onAir: 'ON AIR',
    previewHint: 'Click any slot or press keys 1–0 to switch live camera',
    close: 'Close',
    copyLink: 'Copy Link',
    copied: 'Copied',
    openPage: 'Open in Tab',
    selectSlot: 'Target Camera Slot',
    qrModalCamTitle: 'Connect Mobile Camera',
    qrModalCamDesc: 'Scan this QR code from any phone browser (Chrome or Safari) to stream live video directly to your studio. No app needed.',
    qrModalScoreTitle: 'Connect Remote Scorer',
    qrModalScoreDesc: 'Scan this QR code so a second person can manage live scores from their phone in real time.',
    studioPeerId: 'Studio Peer ID',
    regenerateId: 'New ID',
    goLiveTitle: 'Go Live (Direct RTMP Stream)',
    platform: 'Platform Preset',
    rtmpUrl: 'RTMP Server URL',
    streamKey: 'Stream Key',
    relayUrl: 'WebSocket Relay URL',
    quality: 'Stream Quality',
    startLive: 'Start Live Stream',
    stopLive: 'Stop Live Stream',
    streamHealth: 'Live Stream Health',
    duration: 'Duration',
    bitrate: 'Bitrate',
    status: 'Status',
    deployGuide: 'Relay Setup Guide',
    bannerFour: 'FOUR!',
    bannerSix: 'SIX!',
    bannerWicket: 'OUT!',
    bannerGoal: 'GOAL!',
    bannerYellow: 'YELLOW CARD',
    bannerRed: 'RED CARD',
    bannerSub: 'SUBSTITUTION',
    bannerSet: 'SET COMPLETE',
    camPageTitle: 'Mobile Broadcast Camera',
    camConnectBtn: 'Start Streaming to Studio',
    camConnected: 'Connected to Studio',
    camConnecting: 'Connecting to Studio…',
    camDisconnected: 'Disconnected',
    camSwitchLens: 'Flip Camera',
    camTorchOn: 'Torch On',
    camTorchOff: 'Torch Off',
    camTorchUnsupported: 'Torch unavailable on this lens',
    camWakeActive: 'Screen Wake Lock Active',
    scorePageTitle: 'Remote Live Scorer',
    scoreSynced: 'Synced with Studio',
    scoreWaiting: 'Connecting to Studio…',
    scoreReconnect: 'Reconnect',
    emptySlotHint: 'Open slot',
    editLabel: 'Rename',
    keyboardTip: 'Keys 1–9 & 0 switch cams',
    teamSetup: 'Teams & Match Details',
    saveFixture: 'Save Match',
    completed: 'Completed',
    upcoming: 'Upcoming',
  },
  bn: {
    appName: 'পিচকাস্ট স্টুডিও',
    connectedCameras: 'যুক্ত ক্যামেরা',
    cameraInvite: 'ক্যামেরা কিউআর',
    remoteScorer: 'স্কোরার কিউআর',
    goLive: 'লাইভ করুন',
    liveOnAir: 'লাইভ',
    langToggle: 'EN',
    mainStage: 'মূল সম্প্রচার আউটপুট',
    cleanOutput: 'ক্লিন ভিউ',
    popOut: 'আলাদা উইন্ডোতে খুলুন',
    replay: 'রিপ্লে',
    stopReplay: 'রিপ্লে বন্ধ',
    slowMoBadge: 'ধীরে রিপ্লে',
    replayReady: 'বাফার প্রস্তুত',
    replayBuffering: 'বাফার হচ্ছে…',
    recordLocal: 'রেকর্ড',
    stopRecord: 'রেকর্ড বন্ধ',
    cut: 'কাট',
    fade: 'ফেড',
    tabScoreboard: 'স্কোরবোর্ড',
    tabGraphics: 'গ্রাফিক্স',
    tabReplay: 'রিপ্লে ও অডিও',
    cricket: 'ক্রিকেট',
    football: 'ফুটবল',
    badminton: 'ব্যাডমিন্টন',
    undo: 'পূর্বাবস্থা',
    swapStrike: 'স্ট্রাইক বদল',
    nextInnings: '২য় ইনিংস',
    resetMatch: 'ম্যাচ রিসেট',
    wide: 'ওয়াইড (+১)',
    noBall: 'নো বল (+১)',
    bye: 'বাই (+১)',
    wicket: 'উইকেট',
    four: 'চার',
    six: 'ছক্কা',
    dot: 'ডট',
    battingTeam: 'ব্যাটিং দল',
    bowlingTeam: 'বোলিং দল',
    target: 'লক্ষ্য',
    maxOvers: 'মোট ওভার',
    overs: 'ওভার',
    crr: 'রান রেট',
    rrr: 'প্রয়োজনীয় রেট',
    striker: 'স্ট্রাইকার',
    nonStriker: 'নন-স্ট্রাইকার',
    bowler: 'বোলার',
    thisOver: 'চলতি ওভার',
    goal: 'গোল',
    yellowCard: 'হলুদ কার্ড',
    redCard: 'লাল কার্ড',
    substitution: 'খেলোয়াড় বদলি',
    startTimer: 'টাইমার চালু',
    pauseTimer: 'বিরতি',
    resetTimer: 'রিসেট',
    half: 'অর্ধ',
    point: 'পয়েন্ট +১',
    setPoint: 'সেট',
    server: 'সার্ভার',
    switchServer: 'সার্ভ বদল',
    newSet: 'পরবর্তী সেট',
    overlayCards: 'ফুল-স্ক্রিন গ্রাফিক্স কার্ড',
    overlayNone: 'কার্ড লুকান',
    battingCard: 'ব্যাটিং ও বোলিং কার্ড',
    matchSummary: 'ম্যাচের সারসংক্ষেপ',
    playingXI: 'একাদশ তালিকা',
    pointsTable: 'পয়েন্ট টেবিল',
    showScoreboard: 'স্ক্রিন স্কোরবোর্ড',
    showSponsor: 'স্পনসর লোগো',
    sponsorText: 'স্পনসর নাম',
    uploadLogo: 'লোগো আপলোড',
    removeLogo: 'মুছুন',
    matchTitle: 'টুর্নামেন্ট / ম্যাচের নাম',
    venue: 'মাঠ / ভেন্যু',
    fixturesTitle: 'টুর্নামেন্ট সূচি ও ফলাফল',
    addFixture: 'ম্যাচ যোগ করুন',
    replaySettings: 'তাত্ক্ষণিক স্লো-মোশন রিপ্লে',
    replayDuration: 'বাফার সময়',
    replaySpeed: 'রিপ্লে গতি',
    audioSettings: 'অডিও মিক্সার',
    studioMic: 'স্টুডিও মাইক্রোফোন',
    masterMute: 'প্রিভিউ অডিও বন্ধ',
    streamSettings: 'আউটপুট ক্যানভাস',
    addWebcam: 'ওয়েবক্যাম',
    shareScreen: 'স্ক্রিন',
    disconnect: 'বিচ্ছিন্ন',
    multiView: 'মাল্টি-ভিউ সুইচার (১০টি ক্যামেরা)',
    connected: 'যুক্ত',
    standby: 'অপেক্ষমাণ',
    onAir: 'লাইভ',
    previewHint: 'সরাসরি ক্যামেরা বদলাতে যেকোনো স্লটে ক্লিক করুন বা ১–০ চাপুন',
    close: 'বন্ধ',
    copyLink: 'লিংক কপি',
    copied: 'কপি হয়েছে',
    openPage: 'নতুন ট্যাবে খুলুন',
    selectSlot: 'ক্যামেরা স্লট নির্বাচন',
    qrModalCamTitle: 'মোবাইল ক্যামেরা যুক্ত করুন',
    qrModalCamDesc: 'যেকোনো ফোনের ব্রাউজার (ক্রোম/সাফারি) থেকে এই কিউআর কোড স্ক্যান করে সরাসরি ভিডিও পাঠান। কোনো অ্যাপ লাগবে না।',
    qrModalScoreTitle: 'রিমোট স্কোরার যুক্ত করুন',
    qrModalScoreDesc: 'এই কিউআর কোড স্ক্যান করে অন্য একজন তার ফোন থেকে সরাসরি স্কোর পরিচালনা করতে পারবেন।',
    studioPeerId: 'স্টুডিও পিয়ার আইডি',
    regenerateId: 'নতুন আইডি',
    goLiveTitle: 'সরাসরি লাইভ (RTMP স্ট্রিম)',
    platform: 'প্ল্যাটফর্ম',
    rtmpUrl: 'RTMP সার্ভার লিংক',
    streamKey: 'স্ট্রিম কি (Stream Key)',
    relayUrl: 'ওয়েবসকেট রিলে লিংক',
    quality: 'ভিডিও মান',
    startLive: 'লাইভ শুরু করুন',
    stopLive: 'লাইভ বন্ধ করুন',
    streamHealth: 'লাইভ স্ট্রিমের অবস্থা',
    duration: 'সময়কাল',
    bitrate: 'বিটরেট',
    status: 'অবস্থা',
    deployGuide: 'রিলে সেটআপ গাইড',
    bannerFour: 'চার!',
    bannerSix: 'ছক্কা!',
    bannerWicket: 'আউট!',
    bannerGoal: 'গোল!',
    bannerYellow: 'হলুদ কার্ড',
    bannerRed: 'লাল কার্ড',
    bannerSub: 'খেলোয়াড় বদলি',
    bannerSet: 'সেট সম্পন্ন',
    camPageTitle: 'মোবাইল ব্রডকাস্ট ক্যামেরা',
    camConnectBtn: 'স্টুডিওতে স্ট্রিমিং শুরু করুন',
    camConnected: 'স্টুডিওর সাথে যুক্ত',
    camConnecting: 'যুক্ত হচ্ছে…',
    camDisconnected: 'বিচ্ছিন্ন',
    camSwitchLens: 'ক্যামেরা ঘোরান',
    camTorchOn: 'ফ্ল্যাশ চালু',
    camTorchOff: 'ফ্ল্যাশ বন্ধ',
    camTorchUnsupported: 'এই ক্যামেরায় ফ্ল্যাশ নেই',
    camWakeActive: 'স্ক্রিন সচল রাখা হয়েছে',
    scorePageTitle: 'রিমোট লাইভ স্কোরার',
    scoreSynced: 'স্টুডিওর সাথে সিঙ্কড',
    scoreWaiting: 'স্টুডিওতে যুক্ত হচ্ছে…',
    scoreReconnect: 'পুনরায় যুক্ত',
    emptySlotHint: 'খালি স্লট',
    editLabel: 'নাম বদল',
    keyboardTip: 'কী ১–৯ ও ০ দিয়ে ক্যামেরা বদলান',
    teamSetup: 'দল ও ম্যাচের তথ্য',
    saveFixture: 'ম্যাচ সংরক্ষণ',
    completed: 'সম্পন্ন',
    upcoming: 'আসন্ন',
  },
};

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function calcRunRate(runs: number, legalBalls: number): string {
  if (legalBalls <= 0) return '0.00';
  return (runs / (legalBalls / 6)).toFixed(2);
}

export function formatTimer(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationHMS(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
