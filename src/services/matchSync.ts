/**
 * Global Match Sync Service
 * -------------------------
 * Polls the banda.software API every 2 seconds for all sports.
 * Saves every match (live, upcoming, ended) to Firestore `match_results`.
 * Runs independently of auth state and page — starts once at app boot.
 * Because Firestore has offline persistence enabled, all data is available
 * to every user in real time, even when they are offline.
 */

import { db } from "@/lib/firebase";
import { doc, collection, writeBatch } from "firebase/firestore";

const HIGHLIGHTS_API = "https://fx.banda.software/ug/v2/highlights";
const FETCH_TIMEOUT_MS = 5000;
const POLL_INTERVAL_MS = 30000;

const SPORTS = [
  { id: 1,  label: "Soccer",     icon: "⚽" },
  { id: 2,  label: "Basketball", icon: "🏀" },
  { id: 5,  label: "Tennis",     icon: "🎾" },
  { id: 21, label: "Cricket",    icon: "🏏" },
];

const FINISHED_STATUSES = [
  "ended","finished","closed","complete","completed","ft","aet","ap",
  "postmatch","fulltime","fulltimeover","afterextratime","afterpenalties",
  "penalty","penalties","abandoned","cancelled","postponed","awarded",
  "retired","walkover","defaulted",
];

function isFinished(s: string): boolean {
  const n = s.toLowerCase().replace(/[\s_-]/g, "");
  return FINISHED_STATUSES.some(f => n === f || n.includes(f));
}

function isLive(s: string): boolean {
  const n = s.toLowerCase().replace(/[\s_-]/g, "");
  return ["live","inprogress","playing","1sthalf","2ndhalf","halftime","ht","1h","2h",
          "3rdperiod","4thperiod","overtime","ot","inplay"].some(f => n.includes(f));
}

export interface SyncedMatch {
  matchId: number;
  sportId: number;
  sportLabel: string;
  sportIcon: string;
  league: string;
  country: string;
  homeTeam: string;
  awayTeam: string;
  date: string;
  homeScore: number;
  awayScore: number;
  status: string;
  statusCategory: "live" | "upcoming" | "ended";
  updatedAt: string;
}

let running = false;
let fetchInProgress = false;
let timerId: ReturnType<typeof setInterval> | null = null;

async function safeFetch(url: string): Promise<any[] | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : null;
  } catch {
    return null;
  }
}

async function fetchSport(sport: typeof SPORTS[0]): Promise<SyncedMatch[]> {
  const results: SyncedMatch[] = [];

  await Promise.all(
    [0, 1].map(async (liveStatus) => {
      const url = `${HIGHLIGHTS_API}/${sport.id}?page=1&per_page=50&boosted=0&highlight_market_id=0&tournament_id=0&category_id=0&upcoming=0&today=0&match_live_status=${liveStatus}`;
      const data = await safeFetch(url);
      if (!data) return;

      for (const match of data) {
        const fs = match?.fixture_status;
        if (!fs || !match.match_id) continue;
        const rawStatus = (fs.status_name || fs.match_status || "").toString();
        const statusCategory: SyncedMatch["statusCategory"] =
          isFinished(rawStatus) ? "ended" : isLive(rawStatus) ? "live" : "upcoming";

        results.push({
          matchId: match.match_id,
          sportId: sport.id,
          sportLabel: sport.label,
          sportIcon: sport.icon,
          league: match.tournament || "",
          country: match.country || "",
          homeTeam: match.home_team || "",
          awayTeam: match.away_team || "",
          date: match.date || "",
          homeScore: parseInt(String(fs.home_score)) || 0,
          awayScore: parseInt(String(fs.away_score)) || 0,
          status: rawStatus,
          statusCategory,
          updatedAt: new Date().toISOString(),
        });
      }
    })
  );

  return results;
}

async function fetchAndPersist(): Promise<void> {
  if (fetchInProgress) return;
  fetchInProgress = true;

  try {
    const allMatches: SyncedMatch[] = [];
    await Promise.all(
      SPORTS.map(async (sport) => {
        const matches = await fetchSport(sport);
        allMatches.push(...matches);
      })
    );

    if (allMatches.length === 0) return;

    // Deduplicate by matchId (keep latest per match)
    const byId = new Map<number, SyncedMatch>();
    for (const m of allMatches) {
      const existing = byId.get(m.matchId);
      // Prefer live over upcoming, ended over live
      if (!existing) { byId.set(m.matchId, m); continue; }
      const priority = (cat: string) => cat === "ended" ? 2 : cat === "live" ? 1 : 0;
      if (priority(m.statusCategory) >= priority(existing.statusCategory)) {
        byId.set(m.matchId, m);
      }
    }

    const deduped = Array.from(byId.values());

    // Firestore batched writes — max 500 ops per batch
    const BATCH_SIZE = 400;
    const colRef = collection(db, "match_results");
    for (let i = 0; i < deduped.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      const chunk = deduped.slice(i, i + BATCH_SIZE);
      for (const m of chunk) {
        batch.set(doc(colRef, String(m.matchId)), m);
      }
      await batch.commit();
    }
  } catch {
    // Silent — will retry on next interval
  } finally {
    fetchInProgress = false;
  }
}

/** Start polling. Safe to call multiple times — only starts once. */
export function startMatchSync(): void {
  if (running) return;
  running = true;
  fetchAndPersist();
  timerId = setInterval(fetchAndPersist, POLL_INTERVAL_MS);
}

/** Stop polling (useful for tests). */
export function stopMatchSync(): void {
  if (timerId) clearInterval(timerId);
  running = false;
  timerId = null;
}
