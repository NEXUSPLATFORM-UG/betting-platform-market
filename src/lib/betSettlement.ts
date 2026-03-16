// Bet settlement logic — Firestore first (real-time, offline), then API fallback
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { supabase } from "@/integrations/supabase/client";

const MATCH_API_BASE = "https://fx.banda.software/ug/v2/match";
const HIGHLIGHTS_API_BASE = "https://fx.banda.software/ug/v2/highlights";
const SPORT_IDS = [1, 2, 5, 21];

export interface MatchResult {
  matchStatus: string;
  homeScore: number;
  awayScore: number;
  homeTeam: string;
  awayTeam: string;
  /** Half-time home score (captured live via tracker; null if not available). */
  htHomeScore?: number | null;
  /** Half-time away score. */
  htAwayScore?: number | null;
  /** Current match phase from BetGenius tracker (e.g. "HalfTime", "SecondHalf", "FullTime"). */
  currentPhase?: string;
}

// --- localStorage cache (last-resort offline fallback) ---
const CACHE_KEY = "betmali_match_results_cache";

function getLocalCache(): Record<string, MatchResult> {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}"); } catch { return {}; }
}

function saveToLocalCache(matchId: number, result: MatchResult) {
  const cache = getLocalCache();
  cache[String(matchId)] = result;
  const keys = Object.keys(cache);
  if (keys.length > 500) for (let i = 0; i < keys.length - 500; i++) delete cache[keys[i]];
  localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
}

function getCachedResult(matchId: number): MatchResult | null {
  return getLocalCache()[String(matchId)] || null;
}

// --- Hydrate HT scores from tracker localStorage cache (written by useLiveMatchTracker) ---
const HT_CACHE_KEY = "betmali_ht_scores_v1";
function getStoredHtScoreInternal(matchId: number): { h: number; a: number } | null {
  try {
    const cache = JSON.parse(localStorage.getItem(HT_CACHE_KEY) || "{}");
    return cache[String(matchId)] ?? null;
  } catch { return null; }
}

function withHtScore(matchId: number, result: MatchResult): MatchResult {
  const ht = getStoredHtScoreInternal(matchId);
  if (!ht) return result;
  return { ...result, htHomeScore: ht.h, htAwayScore: ht.a };
}

// --- Layer 1: Firestore match_results (synced every 2s by matchSync service) ---
async function fetchFromFirestore(matchId: number): Promise<MatchResult | null> {
  try {
    const snap = await getDoc(doc(db, "match_results", String(matchId)));
    if (!snap.exists()) return null;
    const d = snap.data();
    const result: MatchResult = {
      matchStatus: d.status || "",
      homeScore: d.homeScore ?? 0,
      awayScore: d.awayScore ?? 0,
      homeTeam: d.homeTeam || "",
      awayTeam: d.awayTeam || "",
    };
    if (isMatchFinished(result.matchStatus)) saveToLocalCache(matchId, result);
    return withHtScore(matchId, result);
  } catch { return null; }
}

// --- Layer 2: Supabase server cache ---
async function fetchFromSupabaseCache(matchId: number): Promise<MatchResult | null> {
  try {
    const { data, error } = await supabase
      .from("match_results")
      .select("*")
      .eq("match_id", matchId)
      .maybeSingle();
    if (error || !data) return null;
    const result: MatchResult = {
      matchStatus: data.match_status,
      homeScore: data.home_score,
      awayScore: data.away_score,
      homeTeam: data.home_team,
      awayTeam: data.away_team,
    };
    if (isMatchFinished(result.matchStatus)) saveToLocalCache(matchId, result);
    return withHtScore(matchId, result);
  } catch { return null; }
}

// --- Batch fetch from Supabase for multiple match IDs ---
export async function fetchBatchFromSupabase(matchIds: number[]): Promise<Record<number, MatchResult>> {
  const results: Record<number, MatchResult> = {};
  if (matchIds.length === 0) return results;
  try {
    const { data, error } = await supabase
      .from("match_results")
      .select("*")
      .in("match_id", matchIds);
    if (error || !data) return results;
    for (const row of data) {
      const base: MatchResult = {
        matchStatus: row.match_status,
        homeScore: row.home_score,
        awayScore: row.away_score,
        homeTeam: row.home_team,
        awayTeam: row.away_team,
      };
      if (isMatchFinished(row.match_status)) saveToLocalCache(row.match_id, base);
      results[row.match_id] = withHtScore(row.match_id, base);
    }
  } catch {}
  return results;
}

// --- Layer 3: match detail API ---
async function fetchFromMatchAPI(matchId: number): Promise<MatchResult | null> {
  try {
    const res = await fetch(`${MATCH_API_BASE}/${matchId}`);
    if (!res.ok) return null;
    const json = await res.json();
    const fs = json?.fixture_status;
    if (!fs) return null;
    const result: MatchResult = {
      matchStatus: (fs.status_name || fs.match_status || "").toString(),
      homeScore: parseInt(String(fs.home_score)) || 0,
      awayScore: parseInt(String(fs.away_score)) || 0,
      homeTeam: json.home_team || "",
      awayTeam: json.away_team || "",
    };
    if (isMatchFinished(result.matchStatus)) saveToLocalCache(matchId, result);
    return withHtScore(matchId, result);
  } catch { return null; }
}

// --- Layer 4: highlights scan fallback ---
async function fetchFromHighlights(matchId: number): Promise<MatchResult | null> {
  for (const sportId of SPORT_IDS) {
    for (const liveStatus of [0, 1]) {
      try {
        const url = `${HIGHLIGHTS_API_BASE}/${sportId}?page=1&per_page=50&boosted=0&highlight_market_id=0&tournament_id=0&category_id=0&upcoming=0&today=0&match_live_status=${liveStatus}`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const json = await res.json();
        const data = json?.data;
        if (!Array.isArray(data)) continue;
        const match = data.find((m: any) => m.match_id === matchId);
        if (match?.fixture_status) {
          const fs = match.fixture_status;
          const result: MatchResult = {
            matchStatus: (fs.status_name || fs.match_status || "").toString(),
            homeScore: parseInt(String(fs.home_score)) || 0,
            awayScore: parseInt(String(fs.away_score)) || 0,
            homeTeam: match.home_team || "",
            awayTeam: match.away_team || "",
          };
          if (isMatchFinished(result.matchStatus)) saveToLocalCache(matchId, result);
          return withHtScore(matchId, result);
        }
      } catch { continue; }
    }
  }
  return null;
}

/**
 * Multi-layer fetch:
 * 1. Firestore (real-time, offline-capable, shared across all users)
 * 2. localStorage (instant, offline)
 * 3. Supabase server cache
 * 4. Match detail API
 * 5. Highlights scan
 */
export async function fetchMatchResult(matchId: number): Promise<MatchResult | null> {
  // Layer 1: Firestore (kept fresh by matchSync every 2s)
  const firestoreResult = await fetchFromFirestore(matchId);
  if (firestoreResult) return firestoreResult;

  // Layer 2: localStorage
  const cached = getCachedResult(matchId);
  if (cached && isMatchFinished(cached.matchStatus)) return withHtScore(matchId, cached);

  // Layer 3: Supabase
  const supaResult = await fetchFromSupabaseCache(matchId);
  if (supaResult) return supaResult;

  // Layer 4: match API
  const apiResult = await fetchFromMatchAPI(matchId);
  if (apiResult) return apiResult;

  // Layer 5: highlights
  const hlResult = await fetchFromHighlights(matchId);
  if (hlResult) return hlResult;

  return cached || null;
}

/**
 * Trigger the server-side settle-matches edge function to proactively cache results.
 */
export async function triggerServerSettlement(): Promise<void> {
  try {
    await supabase.functions.invoke("settle-matches", { method: "POST" });
  } catch (err) {
    console.warn("[BetSettlement] Server settlement trigger failed:", err);
  }
}

export function isMatchFinished(status: string): boolean {
  const s = status.toLowerCase().replace(/[\s_-]/g, "");
  const finishedStatuses = [
    "ended","finished","closed","complete","completed",
    "ft","aet","ap","postmatch","fulltime","fulltimeover",
    "afterextratime","afterpenalties","penalty","penalties",
    "abandoned","cancelled","postponed","awarded","retired","walkover","defaulted",
  ];
  return finishedStatuses.some(f => s === f || s.includes(f));
}

/**
 * Convert a raw API match status string into a human-readable label.
 * Covers: not started, 1st half, half time, 2nd half, extra time, penalties, full time.
 */
export function formatMatchStatus(status: string): string {
  if (!status) return "Not Started";
  const s = status.toLowerCase().replace(/[\s_\-]/g, "");
  if (s === "ns" || s === "notstarted" || s === "scheduled" || s === "prematch" || s === "upcoming") return "Not Started";
  if (s === "1h" || s === "h1" || s === "firsthalf" || s === "inplay1h" || s === "1sthalf" || s === "period1") return "1st Half";
  if (s === "ht" || s === "halftime" || s === "halftimelive" || s === "halftimebreak") return "Half Time";
  if (s === "2h" || s === "h2" || s === "secondhalf" || s === "inplay2h" || s === "2ndhalf" || s === "period2") return "2nd Half";
  if (s === "et" || s === "et1" || s === "et2" || s === "extratime" || s.includes("extratime") || s === "aet") return "Extra Time";
  if (s === "pen" || s === "penalties" || s === "penalty" || s === "ap") return "Penalties";
  if (isMatchFinished(status)) return "Full Time";
  if (s.includes("live") || s.includes("inplay") || s.includes("inprogress") || s.includes("playing")) return "Live";
  return status;
}

/**
 * Market name patterns (lowercase) that the settlement resolver CANNOT correctly decide
 * even with the BetGenius live tracker providing scores and phase data.
 *
 * Markets that ARE now supported (via live HT scores from the tracker):
 *   Half-time Result, HT Correct Score, HT Double Chance, HT Total Goals (Bands),
 *   HT Exact Goals, HT Odd/Even, HT Winning Margin, HT Draw No Bet, HT Clean Sheet,
 *   HT Win To Nil, HT Home/Away Total Goals (Bands), HT Home/Away Exact Goals,
 *   Second Half Result/Correct Score/Total Goals/Exact/Odd-Even/Winning Margin/etc.,
 *   Win Both Halves, Win Either Half, Score In Both Halves (all team variants),
 *   Half-time Result and Total Goals Over/Under, Second Half Result and Total Goals Over/Under
 *
 * Blocked categories (cannot resolve even with live tracker):
 *   corners, cards/bookings, shots, scorer markets, intermediate result at specific minute,
 *   first-goal timing, HT/FT combo result, half-of-first-goal, team-with-most-booking-points.
 */
export const UNSUPPORTED_MARKET_PATTERNS: string[] = [
  // Scorer / goalscorer markets
  "scorer", "goalscorer", "goal scorer", "to score", "player to score",
  // Corners (no corner data)
  "corner",
  // Cards / bookings (no card data)
  "card", "booking", "booked", "carded",
  // Shots / attack stats
  "shot",
  // Intermediate result at specific minute (no minute-by-minute score history)
  "result after",
  // First goal timing (no event timing data)
  "first goal time",
  // Half of first goal
  "half of first goal",
  // Tennis / Basketball period markets we cannot resolve
  "first set winner", "first quarter winner",
  // Method of victory
  "method of victory",
  // HT/FT combo market (half-time result / full-time result – 9 outcomes, too complex)
  "ht/ft", "half-time/full-time", "halftime/fulltime",
  // Highest scoring half (needs per-half goals logged at both transitions)
  "highest scoring half",
  // Team with most booking points
  "team with most booking",
];

/**
 * Parse a band-range pick like "0 - 1", "2 - 3", "4 - 6", "7 - 0".
 * Returns [low, high] where high === 0 means "low or more" (no upper limit).
 * Returns null if the string doesn't match the pattern.
 */
function parseBand(str: string): [number, number] | null {
  const m = str.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
  if (m) return [parseInt(m[1]), parseInt(m[2])];
  // Handle "4+" / "4 +" format
  const plus = str.trim().match(/^(\d+)\s*\+$/);
  if (plus) return [parseInt(plus[1]), 0];
  return null;
}

function inBand(value: number, band: [number, number]): boolean {
  const [low, high] = band;
  if (high === 0) return value >= low; // no upper bound
  return value >= low && value <= high;
}

/**
 * Resolve a bet selection against a match result.
 *
 * Full-time markets are settled once the match is finished.
 * Half-time markets are settled as soon as the HT score is available
 * (captured by useLiveMatchTracker at the moment of phase transition).
 * Second-half / cross-half markets require both a finished match AND
 * a captured HT score.
 *
 * Supported market families:
 *   1X2, Double Chance, BTTS, Over/Under, Draw No Bet, Odd/Even, Correct Score,
 *   Total Goals Bands, Clean Sheet, Winning Margin, Win To Nil, Either Team To Win,
 *   Home/Away Team No Bet, Home/Away Exact Goals, Handicap,
 *   Half-time Result/Correct Score/Double Chance/Total Goals/Exact/Odd-Even/
 *     Winning Margin/Draw No Bet/Clean Sheet/Win To Nil/Home+Away Totals,
 *   Second Half Result/Correct Score/Total Goals/Exact/Odd-Even/Winning Margin/
 *     Clean Sheet/Win To Nil/Home+Away Totals,
 *   Win Both Halves, Win Either Half, Score In Both Halves (all team variants),
 *   Half-time Result & Total Goals Over/Under, Second Half Result & Total Goals Over/Under,
 *   Tennis: Set Betting / Total Games / Total Rounds
 */
export function resolveSelection(
  selection: string,
  result: MatchResult
): "won" | "lost" | "pending" {

  const h = result.homeScore;
  const a = result.awayScore;
  const total = h + a;
  const sel = selection.trim();
  const selLower = sel.toLowerCase();

  // ── HT score availability ────────────────────────────────────────────────
  const htAvail =
    result.htHomeScore !== null && result.htHomeScore !== undefined &&
    result.htAwayScore !== null && result.htAwayScore !== undefined;
  const htH     = htAvail ? (result.htHomeScore as number) : 0;
  const htA     = htAvail ? (result.htAwayScore as number) : 0;
  const htTotal = htH + htA;
  // 2nd half scores (only meaningful once match is finished)
  const h2H     = h - htH;
  const h2A     = a - htA;
  const h2Total = h2H + h2A;

  const ftFinished          = isMatchFinished(result.matchStatus);
  const secondHalfSettleable = ftFinished && htAvail;

  // ── Extract the pick portion ──────────────────────────────────────────────
  // e.g. "1 X 2 - 1" → pick = "1", "Winning Margin - Brentford by 2" → pick = "Brentford by 2"
  const dashIdx = sel.lastIndexOf(" - ");
  const pick     = dashIdx >= 0 ? sel.substring(dashIdx + 3).trim() : sel;
  const pickLow  = pick.toLowerCase();

  // ── Helpers ───────────────────────────────────────────────────────────────
  function resolveResult(hg: number, ag: number, p: string): "won" | "lost" | "pending" {
    if (p === "1") return hg > ag ? "won" : "lost";
    if (p === "x" || p === "draw") return hg === ag ? "won" : "lost";
    if (p === "2") return ag > hg ? "won" : "lost";
    return "pending";
  }
  function resolveDoubleChance(hg: number, ag: number, p: string): "won" | "lost" | "pending" {
    if (p === "1 or x" || p === "1x" || p === "home or draw") return hg >= ag ? "won" : "lost";
    if (p === "1 or 2" || p === "12" || p === "home or away") return hg !== ag ? "won" : "lost";
    if (p === "x or 2" || p === "x2" || p === "draw or away") return ag >= hg ? "won" : "lost";
    return "pending";
  }
  function resolveDrawNoBet(hg: number, ag: number, p: string): "won" | "lost" | "pending" {
    if (p === "1") return hg > ag ? "won" : hg === ag ? "pending" : "lost";
    if (p === "2") return ag > hg ? "won" : hg === ag ? "pending" : "lost";
    return "pending";
  }
  function resolveOddEven(val: number, p: string): "won" | "lost" | "pending" {
    if (p === "odd")  return val % 2 !== 0 ? "won" : "lost";
    if (p === "even") return val % 2 === 0 ? "won" : "lost";
    return "pending";
  }
  function resolveCorrectScore(hg: number, ag: number, p: string): "won" | "lost" | "pending" {
    const m = p.match(/(\d+)\s*[:\-]\s*(\d+)/);
    if (m) return (hg === parseInt(m[1]) && ag === parseInt(m[2])) ? "won" : "lost";
    return "pending";
  }
  function resolveWinToNil(hg: number, ag: number, p: string): "won" | "lost" | "pending" {
    if (p === "1" || p === "yes") return (hg > 0 && ag === 0) ? "won" : "lost";
    if (p === "2")                return (ag > 0 && hg === 0) ? "won" : "lost";
    if (p === "no")               return ((hg > 0 && ag === 0) || (ag > 0 && hg === 0)) ? "lost" : "won";
    return "pending";
  }
  function resolveCleanSheet(hg: number, ag: number, p: string, isHome: boolean, isAway: boolean): "won" | "lost" | "pending" {
    if (isHome) {
      if (p === "yes") return ag === 0 ? "won" : "lost";
      if (p === "no")  return ag !== 0 ? "won" : "lost";
    }
    if (isAway) {
      if (p === "yes") return hg === 0 ? "won" : "lost";
      if (p === "no")  return hg !== 0 ? "won" : "lost";
    }
    // Generic (pick 1 = home clean sheet, pick 2 = away clean sheet)
    if (p === "1") return ag === 0 ? "won" : "lost";
    if (p === "2") return hg === 0 ? "won" : "lost";
    if (p === "yes") return (hg === 0 || ag === 0) ? "won" : "lost";
    if (p === "no")  return (hg > 0 && ag > 0) ? "won" : "lost";
    return "pending";
  }
  function resolveWinningMargin(hg: number, ag: number, p: string, homeNameL: string, awayNameL: string): "won" | "lost" | "pending" {
    if (p === "score draw") return (hg === ag && hg > 0) ? "won" : "lost";
    if (p === "no goal")    return (hg === 0 && ag === 0) ? "won" : "lost";
    const by4Plus = p.match(/by\s*4\+/);
    const byN     = p.match(/by\s*(\d+)/);
    if (by4Plus || byN) {
      const isHome  = homeNameL ? p.includes(homeNameL) : false;
      const isAway  = awayNameL ? p.includes(awayNameL) : false;
      const margin  = isHome ? hg - ag : isAway ? ag - hg : Math.abs(hg - ag);
      if (by4Plus) return margin >= 4 ? "won" : "lost";
      if (byN)     return margin === parseInt(byN[1]) ? "won" : "lost";
    }
    return "pending";
  }
  function resolveTeamTotalBand(goals: number, p: string): "won" | "lost" | "pending" {
    const band = parseBand(p);
    if (band) return inBand(goals, band) ? "won" : "lost";
    const m = p.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (goals > parseFloat(m[2]) ? "won" : "lost") : (goals < parseFloat(m[2]) ? "won" : "lost");
    return "pending";
  }

  // ── HALF-TIME MARKET BLOCK ────────────────────────────────────────────────
  // Detect half-time market names:
  const isHtMarket = selLower.includes("half-time") || selLower.includes("halftime") ||
                     selLower.includes("half time");

  if (isHtMarket) {
    // Can only settle once we have the HT score
    if (!htAvail) return "pending";

    const homeL = result.homeTeam.toLowerCase();
    const awayL = result.awayTeam.toLowerCase();

    // Half-time Result
    if (selLower.includes("half-time result") || selLower.includes("halftime result") || selLower.includes("half time result")) {
      return resolveResult(htH, htA, pickLow);
    }
    // Half-time Correct Score
    if (selLower.includes("half-time correct score") || selLower.includes("half-time exact score")) {
      return resolveCorrectScore(htH, htA, pickLow);
    }
    // Half-time Double Chance
    if (selLower.includes("half-time double chance")) {
      return resolveDoubleChance(htH, htA, pickLow);
    }
    // Half-time Draw No Bet
    if (selLower.includes("half-time draw no bet")) {
      return resolveDrawNoBet(htH, htA, pickLow);
    }
    // Half-time Total Goals (Bands) / Exact Number of Goals / Odd or Even
    if (selLower.includes("half-time total goals") || selLower.includes("half time total goals")) {
      const band = parseBand(pick);
      if (band) return inBand(htTotal, band) ? "won" : "lost";
    }
    if (selLower.includes("half-time exact number of goals") || selLower.includes("half time exact number")) {
      const exact = parseInt(pick, 10);
      if (!isNaN(exact)) return htTotal === exact ? "won" : "lost";
    }
    if ((selLower.includes("half-time") || selLower.includes("half time")) &&
        (selLower.includes("odd or even") || selLower.includes("odd/even"))) {
      if (!selLower.includes("home") && !selLower.includes("away")) {
        return resolveOddEven(htTotal, pickLow);
      }
      if (selLower.includes("home")) return resolveOddEven(htH, pickLow);
      if (selLower.includes("away")) return resolveOddEven(htA, pickLow);
    }
    // Half-time Winning Margin
    if (selLower.includes("half-time winning margin") || selLower.includes("half time winning margin")) {
      return resolveWinningMargin(htH, htA, pickLow, homeL, awayL);
    }
    // Half-time Clean Sheet
    if (selLower.includes("half-time clean sheet") || selLower.includes("half time clean sheet")) {
      const isHomeCs = selLower.includes("home");
      const isAwayCs = selLower.includes("away");
      return resolveCleanSheet(htH, htA, pickLow, isHomeCs, isAwayCs);
    }
    // Half-time Win To Nil
    if (selLower.includes("win to nil") || selLower.includes("to win to nil")) {
      if (selLower.includes("home")) {
        if (pickLow === "yes") return (htH > htA && htA === 0) ? "won" : "lost";
        if (pickLow === "no")  return (htH > htA && htA === 0) ? "lost" : "won";
      }
      if (selLower.includes("away")) {
        if (pickLow === "yes") return (htA > htH && htH === 0) ? "won" : "lost";
        if (pickLow === "no")  return (htA > htH && htH === 0) ? "lost" : "won";
      }
      return resolveWinToNil(htH, htA, pickLow);
    }
    // Half-time Home/Away Team Exact Number of Goals
    if (selLower.includes("home team exact") || selLower.includes("home exact")) {
      const ex = parseInt(pick, 10);
      if (!isNaN(ex)) return htH === ex ? "won" : "lost";
    }
    if (selLower.includes("away team exact") || selLower.includes("away exact")) {
      const ex = parseInt(pick, 10);
      if (!isNaN(ex)) return htA === ex ? "won" : "lost";
    }
    // Half-time Home/Away Team Total Goals (Bands)
    if (selLower.includes("home team total goals") || selLower.includes("home team total")) {
      return resolveTeamTotalBand(htH, pickLow);
    }
    if (selLower.includes("away team total goals") || selLower.includes("away team total")) {
      return resolveTeamTotalBand(htA, pickLow);
    }
    // Half-time Result and Total Goals Over/Under
    if (selLower.includes("result and total goals") || selLower.includes("result & total")) {
      // pick format: e.g. "1 and over 1.5" / "Home or Draw and Under 1.5"
      const resultPick = pickLow.replace(/and.*$/, "").trim();
      const ouMatch2   = pickLow.match(/(over|under)\s*([\d.]+)/);
      const resultOk   = resolveDoubleChance(htH, htA, resultPick) === "won" ||
                         resolveResult(htH, htA, resultPick) === "won";
      if (ouMatch2) {
        const line2   = parseFloat(ouMatch2[2]);
        const totalOk = ouMatch2[1] === "over" ? htTotal > line2 : htTotal < line2;
        return (resultOk && totalOk) ? "won" : "lost";
      }
    }

    // Generic HT fallback: use 1/X/2 resolution
    return resolveResult(htH, htA, pickLow);
  }

  // ── For all NON-HT markets, full-time score must be final ─────────────────
  if (!ftFinished) return "pending";

  // ── Direct quick-pick shortcuts (homepage bet slip) ───────────────────────
  if (sel === "1") return h > a ? "won" : "lost";
  if (sel === "X" || sel === "x") return h === a ? "won" : "lost";
  if (sel === "2") return a > h ? "won" : "lost";
  if (selLower === "yes" || selLower === "g-g yes") return (h > 0 && a > 0) ? "won" : "lost";
  if (selLower === "no"  || selLower === "g-g no")  return (h > 0 && a > 0) ? "lost" : "won";
  if (selLower === "1 or x" || selLower === "1x") return h >= a ? "won" : "lost";
  if (selLower === "1 or 2" || selLower === "12") return h !== a ? "won" : "lost";
  if (selLower === "x or 2" || selLower === "x2") return a >= h ? "won" : "lost";

  // ── Over/Under standalone ─────────────────────────────────────────────────
  const ouStandalone = selLower.match(/^(over|under)\s*([\d.]+)$/);
  if (ouStandalone) {
    const line = parseFloat(ouStandalone[2]);
    return ouStandalone[1] === "over" ? (total > line ? "won" : "lost") : (total < line ? "won" : "lost");
  }

  // ── 1X2 / Match Result / Full Time Result / Money Line ───────────────────
  if (
    selLower.includes("1 x 2") || selLower.includes("match result") ||
    selLower.includes("full time result") || selLower.includes("money line") ||
    selLower.includes("full-time result")
  ) {
    if (pick === "1") return h > a ? "won" : "lost";
    if (pickLow === "x" || pickLow === "draw") return h === a ? "won" : "lost";
    if (pick === "2") return a > h ? "won" : "lost";
  }

  // ── Double Chance ─────────────────────────────────────────────────────────
  // Note: "Double Chance & Over/Under" combos are already blocked by UNSUPPORTED
  if (selLower.includes("double chance")) {
    if (pickLow === "1 or x" || pickLow === "1x" || pickLow === "home or draw") return h >= a ? "won" : "lost";
    if (pickLow === "1 or 2" || pickLow === "12" || pickLow === "home or away") return h !== a ? "won" : "lost";
    if (pickLow === "x or 2" || pickLow === "x2" || pickLow === "draw or away") return a >= h ? "won" : "lost";
  }

  // ── BTTS / Both Teams To Score / GG-NG ───────────────────────────────────
  if (
    selLower.includes("both teams") || selLower.includes("btts") ||
    selLower.includes("gg/ng") || selLower.includes("gg / ng") ||
    selLower.includes("both to score")
  ) {
    const bothScored = h > 0 && a > 0;
    if (pickLow === "yes" || pickLow === "gg") return bothScored ? "won" : "lost";
    if (pickLow === "no"  || pickLow === "ng") return !bothScored ? "won" : "lost";
  }

  // ── Draw No Bet ───────────────────────────────────────────────────────────
  if (selLower.includes("draw no bet") && !selLower.includes("home") && !selLower.includes("away")) {
    if (pick === "1") return h > a ? "won" : h === a ? "pending" : "lost";
    if (pick === "2") return a > h ? "won" : h === a ? "pending" : "lost";
  }

  // ── Home Team No Bet (like Draw No Bet but home perspective) ─────────────
  if (selLower.includes("home team no bet") || selLower.includes("home no bet")) {
    // Bet on home team to win; draw → refund (pending); away win → lost
    if (pick === "1" || pickLow === "yes" || pickLow === "home") return h > a ? "won" : h === a ? "pending" : "lost";
  }

  // ── Away Team No Bet ──────────────────────────────────────────────────────
  if (selLower.includes("away team no bet") || selLower.includes("away no bet")) {
    if (pick === "2" || pickLow === "yes" || pickLow === "away") return a > h ? "won" : h === a ? "pending" : "lost";
  }

  // ── Odd / Even (total goals) ──────────────────────────────────────────────
  if (
    (selLower.includes("odd") && selLower.includes("even") && !selLower.includes("home") && !selLower.includes("away")) ||
    selLower.includes("odd/even") || selLower.includes("odd / even") || selLower.includes("odd or even total")
  ) {
    if (pickLow === "odd")  return total % 2 !== 0 ? "won" : "lost";
    if (pickLow === "even") return total % 2 === 0 ? "won" : "lost";
  }

  // ── Home Team Odd / Even Goals ────────────────────────────────────────────
  if (selLower.includes("home team") && (selLower.includes("odd") || selLower.includes("even")) && selLower.includes("goal")) {
    if (pickLow === "odd")  return h % 2 !== 0 ? "won" : "lost";
    if (pickLow === "even") return h % 2 === 0 ? "won" : "lost";
  }

  // ── Away Team Odd / Even Goals ────────────────────────────────────────────
  if (selLower.includes("away team") && (selLower.includes("odd") || selLower.includes("even")) && selLower.includes("goal")) {
    if (pickLow === "odd")  return a % 2 !== 0 ? "won" : "lost";
    if (pickLow === "even") return a % 2 === 0 ? "won" : "lost";
  }

  // ── Correct Score / Exact Score ───────────────────────────────────────────
  if (selLower.includes("correct score") || selLower.includes("exact score")) {
    const scoreMatch = pick.match(/(\d+)\s*[:\-]\s*(\d+)/);
    if (scoreMatch) {
      return (h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2])) ? "won" : "lost";
    }
  }

  // ── Over/Under when embedded in a market name ─────────────────────────────
  // e.g. "Away Team Total Shots on Target Over/Under +3.5 - Over 3.5" is blocked already
  // This covers: "Over 2.5 Goals - Over" etc.
  const ouInPick = pickLow.match(/^(over|under)\s*([\d.]+)$/);
  if (ouInPick) {
    const line = parseFloat(ouInPick[2]);
    // Decide which score to compare based on market name
    if (selLower.includes("home")) {
      return ouInPick[1] === "over" ? (h > line ? "won" : "lost") : (h < line ? "won" : "lost");
    }
    if (selLower.includes("away")) {
      return ouInPick[1] === "over" ? (a > line ? "won" : "lost") : (a < line ? "won" : "lost");
    }
    return ouInPick[1] === "over" ? (total > line ? "won" : "lost") : (total < line ? "won" : "lost");
  }

  // Also handle "+N.N" / "-N.N" style specifiers in the full selection line
  const ouLine = selLower.match(/(?:over|under)\s*\+?([\d.]+)/);
  if (ouLine && (selLower.includes("over") || selLower.includes("under"))) {
    const line = parseFloat(ouLine[1]);
    const isOver = selLower.includes("over");
    if (selLower.includes("home team") || (selLower.includes("home") && !selLower.includes("away"))) {
      return isOver ? (h > line ? "won" : "lost") : (h < line ? "won" : "lost");
    }
    if (selLower.includes("away team") || (selLower.includes("away") && !selLower.includes("home"))) {
      return isOver ? (a > line ? "won" : "lost") : (a < line ? "won" : "lost");
    }
    return isOver ? (total > line ? "won" : "lost") : (total < line ? "won" : "lost");
  }

  // ── Handicap ──────────────────────────────────────────────────────────────
  const hcMatch = selLower.match(/handicap.*?(-?\d+(?:\.\d+)?)/);
  if (hcMatch && pick) {
    const handicap = parseFloat(hcMatch[1]);
    const adjH = h + handicap;
    if (pick === "1") return adjH > a ? "won" : adjH === a ? "pending" : "lost";
    if (pick === "2") return (a - handicap) > h ? "won" : "lost";
  }

  // ── Total Goals (Bands) ───────────────────────────────────────────────────
  // Market names: "Total Goals (Bands)", "Total Goals Bands"
  // Outcome picks: "0 - 1", "2 - 3", "4 - 6", "7 - 0"
  if (selLower.includes("total goals") && (selLower.includes("band") || selLower.includes("exact"))) {
    const band = parseBand(pick);
    if (band) return inBand(total, band) ? "won" : "lost";
  }

  // ── Exact Number of Goals (total) ─────────────────────────────────────────
  if (
    selLower.includes("exact number of goals") &&
    !selLower.includes("home") && !selLower.includes("away")
  ) {
    const exact = parseInt(pick, 10);
    if (!isNaN(exact)) return total === exact ? "won" : "lost";
  }

  // ── Home Team Exact Number of Goals ──────────────────────────────────────
  if (selLower.includes("home team exact") || selLower.includes("home exact number")) {
    const exact = parseInt(pick, 10);
    if (!isNaN(exact)) return h === exact ? "won" : "lost";
  }

  // ── Away Team Exact Number of Goals ──────────────────────────────────────
  if (selLower.includes("away team exact") || selLower.includes("away exact number")) {
    const exact = parseInt(pick, 10);
    if (!isNaN(exact)) return a === exact ? "won" : "lost";
  }

  // ── Home Team Total Goals (bands + over/under) ────────────────────────────
  if (selLower.includes("home team total") || (selLower.includes("home total") && !selLower.includes("away"))) {
    // Bands format: "0 - 1", "2 - 3", "4 - 0"
    const band = parseBand(pick);
    if (band) return inBand(h, band) ? "won" : "lost";
    // Over/Under format
    const m = pickLow.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (h > parseFloat(m[2]) ? "won" : "lost") : (h < parseFloat(m[2]) ? "won" : "lost");
  }

  // ── Away Team Total Goals (bands + over/under) ────────────────────────────
  if (selLower.includes("away team total") || (selLower.includes("away total") && !selLower.includes("home"))) {
    const band = parseBand(pick);
    if (band) return inBand(a, band) ? "won" : "lost";
    const m = pickLow.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (a > parseFloat(m[2]) ? "won" : "lost") : (a < parseFloat(m[2]) ? "won" : "lost");
  }

  // ── Clean Sheet ───────────────────────────────────────────────────────────
  // "Clean Sheet - 1"  → home team keeps clean sheet (away scored 0)
  // "Clean Sheet - 2"  → away team keeps clean sheet (home scored 0)
  // "Home Team Clean Sheet - Yes/No"  → away score = 0
  // "Away Team Clean Sheet - Yes/No"  → home score = 0
  if (selLower.includes("clean sheet")) {
    if (selLower.includes("home team clean sheet") || selLower.includes("home clean sheet")) {
      // Home team has a clean sheet when the away side didn't score
      if (pickLow === "yes") return a === 0 ? "won" : "lost";
      if (pickLow === "no")  return a !== 0 ? "won" : "lost";
    }
    if (selLower.includes("away team clean sheet") || selLower.includes("away clean sheet")) {
      if (pickLow === "yes") return h === 0 ? "won" : "lost";
      if (pickLow === "no")  return h !== 0 ? "won" : "lost";
    }
    // Generic: pick "1" means home keeps clean sheet
    if (pick === "1") return a === 0 ? "won" : "lost";
    if (pick === "2") return h === 0 ? "won" : "lost";
    if (pickLow === "yes") {
      // Ambiguous but favour: either team kept clean sheet
      return (h === 0 || a === 0) ? "won" : "lost";
    }
    if (pickLow === "no") return (h > 0 && a > 0) ? "won" : "lost";
  }

  // ── Win To Nil ────────────────────────────────────────────────────────────
  if (selLower.includes("win to nil") || selLower.includes("to win to nil")) {
    // "Home Team To Win To Nil Yes/No"
    if (selLower.includes("home team")) {
      if (pickLow === "yes") return (h > a && a === 0) ? "won" : "lost";
      if (pickLow === "no")  return (h > a && a === 0) ? "lost" : "won";
    }
    if (selLower.includes("away team")) {
      if (pickLow === "yes") return (a > h && h === 0) ? "won" : "lost";
      if (pickLow === "no")  return (a > h && h === 0) ? "lost" : "won";
    }
    // Generic picks
    if (pick === "1" || pickLow === "yes") return (h > 0 && a === 0) ? "won" : "lost";
    if (pick === "2")  return (a > 0 && h === 0) ? "won" : "lost";
    if (pickLow === "no") return ((h > 0 && a === 0) || (a > 0 && h === 0)) ? "lost" : "won";
  }

  // ── Winning Margin ────────────────────────────────────────────────────────
  // Outcomes like: "Home by 1", "Home by 2", "Home by 3", "Home by 4+",
  //                "Away by 1" etc., "Score Draw", "No Goal"
  if (selLower.includes("winning margin")) {
    if (pickLow === "score draw") return (h === a && h > 0) ? "won" : "lost";
    if (pickLow === "no goal")    return (h === 0 && a === 0) ? "won" : "lost";

    // Determine if home or away team is referenced by matching team names
    const homeNameL = result.homeTeam.toLowerCase();
    const awayNameL = result.awayTeam.toLowerCase();
    const isHomeSide = homeNameL && pickLow.includes(homeNameL);
    const isAwaySide = awayNameL && pickLow.includes(awayNameL);

    const by4Plus = pickLow.match(/by\s*4\+/);
    const byN     = pickLow.match(/by\s*(\d+)/);

    if (by4Plus || byN) {
      let winMargin: number;
      if (isHomeSide)       winMargin = h - a;
      else if (isAwaySide)  winMargin = a - h;
      else                  winMargin = Math.abs(h - a); // fallback

      if (by4Plus) return winMargin >= 4 ? "won" : "lost";
      if (byN) {
        const margin = parseInt(byN[1]);
        return winMargin === margin ? "won" : "lost";
      }
    }
  }

  // ── Either Team To Win Yes/No ─────────────────────────────────────────────
  if (selLower.includes("either team to win")) {
    if (pickLow === "yes") return h !== a ? "won" : "lost";
    if (pickLow === "no")  return h === a ? "won" : "lost";
  }

  // ── Tennis: Set Betting ───────────────────────────────────────────────────
  if (selLower.includes("set betting") || selLower.includes("set winner")) {
    const scoreMatch = pick.match(/(\d+)\s*[-:]\s*(\d+)/);
    if (scoreMatch) {
      return (h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2])) ? "won" : "lost";
    }
  }

  // ── Tennis / Basketball: Total Games / Total Rounds ───────────────────────
  if (selLower.includes("total games") || selLower.includes("total rounds")) {
    const m = pickLow.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (total > parseFloat(m[2]) ? "won" : "lost") : (total < parseFloat(m[2]) ? "won" : "lost");
  }

  // ── SECOND-HALF MARKET BLOCK ─────────────────────────────────────────────
  const isSecondHalfMarket = selLower.includes("second half");

  if (isSecondHalfMarket) {
    if (!secondHalfSettleable) return "pending"; // Need FT + HT score

    const homeL = result.homeTeam.toLowerCase();
    const awayL = result.awayTeam.toLowerCase();

    if (selLower.includes("second half result"))            return resolveResult(h2H, h2A, pickLow);
    if (selLower.includes("second half correct score"))     return resolveCorrectScore(h2H, h2A, pickLow);
    if (selLower.includes("second half draw no bet"))       return resolveDrawNoBet(h2H, h2A, pickLow);
    if (selLower.includes("second half winning margin"))    return resolveWinningMargin(h2H, h2A, pickLow, homeL, awayL);
    if (selLower.includes("second half exact number of goals")) {
      const ex = parseInt(pick, 10);
      if (!isNaN(ex)) return h2Total === ex ? "won" : "lost";
    }
    if (selLower.includes("second half total goals")) {
      const band = parseBand(pick);
      if (band) return inBand(h2Total, band) ? "won" : "lost";
    }
    if (selLower.includes("odd or even") || selLower.includes("odd/even")) {
      if (selLower.includes("home"))  return resolveOddEven(h2H, pickLow);
      if (selLower.includes("away"))  return resolveOddEven(h2A, pickLow);
      return resolveOddEven(h2Total, pickLow);
    }
    if (selLower.includes("home team clean sheet") || selLower.includes("home clean sheet")) {
      if (pickLow === "yes") return h2A === 0 ? "won" : "lost";
      if (pickLow === "no")  return h2A !== 0 ? "won" : "lost";
    }
    if (selLower.includes("away team clean sheet") || selLower.includes("away clean sheet")) {
      if (pickLow === "yes") return h2H === 0 ? "won" : "lost";
      if (pickLow === "no")  return h2H !== 0 ? "won" : "lost";
    }
    if (selLower.includes("home team to win to nil") || selLower.includes("home team win to nil")) {
      if (pickLow === "yes") return (h2H > 0 && h2A === 0) ? "won" : "lost";
      if (pickLow === "no")  return (h2H > 0 && h2A === 0) ? "lost" : "won";
    }
    if (selLower.includes("away team to win to nil") || selLower.includes("away team win to nil")) {
      if (pickLow === "yes") return (h2A > 0 && h2H === 0) ? "won" : "lost";
      if (pickLow === "no")  return (h2A > 0 && h2H === 0) ? "lost" : "won";
    }
    if (selLower.includes("home team total goals") || selLower.includes("home team total")) {
      return resolveTeamTotalBand(h2H, pickLow);
    }
    if (selLower.includes("away team total goals") || selLower.includes("away team total")) {
      return resolveTeamTotalBand(h2A, pickLow);
    }
    // Second Half Result and Total Goals Over/Under
    if (selLower.includes("result and total goals") || selLower.includes("result & total")) {
      const resultPick = pickLow.replace(/and.*$/, "").trim();
      const ouMatch2   = pickLow.match(/(over|under)\s*([\d.]+)/);
      const resultOk   = resolveDoubleChance(h2H, h2A, resultPick) === "won" ||
                         resolveResult(h2H, h2A, resultPick) === "won";
      if (ouMatch2) {
        const line2   = parseFloat(ouMatch2[2]);
        const totalOk = ouMatch2[1] === "over" ? h2Total > line2 : h2Total < line2;
        return (resultOk && totalOk) ? "won" : "lost";
      }
    }
    // Fallback: try 1/X/2 on 2H scores
    return resolveResult(h2H, h2A, pickLow);
  }

  // ── CROSS-HALF MARKET BLOCK ───────────────────────────────────────────────
  // Win Both Halves, Win Either Half, Score In Both Halves
  // All require a finished match AND captured HT score.

  if (selLower.includes("win both halves") || selLower.includes("to win both halves")) {
    if (!secondHalfSettleable) return "pending";
    const homeWonH1 = htH > htA;  const awayWonH1 = htA > htH;
    const homeWonH2 = h2H > h2A;  const awayWonH2 = h2A > h2H;
    if (selLower.includes("home team") || selLower.includes("home win both")) {
      const winsBoth = homeWonH1 && homeWonH2;
      if (pickLow === "yes") return winsBoth ? "won" : "lost";
      if (pickLow === "no")  return !winsBoth ? "won" : "lost";
      return winsBoth ? "won" : "lost";
    }
    if (selLower.includes("away team") || selLower.includes("away win both")) {
      const winsBoth = awayWonH1 && awayWonH2;
      if (pickLow === "yes") return winsBoth ? "won" : "lost";
      if (pickLow === "no")  return !winsBoth ? "won" : "lost";
      return winsBoth ? "won" : "lost";
    }
    // Generic pick "1" = home wins both, "2" = away wins both
    if (pick === "1") return (homeWonH1 && homeWonH2) ? "won" : "lost";
    if (pick === "2") return (awayWonH1 && awayWonH2) ? "won" : "lost";
  }

  if (selLower.includes("win either half") || selLower.includes("to win either half")) {
    if (!secondHalfSettleable) return "pending";
    const homeWonH1 = htH > htA;  const awayWonH1 = htA > htH;
    const homeWonH2 = h2H > h2A;  const awayWonH2 = h2A > h2H;
    if (selLower.includes("home team")) {
      const winsEither = homeWonH1 || homeWonH2;
      if (pickLow === "yes") return winsEither ? "won" : "lost";
      if (pickLow === "no")  return !winsEither ? "won" : "lost";
      return winsEither ? "won" : "lost";
    }
    if (selLower.includes("away team")) {
      const winsEither = awayWonH1 || awayWonH2;
      if (pickLow === "yes") return winsEither ? "won" : "lost";
      if (pickLow === "no")  return !winsEither ? "won" : "lost";
      return winsEither ? "won" : "lost";
    }
    if (pick === "1") return (homeWonH1 || homeWonH2) ? "won" : "lost";
    if (pick === "2") return (awayWonH1 || awayWonH2) ? "won" : "lost";
  }

  if (selLower.includes("score in both halves")) {
    if (!secondHalfSettleable) return "pending";
    // "Score In Both Halves" by team: did the team score in EACH half?
    if (selLower.includes("home team") || pick === "1") {
      return (htH > 0 && h2H > 0) ? "won" : "lost";
    }
    if (selLower.includes("away team") || pick === "2") {
      return (htA > 0 && h2A > 0) ? "won" : "lost";
    }
    // Generic: either team scored in both halves (uncommon but safe fallback)
    return ((htH > 0 && h2H > 0) || (htA > 0 && h2A > 0)) ? "won" : "lost";
  }

  // ── Generic fallback using the extracted pick ─────────────────────────────
  if (pick === "1") return h > a ? "won" : "lost";
  if (pickLow === "x" || pickLow === "draw") return h === a ? "won" : "lost";
  if (pick === "2") return a > h ? "won" : "lost";
  if (pickLow === "home" || pickLow === "player 1") return h > a ? "won" : "lost";
  if (pickLow === "away" || pickLow === "player 2") return a > h ? "won" : "lost";

  return "pending";
}

/**
 * Check if a raw status string indicates the match is currently live (in progress).
 */
function isMatchLive(status: string): boolean {
  const s = status.toLowerCase().replace(/[\s_\-]/g, "");
  if (!s || s === "ns" || s === "notstarted" || s === "scheduled" || s === "prematch" || s === "upcoming") return false;
  if (isMatchFinished(status)) return false;
  return true;
}

/**
 * Calculate cashout amount for a pending bet.
 * Accepts optional live scores to lock cashout when pending matches are losing.
 *
 * @param stake - original stake amount
 * @param matches - bet match entries with their odds, status, selection, and matchId
 * @param liveScores - optional map of matchId -> current live MatchResult
 */
export function calculateCashout(
  stake: number,
  matches: { odds: number; status: string; selection?: string; matchId?: number }[],
  liveScores?: Record<number, MatchResult>
): number {
  const anyLost = matches.some(m => m.status === "lost");
  if (anyLost) return 0;

  // Lock cashout if any live pending match is currently going against the bet
  if (liveScores) {
    for (const m of matches) {
      if (m.status !== "pending" || !m.matchId || !m.selection) continue;
      const score = liveScores[m.matchId];
      if (!score) continue;
      if (!isMatchLive(score.matchStatus)) continue;

      // Temporarily treat the current live score as the final score
      // to see if the selection would lose at this moment
      const simulatedResult: MatchResult = { ...score, matchStatus: "FT" };
      const liveOutcome = resolveSelection(m.selection, simulatedResult);
      if (liveOutcome === "lost") return 0;
    }
  }

  const allPending = matches.every(m => m.status === "pending");
  if (allPending) return Math.floor(stake * 0.8);

  const wonOddsProduct = matches
    .filter(m => m.status === "won")
    .reduce((acc, m) => acc * m.odds, 1);
  const pendingCount = matches.filter(m => m.status === "pending").length;
  const settledRatio = (matches.length - pendingCount) / matches.length;
  const discountFactor = 0.6 + (settledRatio * 0.3);

  return Math.floor(stake * wonOddsProduct * discountFactor);
}
