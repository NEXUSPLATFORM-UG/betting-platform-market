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
 * Market name patterns (lowercase) that the settlement resolver CANNOT correctly decide
 * because they require data not available from the final homeScore/awayScore alone.
 * These markets are filtered out of the match detail page.
 *
 * Blocked categories: scorer markets, half-time markets, second-half markets, first-half
 * markets, corners, cards/bookings, shots, intermediate result (after X min), combo markets.
 */
export const UNSUPPORTED_MARKET_PATTERNS: string[] = [
  // Scorer markets
  "scorer", "goalscorer", "goal scorer", "to score", "player to score",
  // Half-time / second half / first half specifics
  "half-time", "halftime", "half time",
  "second half",
  "first half",
  "ht/ft", "half-time/full-time", "halftime/fulltime",
  "highest scoring half",
  // Corners
  "corner",
  // Cards / bookings
  "card", "booking", "booked", "carded",
  // Shots / attack
  "shot",
  // Intermediate result (at specific minute)
  "result after",
  // Win/score in specific halves
  "win both halves", "win either half", "score in both halves",
  "to win both halves", "to win either half",
  // Tennis/Basketball period markets we can't resolve
  "first set winner", "first quarter winner",
  // Method of victory, margins for partial results
  "method of victory",
  // First goal timing
  "first goal time",
  // Combo (Double Chance &/and Over/Under)
  "double chance &", "double chance and",
  // Half of first goal
  "half of first goal",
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
 * Resolve a bet selection against a completed match result.
 *
 * Supported market families:
 *   1X2 / Match Result / Full Time Result / Money Line
 *   Double Chance
 *   BTTS / Both Teams To Score / GG-NG
 *   Draw No Bet
 *   Odd / Even (total goals, home goals, away goals)
 *   Correct Score / Exact Score
 *   Over / Under (total goals, home goals, away goals)
 *   Total Goals Bands (0-1, 2-3, 4-6, 7+)
 *   Home / Away Team Total Goals (bands & over/under)
 *   Home / Away Team Exact Number of Goals
 *   Clean Sheet (home, away, team-specific)
 *   Winning Margin
 *   Win To Nil (home, away, team-specific)
 *   Either Team To Win Yes/No
 *   Home / Away Team No Bet (Draw No Bet variant)
 *   Handicap
 *   Tennis: Set Betting, Total Games / Total Rounds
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

  // ── Direct quick-pick shortcuts (used by the bet slip homepage) ──────────
  if (sel === "1") return h > a ? "won" : "lost";
  if (sel === "X" || sel === "x") return h === a ? "won" : "lost";
  if (sel === "2") return a > h ? "won" : "lost";
  if (selLower === "yes" || selLower === "g-g yes") return (h > 0 && a > 0) ? "won" : "lost";
  if (selLower === "no"  || selLower === "g-g no")  return (h > 0 && a > 0) ? "lost" : "won";
  if (selLower === "1 or x" || selLower === "1x") return h >= a ? "won" : "lost";
  if (selLower === "1 or 2" || selLower === "12") return h !== a ? "won" : "lost";
  if (selLower === "x or 2" || selLower === "x2") return a >= h ? "won" : "lost";

  // ── Over/Under standalone (e.g. "Over 2.5" with no market prefix) ────────
  const ouStandalone = selLower.match(/^(over|under)\s*([\d.]+)$/);
  if (ouStandalone) {
    const line = parseFloat(ouStandalone[2]);
    return ouStandalone[1] === "over" ? (total > line ? "won" : "lost") : (total < line ? "won" : "lost");
  }

  // ── Extract the pick portion after the last " - " separator ──────────────
  // e.g. "1 X 2 - 1" → pick = "1", "Winning Margin - Brentford by 2" → pick = "Brentford by 2"
  const dashIdx = sel.lastIndexOf(" - ");
  const pick     = dashIdx >= 0 ? sel.substring(dashIdx + 3).trim() : sel;
  const pickLow  = pick.toLowerCase();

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
