import type { SkillLevel } from "@/services/players";

// The made-up session on the intro page's queue board. A small stand-in for the
// real matchmaking (features/matchmaking/engine.ts), so the public page never
// touches the database.
export interface SamplePlayer {
  name: string;
  skill: SkillLevel;
}

export interface SampleSession {
  // On court: the first two are Team 1, the last two are Team 2.
  court: SamplePlayer[];
  // Waiting, first in line first.
  line: SamplePlayer[];
  // How often two people were teammates ("Ana+Ben") or opponents ("Ana+Ben!").
  met: Record<string, number>;
}

const SAMPLE_PLAYERS: SamplePlayer[] = [
  { name: "Ana", skill: "intermediate" },
  { name: "Ben", skill: "beginner" },
  { name: "Carlo", skill: "advance" },
  { name: "Dina", skill: "intermediate" },
  { name: "Enzo", skill: "beginner" },
  { name: "Faye", skill: "intermediate" },
  { name: "Gus", skill: "advance" },
  { name: "Hana", skill: "beginner" },
  { name: "Ivan", skill: "intermediate" },
  { name: "Joy", skill: "advance" },
  { name: "Kiko", skill: "beginner" },
  { name: "Lea", skill: "intermediate" },
];

const PICK_FROM = 6;
const TEAMMATE_COST = 10;
const OPPONENT_COST = 2;

function teammateKey(a: SamplePlayer, b: SamplePlayer): string {
  return [a.name, b.name].sort().join("+");
}

function opponentKey(a: SamplePlayer, b: SamplePlayer): string {
  return `${teammateKey(a, b)}!`;
}

function opponentPairs([a, b, c, d]: SamplePlayer[]): [SamplePlayer, SamplePlayer][] {
  return [[a, c], [a, d], [b, c], [b, d]];
}

function remember(met: SampleSession["met"], four: SamplePlayer[]): SampleSession["met"] {
  const keys = [
    teammateKey(four[0], four[1]),
    teammateKey(four[2], four[3]),
    ...opponentPairs(four).map(([a, b]) => opponentKey(a, b)),
  ];
  const next = { ...met };
  for (const key of keys) next[key] = (next[key] ?? 0) + 1;
  return next;
}

// First in line always plays; the others are the people they met least.
export function pickNextFour({ line, met }: SampleSession): SamplePlayer[] {
  const pool = line.slice(0, PICK_FROM);
  const head = pool[0];
  let best = pool.slice(0, 4);
  let bestCost = Infinity;

  for (const mate of pool.slice(1)) {
    const others = pool.filter((player) => player !== head && player !== mate);
    for (let x = 0; x < others.length; x++) {
      for (let y = x + 1; y < others.length; y++) {
        const four = [head, mate, others[x], others[y]];
        const repeats = (met[teammateKey(four[0], four[1])] ?? 0) + (met[teammateKey(four[2], four[3])] ?? 0);
        const rematches = opponentPairs(four).reduce((total, [a, b]) => total + (met[opponentKey(a, b)] ?? 0), 0);
        const places = four.reduce((total, player) => total + pool.indexOf(player), 0);
        const cost = repeats * TEAMMATE_COST + rematches * OPPONENT_COST + places;
        if (cost < bestCost) {
          best = four;
          bestCost = cost;
        }
      }
    }
  }
  return best;
}

export function createSampleSession(): SampleSession {
  const court = SAMPLE_PLAYERS.slice(0, 4);
  return { court, line: SAMPLE_PLAYERS.slice(4), met: remember({}, court) };
}

// The four on court go to the end of the line and the next four go on.
export function finishSampleGame(session: SampleSession): SampleSession {
  const court = pickNextFour(session);
  return {
    court,
    line: [...session.line.filter((player) => !court.includes(player)), ...session.court],
    met: remember(session.met, court),
  };
}

export function describeMatch(four: SamplePlayer[]): string {
  const [a, b, c, d] = four.map((player) => player.name);
  return `${a} + ${b} vs ${c} + ${d}`;
}
