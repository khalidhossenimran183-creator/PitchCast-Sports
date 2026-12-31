import {
  ActiveBanner,
  BadmintonState,
  CricketSnapshot,
  CricketState,
  FootballState,
} from '../types/broadcast';

function normalizePlayerKey(name: string): string {
  return name
    .replace(/\s*\((?:c|vc|wk|c\/wk)\)\s*/gi, '')
    .trim()
    .toLowerCase();
}

function isInningsOver(c: CricketState): boolean {
  return c.wickets >= 10 || (c.maxOvers > 0 && c.legalBalls >= c.maxOvers * 6);
}

function isMaidenOver(overBalls: string[]): boolean {
  if (overBalls.length < 6) return false;
  return overBalls.every((b) => {
    if (b === '0' || b === 'W' || b.startsWith('B')) return true;
    return false;
  });
}

function takeCricketSnapshot(c: CricketState): CricketSnapshot {
  return {
    runs: c.runs,
    wickets: c.wickets,
    legalBalls: c.legalBalls,
    wides: c.wides,
    noBalls: c.noBalls,
    byes: c.byes,
    currentOverBalls: [...c.currentOverBalls],
    batsmen: c.batsmen.map((b) => ({ ...b })),
    strikerIndex: c.strikerIndex,
    nonStrikerIndex: c.nonStrikerIndex,
    bowlers: c.bowlers.map((bw) => ({ ...bw })),
    currentBowlerIndex: c.currentBowlerIndex,
    fallOfWickets: (c.fallOfWickets ?? []).map((f) => ({ ...f })),
    partnershipRuns: c.partnershipRuns ?? 0,
    partnershipBalls: c.partnershipBalls ?? 0,
  };
}

function getNextBatsmanIndex(c: CricketState): number {
  const used = new Set([c.strikerIndex, c.nonStrikerIndex]);
  for (let i = 0; i < c.batsmen.length; i++) {
    if (!used.has(i) && !c.batsmen[i].isOut) {
      return i;
    }
  }
  return c.strikerIndex;
}

export function makeBanner(
  kind: ActiveBanner['kind'],
  titleEn: string,
  titleBn: string,
  subtitleEn: string,
  subtitleBn: string,
  accent: string,
  durationMs = 3800
): ActiveBanner {
  const now = Date.now();
  return {
    id: `${kind}-${now}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    titleEn,
    titleBn,
    subtitleEn,
    subtitleBn,
    accent,
    createdAt: now,
    expiresAt: now + durationMs,
  };
}

export function ensureBatsmanInList(
  batsmen: CricketState['batsmen'],
  name: string
): { batsmen: CricketState['batsmen']; index: number } {
  const key = normalizePlayerKey(name);
  const existingIdx = batsmen.findIndex((b) => normalizePlayerKey(b.name) === key);
  if (existingIdx >= 0) {
    return { batsmen, index: existingIdx };
  }
  const next = [
    ...batsmen,
    {
      id: `bat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: name.trim(),
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissal: '',
    },
  ];
  return { batsmen: next, index: next.length - 1 };
}

export function switchOrAddBowler(prev: CricketState, bowlerName: string): CricketState {
  const trimmed = bowlerName.trim();
  if (!trimmed) return prev;
  const key = normalizePlayerKey(trimmed);
  const existingIdx = prev.bowlers.findIndex((b) => normalizePlayerKey(b.name) === key);
  if (existingIdx >= 0) {
    return { ...prev, currentBowlerIndex: existingIdx };
  }
  const nextBowlers = [
    ...prev.bowlers,
    {
      id: `bwl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: trimmed,
      balls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
    },
  ];
  return {
    ...prev,
    bowlers: nextBowlers,
    currentBowlerIndex: nextBowlers.length - 1,
  };
}

export function setActiveBatterByName(
  prev: CricketState,
  slot: 'striker' | 'nonStriker',
  batterName: string
): CricketState {
  const trimmed = batterName.trim();
  if (!trimmed) return prev;
  const { batsmen, index } = ensureBatsmanInList(prev.batsmen, trimmed);
  if (slot === 'striker') {
    if (index === prev.nonStrikerIndex) {
      return { ...prev, batsmen, strikerIndex: index, nonStrikerIndex: prev.strikerIndex };
    }
    return { ...prev, batsmen, strikerIndex: index };
  }
  if (index === prev.strikerIndex) {
    return { ...prev, batsmen, nonStrikerIndex: index, strikerIndex: prev.nonStrikerIndex };
  }
  return { ...prev, batsmen, nonStrikerIndex: index };
}

export function applyCricketRun(
  prev: CricketState,
  runs: number
): { state: CricketState; banner: ActiveBanner | null } {
  if (isInningsOver(prev)) {
    return { state: prev, banner: null };
  }
  const history = [...prev.history.slice(-30), takeCricketSnapshot(prev)];
  const batsmen = prev.batsmen.map((b) => ({ ...b }));
  const bowlers = prev.bowlers.map((bw) => ({ ...bw }));

  const striker = batsmen[prev.strikerIndex];
  if (striker) {
    striker.runs += runs;
    striker.balls += 1;
    if (runs === 4) striker.fours += 1;
    if (runs === 6) striker.sixes += 1;
  }

  const bowler = bowlers[prev.currentBowlerIndex];
  if (bowler) {
    bowler.balls += 1;
    bowler.runs += runs;
  }

  const legalBalls = prev.legalBalls + 1;
  const newOverBalls = [...prev.currentOverBalls, String(runs)];

  let strikerIndex = prev.strikerIndex;
  let nonStrikerIndex = prev.nonStrikerIndex;

  if (runs % 2 === 1) {
    [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
  }

  const isOverComplete = legalBalls % 6 === 0;
  if (isOverComplete) {
    if (bowler && isMaidenOver(newOverBalls)) {
      bowler.maidens += 1;
    }
    [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
  }

  let banner: ActiveBanner | null = null;
  if (runs === 4) {
    banner = makeBanner(
      'four',
      'FOUR!',
      'চার!',
      `${striker?.name || 'Batsman'} smashes a boundary`,
      `${striker?.name || 'ব্যাটার'} দারুণ চার মারলেন`,
      '#0EA5E9'
    );
  } else if (runs === 6) {
    banner = makeBanner(
      'six',
      'SIX!',
      'ছক্কা!',
      `${striker?.name || 'Batsman'} launches a maximum!`,
      `${striker?.name || 'ব্যাটার'} বিশাল ছক্কা হাঁকালেন!`,
      '#F59E0B',
      4200
    );
  }

  return {
    state: {
      ...prev,
      runs: prev.runs + runs,
      legalBalls,
      currentOverBalls: isOverComplete ? [] : newOverBalls,
      batsmen,
      strikerIndex,
      nonStrikerIndex,
      bowlers,
      partnershipRuns: (prev.partnershipRuns ?? 0) + runs,
      partnershipBalls: (prev.partnershipBalls ?? 0) + 1,
      history,
    },
    banner,
  };
}

export function applyCricketExtra(
  prev: CricketState,
  extra: 'wide' | 'noball' | 'bye',
  runs = 1
): { state: CricketState; banner: ActiveBanner | null } {
  if (isInningsOver(prev)) {
    return { state: prev, banner: null };
  }
  const history = [...prev.history.slice(-30), takeCricketSnapshot(prev)];
  const bowlers = prev.bowlers.map((bw) => ({ ...bw }));
  const bowler = bowlers[prev.currentBowlerIndex];

  let legalBalls = prev.legalBalls;
  let wides = prev.wides;
  let noBalls = prev.noBalls;
  let byes = prev.byes;
  let label = '';

  if (extra === 'wide') {
    wides += runs;
    if (bowler) bowler.runs += runs;
    label = runs > 1 ? `Wd+${runs - 1}` : 'Wd';
  } else if (extra === 'noball') {
    noBalls += runs;
    if (bowler) bowler.runs += runs;
    label = runs > 1 ? `Nb+${runs - 1}` : 'Nb';
  } else {
    byes += runs;
    legalBalls += 1;
    if (bowler) bowler.balls += 1;
    label = `B${runs}`;
  }

  const newOverBalls = [...prev.currentOverBalls, label];
  const isOverComplete = extra === 'bye' && legalBalls % 6 === 0;
  let strikerIndex = prev.strikerIndex;
  let nonStrikerIndex = prev.nonStrikerIndex;

  if (extra === 'bye') {
    if (runs % 2 === 1) {
      [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
    }
  } else if (runs > 1 && (runs - 1) % 2 === 1) {
    // Batters ran an odd number of runs on a wide or no-ball (e.g. Wd+1 / Nb+1)
    [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
  }

  if (isOverComplete) {
    if (bowler && isMaidenOver(newOverBalls)) {
      bowler.maidens += 1;
    }
    [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
  }

  return {
    state: {
      ...prev,
      runs: prev.runs + runs,
      legalBalls,
      wides,
      noBalls,
      byes,
      currentOverBalls: isOverComplete ? [] : newOverBalls,
      bowlers,
      strikerIndex,
      nonStrikerIndex,
      partnershipRuns: (prev.partnershipRuns ?? 0) + runs,
      partnershipBalls: (prev.partnershipBalls ?? 0) + (extra === 'bye' ? 1 : 0),
      history,
    },
    banner: null,
  };
}

export function applyCricketWicket(
  prev: CricketState,
  dismissal = 'out'
): { state: CricketState; banner: ActiveBanner } {
  if (isInningsOver(prev)) {
    return {
      state: prev,
      banner: makeBanner(
        'wicket',
        'INNINGS OVER',
        'ইনিংস শেষ',
        `${prev.battingTeam}: ${prev.runs}/${prev.wickets}`,
        `${prev.battingTeam}: ${prev.runs}/${prev.wickets}`,
        '#EF4444',
        2600
      ),
    };
  }
  const history = [...prev.history.slice(-30), takeCricketSnapshot(prev)];
  const batsmen = prev.batsmen.map((b) => ({ ...b }));
  const bowlers = prev.bowlers.map((bw) => ({ ...bw }));

  const outBatter = batsmen[prev.strikerIndex];
  const bowler = bowlers[prev.currentBowlerIndex];

  if (outBatter) {
    outBatter.balls += 1;
    outBatter.isOut = true;
    outBatter.dismissal = dismissal === 'out' ? `b ${bowler?.name || 'Bowler'}` : dismissal;
  }

  if (bowler) {
    bowler.balls += 1;
    bowler.wickets += 1;
  }

  const legalBalls = prev.legalBalls + 1;
  const newOverBalls = [...prev.currentOverBalls, 'W'];
  const isOverComplete = legalBalls % 6 === 0;
  const wickets = Math.min(prev.wickets + 1, 10);

  if (isOverComplete && bowler && isMaidenOver(newOverBalls)) {
    bowler.maidens += 1;
  }

  // Select next batter strictly following playingXIA batting order (ignoring role tags like (C)/(WK))
  let nextIdx = -1;
  const activeNames = new Set(
    [batsmen[prev.nonStrikerIndex]?.name, outBatter?.name]
      .filter(Boolean)
      .map((n) => normalizePlayerKey(n!))
  );
  const outNames = new Set(
    batsmen.filter((b) => b.isOut).map((b) => normalizePlayerKey(b.name))
  );

  let workingBatsmen = batsmen;
  if (wickets < 10) {
    for (const playerName of prev.playingXIA) {
      const clean = playerName.trim();
      if (!clean) continue;
      const key = normalizePlayerKey(clean);
      if (!outNames.has(key) && !activeNames.has(key)) {
        const ensured = ensureBatsmanInList(workingBatsmen, clean);
        workingBatsmen = ensured.batsmen;
        nextIdx = ensured.index;
        break;
      }
    }

    if (nextIdx < 0) {
      nextIdx = getNextBatsmanIndex({ ...prev, batsmen: workingBatsmen });
    }
    if (nextIdx === prev.strikerIndex) {
      workingBatsmen.push({
        id: `bat-${Date.now()}`,
        name: `Batter ${workingBatsmen.length + 1}`,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: '',
      });
      nextIdx = workingBatsmen.length - 1;
    }
  } else {
    nextIdx = prev.strikerIndex;
  }

  let strikerIndex = nextIdx;
  let nonStrikerIndex = prev.nonStrikerIndex;
  if (isOverComplete && wickets < 10) {
    [strikerIndex, nonStrikerIndex] = [nonStrikerIndex, strikerIndex];
  }

  const finalBatsmen = workingBatsmen;

  const banner = makeBanner(
    'wicket',
    wickets >= 10 ? 'ALL OUT!' : 'OUT!',
    wickets >= 10 ? 'অলআউট!' : 'আউট!',
    `${outBatter?.name || 'Batsman'} (${outBatter?.runs ?? 0} off ${outBatter?.balls ?? 0})`,
    `${outBatter?.name || 'ব্যাটার'} আউট (${outBatter?.runs ?? 0} রান, ${outBatter?.balls ?? 0} বল)`,
    '#EF4444',
    4500
  );

  const overText = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const fallOfWickets = [
    ...(prev.fallOfWickets ?? []),
    {
      wicketNumber: wickets,
      runs: prev.runs,
      overText,
      batterName: outBatter?.name || 'Batter',
      bowlerName: bowler?.name || 'Bowler',
    },
  ];

  return {
    state: {
      ...prev,
      wickets,
      legalBalls,
      currentOverBalls: isOverComplete ? [] : newOverBalls,
      batsmen: finalBatsmen,
      strikerIndex,
      nonStrikerIndex,
      bowlers,
      fallOfWickets,
      partnershipRuns: 0,
      partnershipBalls: 0,
      history,
    },
    banner,
  };
}

export function applyCricketUndo(prev: CricketState): CricketState {
  if (prev.history.length === 0) return prev;
  const last = prev.history[prev.history.length - 1];
  return {
    ...prev,
    ...last,
    history: prev.history.slice(0, -1),
  };
}

export function startSecondInnings(prev: CricketState): CricketState {
  const newTarget = prev.runs + 1;
  return {
    ...prev,
    battingTeam: prev.bowlingTeam,
    battingShort: prev.bowlingShort,
    battingColor: prev.bowlingColor,
    bowlingTeam: prev.battingTeam,
    bowlingShort: prev.battingShort,
    bowlingColor: prev.battingColor,
    innings: 2,
    target: newTarget,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    currentOverBalls: [],
    batsmen: [
      { id: 'bat-2-1', name: prev.playingXIB[0] || 'Opener 1', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
      { id: 'bat-2-2', name: prev.playingXIB[1] || 'Opener 2', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
      { id: 'bat-2-3', name: prev.playingXIB[2] || 'Batter 3', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
      { id: 'bat-2-4', name: prev.playingXIB[3] || 'Batter 4', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
      { id: 'bat-2-5', name: prev.playingXIB[4] || 'Batter 5', runs: 0, balls: 0, fours: 0, sixes: 0, isOut: false, dismissal: '' },
    ],
    strikerIndex: 0,
    nonStrikerIndex: 1,
    bowlers: [
      { id: 'bwl-2-1', name: prev.playingXIA[7] || 'Bowler 1', balls: 0, maidens: 0, runs: 0, wickets: 0 },
      { id: 'bwl-2-2', name: prev.playingXIA[8] || 'Bowler 2', balls: 0, maidens: 0, runs: 0, wickets: 0 },
    ],
    currentBowlerIndex: 0,
    playingXIA: prev.playingXIB,
    playingXIB: prev.playingXIA,
    fallOfWickets: [],
    partnershipRuns: 0,
    partnershipBalls: 0,
    history: [],
  };
}

export function applyFootballGoal(
  prev: FootballState,
  team: 'A' | 'B',
  player?: string
): { state: FootballState; banner: ActiveBanner } {
  const minute = Math.floor(prev.seconds / 60) + 1;
  const teamName = team === 'A' ? prev.teamA : prev.teamB;
  const accent = team === 'A' ? prev.colorA : prev.colorB;
  const scorerName = player?.trim() || `${teamName}`;

  const banner = makeBanner(
    'goal',
    'GOAL!',
    'গোল!',
    `${scorerName} · ${minute}'`,
    `${scorerName} · ${minute}' মিনিট`,
    accent,
    4500
  );

  return {
    state: {
      ...prev,
      goalsA: team === 'A' ? prev.goalsA + 1 : prev.goalsA,
      goalsB: team === 'B' ? prev.goalsB + 1 : prev.goalsB,
      events: [
        {
          id: `fe-${Date.now()}`,
          minute,
          team,
          type: 'goal',
          player: scorerName,
        },
        ...prev.events.slice(0, 19),
      ],
    },
    banner,
  };
}

export function applyFootballCard(
  prev: FootballState,
  team: 'A' | 'B',
  card: 'yellow' | 'red',
  player?: string
): { state: FootballState; banner: ActiveBanner } {
  const minute = Math.floor(prev.seconds / 60) + 1;
  const teamName = team === 'A' ? prev.teamA : prev.teamB;
  const label = player?.trim() || teamName;

  const banner = makeBanner(
    card,
    card === 'yellow' ? 'YELLOW CARD' : 'RED CARD',
    card === 'yellow' ? 'হলুদ কার্ড' : 'লাল কার্ড',
    `${label} · ${minute}'`,
    `${label} · ${minute}' মিনিট`,
    card === 'yellow' ? '#EAB308' : '#EF4444',
    3600
  );

  return {
    state: {
      ...prev,
      events: [
        {
          id: `fe-${Date.now()}`,
          minute,
          team,
          type: card,
          player: label,
        },
        ...prev.events.slice(0, 19),
      ],
    },
    banner,
  };
}

function isBadmintonSetWon(pA: number, pB: number, target: number): boolean {
  const hasBwfCap = target === 21;
  if (hasBwfCap && (pA >= 30 || pB >= 30)) return true;
  return (pA >= target || pB >= target) && Math.abs(pA - pB) >= 2;
}

export function applyBadmintonPoint(
  prev: BadmintonState,
  team: 'A' | 'B'
): { state: BadmintonState; banner: ActiveBanner | null } {
  const existingSet = prev.sets[prev.currentSetIndex];
  if (!existingSet || isBadmintonSetWon(existingSet[0], existingSet[1], prev.targetPoints)) {
    return { state: prev, banner: null };
  }

  const history = [
    ...prev.history.slice(-30),
    {
      sets: prev.sets.map((s) => [s[0], s[1]] as [number, number]),
      currentSetIndex: prev.currentSetIndex,
      server: prev.server,
    },
  ];
  const sets = prev.sets.map((s) => [s[0], s[1]] as [number, number]);
  const cur = sets[prev.currentSetIndex];
  if (team === 'A') cur[0] += 1;
  else cur[1] += 1;

  const pA = cur[0];
  const pB = cur[1];
  const target = prev.targetPoints;
  const hasBwfCap = target === 21;
  const setWon = isBadmintonSetWon(pA, pB, target);
  const winnerName = team === 'A' ? prev.teamA : prev.teamB;

  const isSetPoint =
    !setWon &&
    ((pA >= target - 1 && pA > pB) ||
      (pB >= target - 1 && pB > pA) ||
      (hasBwfCap && pA === 29 && pB === 29));

  let banner: ActiveBanner | null = null;
  if (setWon) {
    banner = makeBanner(
      'set',
      'SET COMPLETE',
      'সেট সম্পন্ন',
      `${winnerName} wins Set ${prev.currentSetIndex + 1} (${pA}-${pB})`,
      `${winnerName} সেট ${prev.currentSetIndex + 1} জিতেছেন (${pA}-${pB})`,
      team === 'A' ? prev.colorA : prev.colorB,
      4000
    );
  } else if (isSetPoint) {
    banner = makeBanner(
      'point',
      'SET POINT',
      'সেট পয়েন্ট',
      `${pA} - ${pB}`,
      `${pA} - ${pB}`,
      '#F59E0B',
      2200
    );
  }

  return {
    state: {
      ...prev,
      sets,
      server: team,
      history,
    },
    banner,
  };
}

export function applyBadmintonUndo(prev: BadmintonState): BadmintonState {
  if (prev.history.length === 0) return prev;
  const last = prev.history[prev.history.length - 1];
  return {
    ...prev,
    sets: last.sets,
    currentSetIndex: last.currentSetIndex,
    server: last.server,
    history: prev.history.slice(0, -1),
  };
}
