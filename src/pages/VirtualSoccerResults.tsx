/**
 * Virtual Soccer Results
 * -----------------------
 * Reads from Firestore `vs_results` in real time.
 * The global vsResultsSync service (started in App.tsx) polls /api/vs-results
 * every 1 second and keeps this collection fresh.
 * Firestore offline persistence means cached data is served even offline.
 */

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";
import { useIsMobile } from "@/hooks/use-mobile";
import { Loader2, ChevronLeft, Swords } from "lucide-react";
import { db } from "@/lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import type { VSResult } from "@/services/vsResultsSync";

const leagueBadgeColor: Record<string, string> = {
  "Premier":    "#3b82f6",
  "Serie A":    "#0ea5e9",
  "Primera":    "#f59e0b",
  "Bundesliga": "#ef4444",
  "France":     "#8b5cf6",
  "Portugal":   "#10b981",
  "Holland":    "#f97316",
};

function ftOutcome(r: VSResult): "home" | "away" | "draw" {
  const d = r.result_ft.home - r.result_ft.away;
  return d > 0 ? "home" : d < 0 ? "away" : "draw";
}

const VirtualSoccerResults = () => {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [results, setResults] = useState<VSResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    const colRef = collection(db, "vs_results");
    const unsub = onSnapshot(
      colRef,
      { includeMetadataChanges: false },
      (snap) => {
        const data = snap.docs
          .map(d => d.data() as VSResult)
          .sort((a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime());
        setResults(data);
        setLastUpdated(new Date());
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  return (
    <>
      <SiteHeader />
      <div className={`min-h-screen pt-[58px] md:pt-[72px] ${isMobile ? "pb-16" : ""} bg-background`}>
        {/* Header */}
        <div className="bg-primary px-3 py-2.5 md:px-6 md:py-4">
          <div className="max-w-2xl mx-auto flex items-center gap-2.5">
            <button
              onClick={() => navigate("/virtual")}
              className="w-7 h-7 rounded-xl bg-white/10 flex items-center justify-center shrink-0 hover:bg-white/20 transition-colors"
              data-testid="btn-back-vs"
            >
              <ChevronLeft className="w-4 h-4 text-primary-foreground" />
            </button>
            <div className="w-7 h-7 rounded-xl bg-accent/20 flex items-center justify-center shrink-0">
              <Swords className="w-3.5 h-3.5 text-accent" />
            </div>
            <div>
              <h1 className="text-[13px] md:text-lg font-extrabold text-primary-foreground leading-tight">
                Virtual Soccer Results
              </h1>
              <p className="text-[9px] md:text-[10px] text-primary-foreground/60 leading-tight">
                {lastUpdated
                  ? `Live · updated ${lastUpdated.toLocaleTimeString()}`
                  : "Connecting to live data…"}
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-2xl mx-auto px-3 md:px-6 py-4 flex flex-col gap-2">
          {loading ? (
            <div className="flex items-center justify-center py-20 gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading results…</span>
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground text-sm">
              No results yet — syncing live data…
            </div>
          ) : (
            <>
              {results.map(r => {
                const outcome = ftOutcome(r);
                const badgeColor = leagueBadgeColor[r.league] ?? "#6b7280";
                const dt = new Date(r.event_time);
                const timeStr = dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
                const dateStr = dt.toLocaleDateString([], { day: "2-digit", month: "short" });

                return (
                  <div
                    key={r.id}
                    className="bg-card border border-border rounded-xl p-3 flex flex-col gap-2"
                    data-testid={`result-vs-${r.id}`}
                  >
                    {/* Round + League + Time */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black text-muted-foreground">#{r.daily_id}</span>
                        <span
                          className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
                          style={{ background: `${badgeColor}22`, color: badgeColor }}
                        >
                          {r.league}
                        </span>
                      </div>
                      <span className="text-[9px] text-muted-foreground">{dateStr} {timeStr}</span>
                    </div>

                    {/* Teams + Score */}
                    <div className="flex items-center justify-between gap-2">
                      <div className={`flex-1 text-right text-[12px] font-black ${outcome === "home" ? "text-green-400" : "text-foreground"}`}>
                        {r.home}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="text-[22px] font-black tabular-nums leading-none"
                          style={{ color: outcome === "home" ? "#4ade80" : outcome === "away" ? "#f87171" : "#facc15" }}
                        >
                          {r.result_ft.home}
                        </span>
                        <span className="text-muted-foreground font-bold">:</span>
                        <span
                          className="text-[22px] font-black tabular-nums leading-none"
                          style={{ color: outcome === "away" ? "#4ade80" : outcome === "home" ? "#f87171" : "#facc15" }}
                        >
                          {r.result_ft.away}
                        </span>
                      </div>
                      <div className={`flex-1 text-left text-[12px] font-black ${outcome === "away" ? "text-green-400" : "text-foreground"}`}>
                        {r.away}
                      </div>
                    </div>

                    {/* HT */}
                    <div className="text-center text-[10px] text-muted-foreground">
                      HT: {r.result_ht.home} – {r.result_ht.away}
                    </div>
                  </div>
                );
              })}

              <p className="text-center text-[8px] text-muted-foreground/40 mt-2 pb-2">
                Synced live · {results.length} results · last update {lastUpdated?.toLocaleTimeString()}
              </p>
            </>
          )}
        </div>
      </div>
      {isMobile && <BottomNav onOpenBetSlip={() => {}} onOpenSports={() => {}} />}
    </>
  );
};

export default VirtualSoccerResults;
