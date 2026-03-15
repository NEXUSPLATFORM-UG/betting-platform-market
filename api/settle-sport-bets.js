import admin from "firebase-admin";

if (!admin.apps.length) {
  const creds = JSON.parse(process.env.FIREBASE_ADMIN_CREDENTIALS || "{}");
  admin.initializeApp({ credential: admin.credential.cert(creds) });
}

const db = admin.firestore();
const MATCH_API = "https://fx.banda.software/ug/v2/match";
const FETCH_TIMEOUT_MS = 8000;

const FINISHED_STATUSES = [
  "ended","finished","closed","complete","completed","ft","aet","ap",
  "postmatch","fulltime","fulltimeover","afterextratime","afterpenalties",
  "penalty","penalties","abandoned","cancelled","postponed","awarded",
  "retired","walkover","defaulted",
];

function isFinished(status) {
  if (!status) return false;
  const s = status.toLowerCase().replace(/[\s_-]/g, "");
  return FINISHED_STATUSES.some(f => s === f || s.includes(f));
}

async function fetchMatchData(matchId) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const res = await fetch(`${MATCH_API}/${matchId}`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return json;
  } catch {
    return null;
  }
}

/**
 * Full selection resolver — mirrors betSettlement.ts resolveSelection exactly.
 * Returns "won" | "lost" | "pending"
 */
function resolveSelection(selection, homeScore, awayScore, markets) {
  const h = homeScore;
  const a = awayScore;
  const total = h + a;
  const sel = (selection || "").trim();
  const selLower = sel.toLowerCase();

  // Direct single-char picks (placed from the homepage quick odds)
  if (sel === "1") return h > a ? "won" : "lost";
  if (sel === "X" || sel === "x") return h === a ? "won" : "lost";
  if (sel === "2") return a > h ? "won" : "lost";
  if (selLower === "yes" || selLower === "g-g yes") return (h > 0 && a > 0) ? "won" : "lost";
  if (selLower === "no" || selLower === "g-g no") return (h > 0 && a > 0) ? "lost" : "won";
  if (selLower === "1 or x" || selLower === "1x") return h >= a ? "won" : "lost";
  if (selLower === "1 or 2" || selLower === "12") return h !== a ? "won" : "lost";
  if (selLower === "x or 2" || selLower === "x2") return a >= h ? "won" : "lost";

  // Over / Under (global)
  const ouMatch = selLower.match(/(over|under)\s*([\d.]+)/);
  if (ouMatch) {
    const line = parseFloat(ouMatch[2]);
    return ouMatch[1] === "over"
      ? (total > line ? "won" : "lost")
      : (total < line ? "won" : "lost");
  }

  // Extract pick after last " - " separator (market detail bet format)
  const dashIdx = sel.lastIndexOf(" - ");
  const pick = dashIdx >= 0 ? sel.substring(dashIdx + 3).trim() : "";
  const pickLower = pick.toLowerCase();

  // 1X2 / Match Result / Full Time Result / Money Line
  if (
    selLower.includes("1 x 2") || selLower.includes("match result") ||
    selLower.includes("full time result") || selLower.includes("money line")
  ) {
    if (pick === "1") return h > a ? "won" : "lost";
    if (pickLower === "x" || pickLower === "draw") return h === a ? "won" : "lost";
    if (pick === "2") return a > h ? "won" : "lost";
  }

  // Double Chance
  if (selLower.includes("double chance")) {
    if (pickLower === "1x" || pickLower === "1 or x") return h >= a ? "won" : "lost";
    if (pickLower === "12" || pickLower === "1 or 2") return h !== a ? "won" : "lost";
    if (pickLower === "x2" || pickLower === "x or 2") return a >= h ? "won" : "lost";
  }

  // BTTS / GG/NG / Both Teams to Score
  if (
    selLower.includes("both teams") || selLower.includes("btts") ||
    selLower.includes("gg/ng") || selLower.includes("gg / ng") ||
    selLower.includes("goal-goal") || selLower.includes("goal/nogoal")
  ) {
    const bothScored = h > 0 && a > 0;
    if (pickLower === "yes" || pickLower === "gg") return bothScored ? "won" : "lost";
    if (pickLower === "no" || pickLower === "ng") return !bothScored ? "won" : "lost";
  }

  // Draw No Bet
  if (selLower.includes("draw no bet")) {
    if (pick === "1") return h > a ? "won" : h === a ? "pending" : "lost";
    if (pick === "2") return a > h ? "won" : h === a ? "pending" : "lost";
  }

  // Odd / Even
  if (selLower.includes("odd/even") || selLower.includes("odd / even")) {
    if (pickLower === "odd") return total % 2 !== 0 ? "won" : "lost";
    if (pickLower === "even") return total % 2 === 0 ? "won" : "lost";
  }

  // Correct Score / Exact Score
  if (selLower.includes("correct score") || selLower.includes("exact score")) {
    const scoreMatch = pick.match(/(\d+)\s*[:\-]\s*(\d+)/);
    if (scoreMatch) {
      return (h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2])) ? "won" : "lost";
    }
  }

  // Handicap
  const hcMatch = selLower.match(/handicap.*?(-?\d+(?:\.\d+)?)/);
  if (hcMatch && pick) {
    const handicap = parseFloat(hcMatch[1]);
    if (pick === "1") return (h + handicap) > a ? "won" : (h + handicap) === a ? "pending" : "lost";
    if (pick === "2") return (a - handicap) > h ? "won" : "lost";
  }

  // Home / Away Total Goals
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
    if (pickLower === "no") return ((h > 0 && a === 0) || (a > 0 && h === 0)) ? "lost" : "won";
  }

  // Total Rounds / Total Games (tennis / basketball)
  if (selLower.includes("total games") || selLower.includes("total rounds")) {
    const m = pickLower.match(/(over|under)\s*([\d.]+)/);
    if (m) return m[1] === "over" ? (total > parseFloat(m[2]) ? "won" : "lost") : (total < parseFloat(m[2]) ? "won" : "lost");
  }

  // Tennis: Set Betting
  if (selLower.includes("set betting") || selLower.includes("set winner")) {
    const scoreMatch = pick.match(/(\d+)\s*[-:]\s*(\d+)/);
    if (scoreMatch) {
      return (h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2])) ? "won" : "lost";
    }
  }

  // Goalscorer / anytime scorer markets — need goal events (not available yet)
  if (
    selLower.includes("anytime") || selLower.includes("goalscorer") ||
    selLower.includes("goal scorer") || selLower.includes("scorer") ||
    selLower.includes("first goal") || selLower.includes("last goal")
  ) {
    return "pending";
  }

  // HT/FT and complex period markets
  if (
    selLower.includes("half-time/full-time") || selLower.includes("ht/ft") ||
    selLower.includes("highest scoring half") || selLower.includes("first set winner") ||
    selLower.includes("first quarter")
  ) {
    return "pending";
  }

  // Generic fallback using pick
  if (pick === "1") return h > a ? "won" : "lost";
  if (pickLower === "x" || pickLower === "draw") return h === a ? "won" : "lost";
  if (pick === "2") return a > h ? "won" : "lost";
  if (pickLower === "player 1" || pickLower === "home") return h > a ? "won" : "lost";
  if (pickLower === "player 2" || pickLower === "away") return a > h ? "won" : "lost";

  return "pending";
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).end();
  }

  try {
    // 1. Fetch all pending sport bets across all users
    const pendingSnap = await db.collectionGroup("bets")
      .where("status", "==", "pending")
      .where("type", "==", "sportbook")
      .get();

    if (pendingSnap.empty) {
      return res.status(200).json({ settled: 0, message: "No pending sport bets" });
    }

    // 2. Collect all unique match IDs from pending bets
    const matchIdSet = new Set();
    for (const betDoc of pendingSnap.docs) {
      const bet = betDoc.data();
      for (const m of (bet.matches || [])) {
        if (m.matchId && m.status === "pending") {
          matchIdSet.add(Number(m.matchId));
        }
      }
    }

    if (matchIdSet.size === 0) {
      return res.status(200).json({ settled: 0, message: "No match IDs to fetch" });
    }

    // 3. Fetch ALL matches in parallel (not one-by-one)
    const matchIds = Array.from(matchIdSet);
    const fetchResults = await Promise.allSettled(
      matchIds.map(id => fetchMatchData(id))
    );

    // 4. Build match result map + save to Firestore match_results
    const matchMap = {};
    const firestoreBatch = db.batch();
    let firestoreWrites = 0;

    for (let i = 0; i < matchIds.length; i++) {
      const matchId = matchIds[i];
      const result = fetchResults[i];
      if (result.status !== "fulfilled" || !result.value) continue;

      const data = result.value;
      const fs = data.fixture_status;
      if (!fs) continue;

      const statusName = (fs.status_name || fs.match_status || "").toString();
      const homeScore = parseInt(String(fs.home_score)) || 0;
      const awayScore = parseInt(String(fs.away_score)) || 0;
      const finished = isFinished(statusName);

      matchMap[matchId] = {
        homeScore,
        awayScore,
        statusName,
        finished,
        homeTeam: data.home_team || "",
        awayTeam: data.away_team || "",
        eventTime: fs.event_time || "",
        markets: data.markets || [],
      };

      // Save to Firestore match_results so frontend can read it
      const matchRef = db.collection("match_results").doc(String(matchId));
      firestoreBatch.set(matchRef, {
        matchId,
        homeTeam: data.home_team || "",
        awayTeam: data.away_team || "",
        homeScore,
        awayScore,
        status: statusName,
        statusCategory: finished ? "ended" : "live",
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      }, { merge: true });
      firestoreWrites++;

      // Commit batch every 400 writes
      if (firestoreWrites > 0 && firestoreWrites % 400 === 0) {
        await firestoreBatch.commit();
      }
    }

    // Commit remaining batch writes
    if (firestoreWrites % 400 !== 0) {
      await firestoreBatch.commit();
    }

    // 5. Resolve each bet
    let settledCount = 0;
    const winners = [];

    for (const betDoc of pendingSnap.docs) {
      const bet = betDoc.data();
      const pathParts = betDoc.ref.path.split("/");
      const uid = pathParts[1];

      const updatedMatches = [...(bet.matches || [])];
      let changed = false;

      for (let i = 0; i < updatedMatches.length; i++) {
        const m = updatedMatches[i];
        if (m.status !== "pending" || !m.matchId) continue;

        const mr = matchMap[Number(m.matchId)];
        if (!mr || !mr.finished) continue; // only settle finished matches

        const outcome = resolveSelection(
          m.selection,
          mr.homeScore,
          mr.awayScore,
          mr.markets
        );
        if (outcome === "pending") continue;

        updatedMatches[i] = { ...m, status: outcome };
        changed = true;
      }

      // Determine overall bet status
      const anyLost = updatedMatches.some(m => m.status === "lost");
      const allDone = updatedMatches.every(m => m.status !== "pending");
      const allWon = updatedMatches.every(m => m.status === "won");

      let newStatus = "pending";
      if (anyLost) newStatus = "lost";
      else if (allDone && allWon) newStatus = "won";
      else if (allDone) newStatus = "lost";

      if (!changed && newStatus === bet.status) continue;

      // Only update if status changed or matches changed
      await betDoc.ref.update({
        status: newStatus,
        matches: updatedMatches,
        settledAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      settledCount++;

      if (newStatus === "won" && (bet.potentialWin || 0) > 0) {
        winners.push({ uid, amount: bet.potentialWin, betId: betDoc.id });
      }
    }

    // 6. Credit winners
    for (const { uid, amount, betId } of winners) {
      const userRef = db.collection("users").doc(uid);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists) return;
        const cur = snap.data().balance || 0;
        tx.update(userRef, { balance: cur + amount });
      });

      await db.collection("users").doc(uid).collection("transactions").add({
        type: "Sport Bet Won",
        amount,
        method: "Wallet",
        status: "Completed",
        date: new Date().toISOString().slice(0, 16).replace("T", " "),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return res.status(200).json({
      settled: settledCount,
      matchesFetched: matchIds.length,
      winners: winners.length,
    });
  } catch (err) {
    console.error("[settle-sport-bets]", err);
    return res.status(500).json({ error: err.message });
  }
}
