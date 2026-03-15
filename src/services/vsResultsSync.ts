/**
 * Virtual Soccer Results Sync Service
 * -------------------------------------
 * Polls /api/vs-results every 1 second.
 * Only writes to Firestore `vs_results` when the data actually changes —
 * this prevents hammering Firebase quota on every tick.
 * Runs independently of auth state and page — starts once at app boot.
 * Firestore offline persistence means data is cached for users even offline.
 */

import { db } from "@/lib/firebase";
import { doc, collection, writeBatch } from "firebase/firestore";

const POLL_INTERVAL_MS = 1000;
const FETCH_TIMEOUT_MS = 5000;

export interface VSResult {
  id: number;
  daily_id: number;
  event_time: string;
  home: string;
  away: string;
  league: string;
  result_ft: { home: number; away: number };
  result_ht: { home: number; away: number };
  updatedAt: string;
}

let running = false;
let fetchInProgress = false;
let timerId: ReturnType<typeof setInterval> | null = null;

// In-memory snapshot used to detect changes — avoids redundant Firestore writes
let lastDataHash = "";

function hashResults(list: VSResult[]): string {
  return list
    .map(r => `${r.id}:${r.result_ft.home}-${r.result_ft.away}:${r.result_ht.home}-${r.result_ht.away}`)
    .sort()
    .join("|");
}

async function fetchAndPersist(): Promise<void> {
  if (fetchInProgress) return;
  fetchInProgress = true;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);

    const res = await fetch("/api/vs-results", { signal: ctrl.signal });
    clearTimeout(timer);

    if (!res.ok) return;

    const json = await res.json();
    const list: VSResult[] = Array.isArray(json?.data) ? json.data : [];
    if (list.length === 0) return;

    // Only write to Firestore if the data has actually changed
    const hash = hashResults(list);
    if (hash === lastDataHash) return;
    lastDataHash = hash;

    const now = new Date().toISOString();
    const colRef = collection(db, "vs_results");

    const BATCH_SIZE = 400;
    for (let i = 0; i < list.length; i += BATCH_SIZE) {
      const batch = writeBatch(db);
      const chunk = list.slice(i, i + BATCH_SIZE);
      for (const item of chunk) {
        const record: VSResult = { ...item, updatedAt: now };
        batch.set(doc(colRef, String(item.id)), record);
      }
      await batch.commit();
    }

    // Trigger server-side settlement immediately after new results land
    fetch("/api/settle-virtual-bets", { method: "POST" }).catch(() => {});
  } catch {
    // Silent — retries on next interval
  } finally {
    fetchInProgress = false;
  }
}

/** Start polling. Safe to call multiple times — only starts once. */
export function startVsResultsSync(): void {
  if (running) return;
  running = true;
  fetchAndPersist();
  timerId = setInterval(fetchAndPersist, POLL_INTERVAL_MS);
}

/** Stop polling (useful for tests). */
export function stopVsResultsSync(): void {
  if (timerId) clearInterval(timerId);
  running = false;
  timerId = null;
}
