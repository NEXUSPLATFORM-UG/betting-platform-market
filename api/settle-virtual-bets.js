import admin from "firebase-admin";

if (!admin.apps.length) {
  const creds = JSON.parse(process.env.FIREBASE_ADMIN_CREDENTIALS || "{}");
  admin.initializeApp({ credential: admin.credential.cert(creds) });
}

const db = admin.firestore();

function resolveSelection(selection, homeScore, awayScore) {
  const h = homeScore;
  const a = awayScore;
  const total = h + a;
  const sel = (selection || "").trim();
  const selLower = sel.toLowerCase();

  if (sel === "1") return h > a ? "won" : "lost";
  if (sel === "X" || sel === "x") return h === a ? "won" : "lost";
  if (sel === "2") return a > h ? "won" : "lost";
  if (selLower === "yes" || selLower === "goal-goal") return h > 0 && a > 0 ? "won" : "lost";
  if (selLower === "no" || selLower === "goal-nogoal") return h > 0 && a > 0 ? "lost" : "won";
  if (selLower === "1x" || selLower === "1 or x") return h >= a ? "won" : "lost";
  if (selLower === "x2" || selLower === "x or 2") return a >= h ? "won" : "lost";
  if (selLower === "12" || selLower === "1 or 2") return h !== a ? "won" : "lost";

  const ouMatch = selLower.match(/(over|under)\s*([\d.]+)/);
  if (ouMatch) {
    const line = parseFloat(ouMatch[2]);
    return ouMatch[1] === "over" ? (total > line ? "won" : "lost") : (total < line ? "won" : "lost");
  }

  const scoreMatch = sel.match(/(\d+)\s*[:\-]\s*(\d+)/);
  if (scoreMatch) {
    return h === parseInt(scoreMatch[1]) && a === parseInt(scoreMatch[2]) ? "won" : "lost";
  }

  const dashIdx = sel.lastIndexOf(" - ");
  const pick = (dashIdx >= 0 ? sel.substring(dashIdx + 3) : sel).trim();
  const pickLower = pick.toLowerCase();

  if (pick === "1") return h > a ? "won" : "lost";
  if (pickLower === "x" || pickLower === "draw") return h === a ? "won" : "lost";
  if (pick === "2") return a > h ? "won" : "lost";

  return "pending";
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).end();
  }

  try {
    const vsSnap = await db.collection("vs_results").get();
    const vsResults = {};
    vsSnap.forEach((d) => { vsResults[d.id] = d.data(); });

    if (Object.keys(vsResults).length === 0) {
      return res.status(200).json({ settled: 0, message: "No vs_results yet" });
    }

    const pendingSnap = await db.collectionGroup("bets")
      .where("status", "==", "pending")
      .where("type", "==", "virtual")
      .get();

    if (pendingSnap.empty) {
      return res.status(200).json({ settled: 0, message: "No pending virtual bets" });
    }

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
        const vs = vsResults[String(m.matchId)];
        if (!vs?.result_ft) continue;

        const outcome = resolveSelection(m.selection, vs.result_ft.home, vs.result_ft.away);
        if (outcome === "pending") continue;

        updatedMatches[i] = { ...m, status: outcome };
        changed = true;
      }

      const anyLost = updatedMatches.some((m) => m.status === "lost");
      const allDone = updatedMatches.every((m) => m.status !== "pending");
      const allWon = updatedMatches.every((m) => m.status === "won");

      let newStatus = "pending";
      if (anyLost) newStatus = "lost";
      else if (allDone && allWon) newStatus = "won";
      else if (allDone) newStatus = "lost";

      if (!changed && newStatus === bet.status) continue;

      await betDoc.ref.update({ status: newStatus, matches: updatedMatches, settledAt: admin.firestore.FieldValue.serverTimestamp() });
      settledCount++;

      if (newStatus === "won" && (bet.potentialWin || 0) > 0) {
        winners.push({ uid, amount: bet.potentialWin, betId: betDoc.id });
      }
    }

    for (const { uid, amount } of winners) {
      const userRef = db.collection("users").doc(uid);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists) return;
        const cur = snap.data().balance || 0;
        tx.update(userRef, { balance: cur + amount });
      });
      await db.collection("users").doc(uid).collection("transactions").add({
        type: "Virtual Bet Won",
        amount,
        method: "Wallet",
        status: "Completed",
        date: new Date().toISOString().slice(0, 16).replace("T", " "),
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    }

    return res.status(200).json({ settled: settledCount, winners: winners.length });
  } catch (err) {
    console.error("[settle-virtual-bets]", err);
    return res.status(500).json({ error: err.message });
  }
}
