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
    return result;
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
    return result;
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
      results[row.match_id] = {
        matchStatus: row.match_status,
        homeScore: row.home_score,
        awayScore: row.away_score,
        homeTeam: row.home_team,
        awayTeam: row.away_team,
      };
      if (isMatchFinished(row.match_status)) saveToLocalCache(row.match_id, results[row.match_id]);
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
    return result;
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
          return result;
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
  if (cached && isMatchFinished(cached.matchStatus)) return cached;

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
 * Market name patterns that the settlement resolver CANNOT correctly decide.
 * These markets should be excluded from the match detail page.
 */
export const UNSUPPORTED_MARKET_PATTERNS: string[] = [
  "scorer",
  "goalscorer",
  "goal scorer",
  "anytime scorer",
  "first scorer",
  "last scorer",
  "to score",
  "player to score",
  "ht/ft",
  "halftime/fulltime",
  "half-time/full-time",
  "half time/full time",
  "highest scoring half",
  "first set winner",
  "first quarter winner",
  "method of victory",
];

/**
 * Resolve a bet selection against match result.
 * Covers: 1X2, Double Chance, BTTS, Over/Under, Draw No Bet, Odd/Even,
 * Correct Score, Handicap, Home/Away Totals, Win to Nil, Money Line, Match Result
 */
export function resolveSelection(
  selection: string,
  result: MatchResult
): "won" | "lost" | "pending" {
  if (!isMatchFinished(result.matchStatus)) return "pending";

  const h = result.homeScore;
  const a = result.awayScore;
  const total = h + a;
  const sel = selection.trim();
  const selLower = sel.toLowerCase();

  // Direct aliases (homepage quick picks)
  if (sel === "1") return h > a ? "won" : "lost";
  if (sel === "X" || sel === "x") return h === a ? "won" : "lost";
  if (sel === "2") return a > h ? "won" : "lost";
  if (selLower === "yes" || selLower === "g-g yes") return (h > 0 && a > 0) ? "won" : "lost";
  if (selLower === "no" || selLower === "g-g no") return (h > 0 && a > 0) ? "lost" : "won";
  if (selLower === "1 or x" || selLower === "1x") return h >= a ? "won" : "lost";
  if (selLower === "1 or 2" || selLower === "12") return h !== a ? "won" : "lost";
  if (selLower === "x or 2" || selLower === "x2") return a >= h ? "won" : "lost";

  // Over/Under (global)
  const ouMatch = selLower.match(/(over|under)\s*([\d.]+)/);
  if (ouMatch) {
    const line = parseFloat(ouMatch[2]);
    return ouMatch[1] === "over" ? (total > line ? "won" : "lost") : (total < line ? "won" : "lost");
  }

  // Extract pick after last " - " separator
  const dashIdx = sel.lastIndexOf(" - ");
  const pick = dashIdx >= 0 ? sel.substring(dashIdx + 3).trim() : "";
  const pickLower = pick.toLowerCase();

  // 1X2 / Match Result / Money Line
  if (selLower.includes("1 x 2") || selLower.includes("match result") || selLower.includes("full time result") || selLower.includes("money line")) {
    if (pick === "1") return h > a ? "won" : "lost";
    if (pickLower === "x" || pickLower === "draw") return h === a ? "won" : "lost";
    if (pick === "2") return a > h ? "won" : "lost";
  }

  // Double Chance
  if (selLower.includes("double chance")) {
    if (pickLower === "1 or x" || pickLower === "1x") return h >= a ? "won" : "lost";
    if (pickLower === "1 or 2" || pickLower === "12") return h !== a ? "won" : "lost";
    if (pickLower === "x or 2" || pickLower === "x2") return a >= h ? "won" : "lost";
  }

  // BTTS / GG/NG
  if (selLower.includes("both teams") || selLower.includes("btts") || selLower.includes("gg/ng") || selLower.includes("gg / ng")) {
    const bothScored = h > 0 && a > 0;
    if (pickLower === "yes" || pickLower === "gg") return bothScored ? "won" : "lost";
    if (pickLower === "no" || pickLower === "ng") return !bothScored ? "won" : "lost";
  }

  // Draw No Bet
  if (selLower.includes("draw no bet")) {
    if (pick === "1") return h > a ? "won" : h === a ? "pending" : "lost";
    if (pick === "2") return a > h ? "won" : h === a ? "pending" : "lost";
  }

  // Odd/Even
  if (selLower.includes("odd/even") || selLower.includes("odd / even")) {
    if (pickLower === "odd") return total % 2 !== 0 ? "won" : "lost";
    if (pickLower === "even") return total % 2 === 0 ? "won" : "lost";
  }

  // Correct Score
  if (selLower.includes("correct score") || selLower.includes("exact score")) {
    const scoreMatch = pick.match(/(\d+)\s*[:\-]\s*(\d+)/);
    if (scoreMatch) {
      return (h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2])) ? "won" : "lost";
    }
  }

  // Half-time/Full-time
  if (selLower.includes("half-time/full-time") || selLower.includes("ht/ft") || selLower.includes("halftime/fulltime")) {
    return "pending";
  }

  // Highest Scoring Half
  if (selLower.includes("highest scoring half")) {
    return "pending";
  }

  // Handicap
  const hcMatch = selLower.match(/handicap.*?(-?\d+(?:\.\d+)?)/);
  if (hcMatch && pick) {
    const handicap = parseFloat(hcMatch[1]);
    if (pick === "1") return (h + handicap) > a ? "won" : (h + handicap) === a ? "pending" : "lost";
    if (pick === "2") return (a - handicap) > h ? "won" : "lost";
  }

  // Home/Away Total Goals
  if (selLower.includes("home total") || selLower.includes("home team total")) {
    const m = pickLower.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (h > parseFloat(m[2]) ? "won" : "lost") : (h < parseFloat(m[2]) ? "won" : "lost");
  }
  if (selLower.includes("away total") || selLower.includes("away team total")) {
    const m = pickLower.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (a > parseFloat(m[2]) ? "won" : "lost") : (a < parseFloat(m[2]) ? "won" : "lost");
  }

  // Win to Nil
  if (selLower.includes("win to nil") || selLower.includes("to win to nil")) {
    if (pick === "1" || pickLower === "yes") return (h > 0 && a === 0) ? "won" : "lost";
    if (pick === "2") return (a > 0 && h === 0) ? "won" : "lost";
    if (pickLower === "no") return (h > 0 && a === 0) || (a > 0 && h === 0) ? "lost" : "won";
  }

  // Tennis: Set Betting
  if (selLower.includes("set betting") || selLower.includes("set winner")) {
    const scoreMatch = pick.match(/(\d+)\s*[-:]\s*(\d+)/);
    if (scoreMatch) {
      return (h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2])) ? "won" : "lost";
    }
  }

  // Tennis/Basketball: First Set/Quarter Winner
  if (selLower.includes("first set winner") || selLower.includes("first quarter")) {
    return "pending";
  }

  // Total Rounds / Total Games (tennis)
  if (selLower.includes("total games") || selLower.includes("total rounds")) {
    const m = pickLower.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (total > parseFloat(m[2]) ? "won" : "lost") : (total < parseFloat(m[2]) ? "won" : "lost");
  }

  // Player/Goalscorer markets
  if (selLower.includes("anytime") || selLower.includes("goalscorer") || selLower.includes("goal scorer") || selLower.includes("scorer")) {
    return "pending";
  }

  // Generic fallback
  if (pick === "1") return h > a ? "won" : "lost";
  if (pickLower === "x" || pickLower === "draw") return h === a ? "won" : "lost";
  if (pick === "2") return a > h ? "won" : "lost";

  if (pickLower === "player 1" || pickLower === "home") return h > a ? "won" : "lost";
  if (pickLower === "player 2" || pickLower === "away") return a > h ? "won" : "lost";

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
