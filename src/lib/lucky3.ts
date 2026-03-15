// Lucky 3 — shared deterministic round logic
// No console output. All round results are derived purely from wall-clock time
// so every client computes the same numbers at the same second.

export const LUCKY3_ROUND_DURATION = 120; // seconds per round
export const LUCKY3_REVEAL_DURATION = 15; // first N seconds of a round = reveal phase

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Returns 3 unique sorted winning numbers (1–20) for a given round ID. */
export function getLucky3WinningNumbers(roundId: number): number[] {
  const rng = mulberry32(roundId * 7919 + 13337);
  const pool = Array.from({ length: 20 }, (_, i) => i + 1);
  const result: number[] = [];
  while (result.length < 3) {
    const idx = Math.floor(rng() * pool.length);
    result.push(pool.splice(idx, 1)[0]);
  }
  return result.sort((a, b) => a - b);
}

export interface Lucky3RoundInfo {
  roundId: number;
  timeInRound: number;
  isRevealPhase: boolean;
  /** Seconds remaining in the current phase (reveal or betting). */
  timeLeft: number;
}

export function getLucky3RoundInfo(): Lucky3RoundInfo {
  const nowSec = Math.floor(Date.now() / 1000);
  const roundId = Math.floor(nowSec / LUCKY3_ROUND_DURATION);
  const timeInRound = nowSec % LUCKY3_ROUND_DURATION;
  const isRevealPhase = timeInRound < LUCKY3_REVEAL_DURATION;
  const timeLeft = isRevealPhase
    ? LUCKY3_REVEAL_DURATION - timeInRound
    : LUCKY3_ROUND_DURATION - timeInRound;
  return { roundId, timeInRound, isRevealPhase, timeLeft };
}

export function calcLucky3Payout(picks: number[], winning: number[], stake: number) {
  const matched = picks.filter((p) => winning.includes(p)).length;
  if (matched === 3) return { matched, payout: stake * 5 };
  if (matched === 2) return { matched, payout: stake * 2 };
  return { matched, payout: 0 };
}

export function fmtCountdown(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
