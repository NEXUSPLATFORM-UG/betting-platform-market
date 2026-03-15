import { useState, useEffect, useCallback, useRef } from "react";
import SiteHeader from "@/components/SiteHeader";
import VirtualBetSlip from "@/components/VirtualBetSlip";
import BottomNav from "@/components/BottomNav";
import VirtualMobileBetSlipDrawer from "@/components/VirtualMobileBetSlipDrawer";
import MobileSportsDrawer from "@/components/MobileSportsDrawer";
import { useIsMobile } from "@/hooks/use-mobile";
import { useVirtualBetSlip, VirtualBetSlipProvider } from "@/contexts/VirtualBetSlipContext";
import { Tv, BarChart3, Loader2, Lock, ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import virtualIcon from "@/assets/virtual-soccer-icon.png";

/* ─── Types ─── */
interface ApiOddItem {
  id: number;
  odds_name: string;
  odds_val: number;
}

interface ApiMarket {
  id: number;
  type: string;
  odds: Record<string, ApiOddItem>;
}

interface ApiMatch {
  item_id: number;
  item_daily_id: number;
  item_status: number;
  item_time: string;
  home: string;
  away: string;
  item_name: string;
  item_league: string;
  odds: Record<string, ApiMarket>;
}

interface ApiResult {
  id: number;
  daily_id: number;
  status: number;
  event_time: string;
  home: string;
  away: string;
  league: string;
  result_ft: { home: number; away: number };
  result_ht: { home: number; away: number };
}

interface ParsedMatch {
  itemId: number;
  dailyId: number;
  status: number;
  time: string;
  home: string;
  away: string;
  league: string;
  ftr: { "1": number; X: number; "2": number };
  dc: { "1X": number; "X2": number };
  h1: { "1": number; X: number; "2": number };
  h1dc: { "1X": number; "X2": number };
  totalGoals: { label: string; odd: number; label2: string; odd2: number }[];
  correctScore: { s: string; o: number }[];
  anyOther: number;
  btts: { yes: number; no: number };
  bttsH1: { yes: number; no: number };
}

interface PastResult {
  id: number;
  dailyId: number;
  home: string;
  away: string;
  league: string;
  ftHome: number;
  ftAway: number;
  htHome: number;
  htAway: number;
}

/* ─── Parse API response ─── */
function getOddVal(market: ApiMarket | undefined, name: string): number {
  if (!market) return 0;
  const item = Object.values(market.odds).find((o) => o.odds_name === name);
  return item?.odds_val || 0;
}

function parseMatch(m: ApiMatch): ParsedMatch {
  const markets = m.odds;
  const ftrMarket = markets["1"];
  const htMarket = markets["2"];

  const uoKeys = ["3", "4", "5", "6"];
  const totalGoals: ParsedMatch["totalGoals"] = [];
  for (const k of uoKeys) {
    const mk = markets[k];
    if (!mk || mk.type !== "U/O") continue;
    const odds = Object.values(mk.odds);
    const under = odds.find((o) => o.odds_name.startsWith("U"));
    const over = odds.find((o) => o.odds_name.startsWith("O"));
    if (under && over) {
      totalGoals.push({
        label: under.odds_name.replace("U", "Under "),
        odd: under.odds_val,
        label2: over.odds_name.replace("O", "Over "),
        odd2: over.odds_val,
      });
    }
  }

  const csKeys = ["7", "8", "9"];
  const correctScore: ParsedMatch["correctScore"] = [];
  for (const k of csKeys) {
    const mk = markets[k];
    if (!mk || mk.type !== "Correct score") continue;
    for (const o of Object.values(mk.odds)) {
      correctScore.push({ s: o.odds_name, o: o.odds_val });
    }
  }

  const anyOtherMarket = markets["10"];
  let anyOther = 0;
  if (anyOtherMarket) {
    const vals = Object.values(anyOtherMarket.odds);
    anyOther = vals[0]?.odds_val || 0;
  }

  const goalMarket = markets["11"];
  const goalHtMarket = markets["12"];

  return {
    itemId: m.item_id,
    dailyId: m.item_daily_id,
    status: m.item_status,
    time: m.item_time,
    home: m.home,
    away: m.away,
    league: m.item_league,
    ftr: {
      "1": getOddVal(ftrMarket, "1"),
      X: getOddVal(ftrMarket, "X"),
      "2": getOddVal(ftrMarket, "2"),
    },
    dc: {
      "1X": getOddVal(ftrMarket, "1X"),
      "X2": getOddVal(ftrMarket, "X2"),
    },
    h1: {
      "1": getOddVal(htMarket, "1"),
      X: getOddVal(htMarket, "X"),
      "2": getOddVal(htMarket, "2"),
    },
    h1dc: {
      "1X": getOddVal(htMarket, "1X"),
      "X2": getOddVal(htMarket, "X2"),
    },
    totalGoals,
    correctScore,
    anyOther,
    btts: {
      yes: getOddVal(goalMarket, "Goal-Goal"),
      no: getOddVal(goalMarket, "Goal-NoGoal"),
    },
    bttsH1: {
      yes: getOddVal(goalHtMarket, "Goal-Goal"),
      no: getOddVal(goalHtMarket, "Goal-NoGoal"),
    },
  };
}

/* ─── OddButton ─── */
const OddButton = ({
  label,
  odd,
  selectionId,
  home,
  away,
  matchId,
  market,
  locked,
}: {
  label: string;
  odd: number;
  selectionId: string;
  home: string;
  away: string;
  matchId: number;
  market: string;
  locked: boolean;
}) => {
  const { isSelected, toggleSelection } = useVirtualBetSlip();
  const selected = isSelected(selectionId);

  if (!odd || odd === 0) return null;

  return (
    <button
      disabled={locked}
      onClick={() =>
        !locked &&
        toggleSelection({
          id: selectionId,
          league: "Virtual Soccer",
          team1: home,
          team2: away,
          market: `${market} - ${label}`,
          odds: odd,
          matchId,
        })
      }
      className={`flex items-center justify-between px-2 py-1.5 rounded text-xs font-bold transition-colors border ${
        locked
          ? "bg-muted/50 border-border/50 text-muted-foreground cursor-not-allowed opacity-60"
          : selected
          ? "bg-accent text-accent-foreground border-accent cursor-pointer"
          : "bg-muted border-border text-foreground hover:bg-accent/20 cursor-pointer"
      }`}
    >
      <span className="text-[10px] font-semibold opacity-80">{label}</span>
      {locked ? (
        <Lock size={10} className="opacity-50" />
      ) : (
        <span className={selected ? "text-accent-foreground" : "text-accent"}>
          {odd.toFixed(2)}
        </span>
      )}
    </button>
  );
};

/* ─── MatchCard ─── */
const MatchCard = ({ match, locked }: { match: ParsedMatch; locked: boolean }) => {
  return (
    <div className="bg-card border-b border-border md:border md:rounded-lg overflow-hidden w-full md:flex-1 md:min-w-[280px]">
      {/* Header */}
      <div className="bg-accent text-accent-foreground px-3 py-2 flex items-center gap-2 text-xs font-black">
        <span className="bg-accent-foreground text-accent px-1.5 py-0.5 rounded text-[10px] font-black">
          {match.dailyId}
        </span>
        <span className="uppercase tracking-wide">
          {match.home}{" "}
          <span className="font-normal opacity-70 mx-1">vs</span>{" "}
          {match.away}
        </span>
        {locked && (
          <span className="ml-auto flex items-center gap-1 text-[10px] bg-destructive/80 text-white px-1.5 py-0.5 rounded font-bold">
            <Lock size={9} /> LOCKED
          </span>
        )}
      </div>

      <div className="p-3 space-y-3 text-xs">
        {/* Full Time Result */}
        <div>
          <div className="text-center font-bold text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Full Time Result
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <OddButton label="1" odd={match.ftr["1"]} selectionId={`v-${match.itemId}-ftr-1`} home={match.home} away={match.away} matchId={match.itemId} market="FTR" locked={locked} />
            <OddButton label="X" odd={match.ftr.X} selectionId={`v-${match.itemId}-ftr-X`} home={match.home} away={match.away} matchId={match.itemId} market="FTR" locked={locked} />
            <OddButton label="2" odd={match.ftr["2"]} selectionId={`v-${match.itemId}-ftr-2`} home={match.home} away={match.away} matchId={match.itemId} market="FTR" locked={locked} />
          </div>
        </div>

        {/* 1st Half Result */}
        <div>
          <div className="text-center font-bold text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            1st Half Result
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <OddButton label="1" odd={match.h1["1"]} selectionId={`v-${match.itemId}-h1-1`} home={match.home} away={match.away} matchId={match.itemId} market="1H" locked={locked} />
            <OddButton label="X" odd={match.h1.X} selectionId={`v-${match.itemId}-h1-X`} home={match.home} away={match.away} matchId={match.itemId} market="1H" locked={locked} />
            <OddButton label="2" odd={match.h1["2"]} selectionId={`v-${match.itemId}-h1-2`} home={match.home} away={match.away} matchId={match.itemId} market="1H" locked={locked} />
          </div>
        </div>

        {/* Total Goals */}
        <div>
          <div className="text-center font-bold text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Total Goals
          </div>
          <div className="space-y-1">
            {match.totalGoals.map((tg) => (
              <div key={tg.label} className="grid grid-cols-2 gap-1.5">
                <OddButton label={tg.label} odd={tg.odd} selectionId={`v-${match.itemId}-tg-${tg.label}`} home={match.home} away={match.away} matchId={match.itemId} market="Total Goals" locked={locked} />
                <OddButton label={tg.label2} odd={tg.odd2} selectionId={`v-${match.itemId}-tg-${tg.label2}`} home={match.home} away={match.away} matchId={match.itemId} market="Total Goals" locked={locked} />
              </div>
            ))}
          </div>
        </div>

        {/* Correct Score */}
        <div>
          <div className="text-center font-bold text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Correct Score
          </div>
          <div className="grid grid-cols-3 gap-1">
            {match.correctScore.map((cs) => (
              <OddButton key={cs.s} label={cs.s} odd={cs.o} selectionId={`v-${match.itemId}-cs-${cs.s}`} home={match.home} away={match.away} matchId={match.itemId} market="Correct Score" locked={locked} />
            ))}
          </div>
          {match.anyOther > 0 && (
            <div className="mt-1">
              <OddButton label="Any other result" odd={match.anyOther} selectionId={`v-${match.itemId}-cs-other`} home={match.home} away={match.away} matchId={match.itemId} market="Correct Score" locked={locked} />
            </div>
          )}
        </div>

        {/* BTTS Full Time */}
        <div>
          <div className="text-center font-bold text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Both Teams to Score: Full Time
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <OddButton label="Yes" odd={match.btts.yes} selectionId={`v-${match.itemId}-btts-yes`} home={match.home} away={match.away} matchId={match.itemId} market="BTTS" locked={locked} />
            <OddButton label="No" odd={match.btts.no} selectionId={`v-${match.itemId}-btts-no`} home={match.home} away={match.away} matchId={match.itemId} market="BTTS" locked={locked} />
          </div>
        </div>

        {/* BTTS 1st Half */}
        <div>
          <div className="text-center font-bold text-[10px] uppercase tracking-wider text-muted-foreground mb-1.5">
            Both Teams to Score: 1st Half
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <OddButton label="Yes" odd={match.bttsH1.yes} selectionId={`v-${match.itemId}-bttsH1-yes`} home={match.home} away={match.away} matchId={match.itemId} market="BTTS 1H" locked={locked} />
            <OddButton label="No" odd={match.bttsH1.no} selectionId={`v-${match.itemId}-bttsH1-no`} home={match.home} away={match.away} matchId={match.itemId} market="BTTS 1H" locked={locked} />
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── Main Page ─── */
const VirtualSoccer = () => {
  const isMobile = useIsMobile();
  const [betSlipOpen, setBetSlipOpen] = useState(false);
  const [sportsOpen, setSportsOpen] = useState(false);
  const [matches, setMatches] = useState<ParsedMatch[]>([]);
  const [results, setResults] = useState<PastResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [activeTab, setActiveTab] = useState<"stream" | "tracker">("stream");
  const [mobileSlide, setMobileSlide] = useState(0);
  const mobileSliderRef = useRef<HTMLDivElement>(null);
  const [streamScale, setStreamScale] = useState(1);
  const navigate = useNavigate();

  const prevInProgressRef = useRef<boolean>(false);
  const zeroRefreshRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track the current round so we only replace match data when a new round starts
  const currentRoundIdRef = useRef<number | null>(null);
  const isInitialLoadRef = useRef(true);

  const fetchData = useCallback(async () => {
    const isInitial = isInitialLoadRef.current;
    try {
      const { data, error: fnError } = await supabase.functions.invoke("virtual-soccer");
      if (fnError) throw fnError;

      const apiData = data?.data;
      if (!apiData) throw new Error("No data");

      const parsed = (apiData.matches || []).map((m: ApiMatch) => parseMatch(m));

      // Only swap the match list when it's the first load or a genuinely new round
      const newRoundId = parsed[0]?.dailyId ?? null;
      if (isInitial || newRoundId !== currentRoundIdRef.current) {
        currentRoundIdRef.current = newRoundId;
        setMatches(parsed);

        const pastResults: PastResult[] = (apiData.results || []).map((r: ApiResult) => ({
          id: r.id,
          dailyId: r.daily_id,
          home: r.home,
          away: r.away,
          league: r.league,
          ftHome: r.result_ft.home,
          ftAway: r.result_ft.away,
          htHome: r.result_ht.home,
          htAway: r.result_ht.away,
        }));
        setResults(pastResults);
      }

      // Always refresh the countdown from the API
      if (parsed.length > 0) {
        const matchTime = new Date(parsed[0].time).getTime();
        const now = Date.now();
        const diff = Math.max(0, Math.floor((matchTime - now) / 1000));
        setCountdown(diff);
      }

      // Detect new round: was in-progress, now not → refresh shortly for fresh odds
      const nowInProgress = parsed.length > 0 && parsed[0].status === 5;
      if (prevInProgressRef.current && !nowInProgress) {
        setTimeout(() => fetchData(), 2000);
      }
      prevInProgressRef.current = nowInProgress;

      if (isInitial) setError(null);
    } catch (err: any) {
      console.error("Virtual soccer fetch error:", err);
      // Only surface errors on the very first load; background refreshes fail silently
      if (isInitial) setError(err.message || "Failed to load");
    } finally {
      if (isInitial) {
        setLoading(false);
        isInitialLoadRef.current = false;
      }
    }
  }, []);

  // Initial fetch + auto-refresh every 30s
  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Countdown tick — when it hits 0, trigger a refresh after a short delay
  // so the API has time to update to the new round
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev === 1) {
          // About to hit 0 — schedule a refresh in 3s to pick up the new round
          if (zeroRefreshRef.current) clearTimeout(zeroRefreshRef.current);
          zeroRefreshRef.current = setTimeout(() => fetchData(), 3000);
        }
        return prev > 0 ? prev - 1 : 0;
      });
    }, 1000);
    return () => {
      clearInterval(interval);
      if (zeroRefreshRef.current) clearTimeout(zeroRefreshRef.current);
    };
  }, [fetchData]);

  // Native embed dimensions for the stream/tracker pages
  const EMBED_W = 277;
  const EMBED_H = 231;
  const EMBED_VIDEO_TOP = 14;   // y where actual video starts (skip top chrome)
  const EMBED_VIDEO_BOTTOM = 213; // y where bottom ticker begins (skip marquee)
  const EMBED_VIDEO_H = EMBED_VIDEO_BOTTOM - EMBED_VIDEO_TOP; // 199

  useEffect(() => {
    const calc = () => {
      if (mobileSliderRef.current) {
        const w = mobileSliderRef.current.getBoundingClientRect().width;
        if (w > 0) setStreamScale(w / EMBED_W);
      }
    };
    calc();
    window.addEventListener("resize", calc);
    return () => window.removeEventListener("resize", calc);
  }, []);

  const streamContainerH = Math.round(EMBED_VIDEO_H * streamScale);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  const inProgress = matches.length > 0 && matches[0].status === 5;
  // Lock odds when 10 seconds or less remain, or match is in progress
  const oddsLocked = inProgress || countdown <= 10;
  const latestResult = results[0];

  return (
    <>
      <SiteHeader />
      <div className={`min-h-screen pt-[58px] md:pt-[72px] ${isMobile ? "pb-16" : ""}`}>
        {/* Virtual Header Bar */}
        <div className="bg-primary text-primary-foreground flex items-center justify-between px-2 md:px-6 py-1 md:py-2">
          <div className="flex items-center gap-1 md:gap-2 text-[10px] md:text-xs font-bold">
            <span className="text-primary-foreground/60 text-[9px] md:text-xs">Time to kickoff:</span>
            {inProgress ? (
              <span className="font-black text-live animate-pulse text-[10px] md:text-xs">IN PLAY</span>
            ) : oddsLocked ? (
              <span className="font-black text-destructive flex items-center gap-0.5 text-[10px] md:text-xs">
                <Lock size={11} /> {formatTime(countdown)}
              </span>
            ) : (
              <span className="font-black text-accent">{formatTime(countdown)}</span>
            )}
          </div>
          <div className="flex items-center gap-1 md:gap-2">
            <img src={virtualIcon} alt="Virtual Soccer" className="w-5 h-5 md:w-8 md:h-8 object-contain" />
            <span className="text-sm md:text-xl font-black tracking-tight">
              VIRTUAL <span className="text-accent">SOCCER</span>
            </span>
          </div>
          <div className="text-[8px] md:text-xs text-primary-foreground/60 text-right">
            New match <span className="text-accent font-bold">every 5 min!</span>
          </div>
        </div>

        {/* Locked banner */}
        {oddsLocked && !loading && (
          <div className="bg-destructive/90 text-white text-center py-1.5 text-xs font-bold flex items-center justify-center gap-2">
            <Lock size={12} />
            {inProgress ? "MATCH IN PROGRESS — Betting is closed" : "BETTING CLOSED — Match starting soon"}
          </div>
        )}

        {/* ── Mobile stream/tracker slider — full-width, outside any padded container ── */}
        {isMobile && (
          <div
            ref={mobileSliderRef}
            className="relative bg-black"
            style={{
              height: streamContainerH || 160,
              width: "100%",
              overflow: "hidden",
              WebkitMaskImage: "-webkit-radial-gradient(white, white)",
              clipPath: "inset(0)",
            }}
          >
            {/* iframe rendered at its native 277×231, scaled + cropped to show only the video area */}
            <iframe
              key={mobileSlide}
              src={mobileSlide === 0
                ? "https://zweb4ug.com/forteugvideo/index.php"
                : "https://zweb4ug.com/forteug/index.php"}
              title={mobileSlide === 0 ? "Virtual Soccer Stream" : "Virtual Soccer Tracker"}
              style={{
                display: "block",
                width: EMBED_W,
                height: EMBED_H,
                border: "none",
                transformOrigin: "0 0",
                transform: `scale(${streamScale}) translateY(-${EMBED_VIDEO_TOP}px)`,
              }}
              allowFullScreen
              scrolling="no"
            />
            {/* Label badge */}
            <div className="absolute top-1.5 left-2 z-10 text-[9px] font-black uppercase tracking-wider text-white/80 bg-black/60 px-1.5 py-0.5 rounded flex items-center gap-1 pointer-events-none">
              {mobileSlide === 0 ? <><Tv size={9} /> Stream</> : <><BarChart3 size={9} /> Tracker</>}
            </div>
            {/* Prev arrow */}
            <button
              onClick={() => setMobileSlide(s => Math.max(0, s - 1))}
              className="absolute left-1 top-1/2 -translate-y-1/2 z-20 w-6 h-6 flex items-center justify-center rounded-full bg-black/50 text-white"
            >
              <ChevronLeft size={13} />
            </button>
            {/* Next arrow */}
            <button
              onClick={() => setMobileSlide(s => Math.min(1, s + 1))}
              className="absolute right-1 top-1/2 -translate-y-1/2 z-20 w-6 h-6 flex items-center justify-center rounded-full bg-black/50 text-white"
            >
              <ChevronRight size={13} />
            </button>
            {/* Dot indicators */}
            <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-20 flex gap-1.5">
              {[0, 1].map(i => (
                <button
                  key={i}
                  onClick={() => setMobileSlide(i)}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${i === mobileSlide ? "bg-accent" : "bg-white/40"}`}
                />
              ))}
            </div>
          </div>
        )}

        {/* Main content */}
        <div className={`${isMobile ? "" : "grid grid-cols-[1fr_320px]"}`}>
          {/* Match cards area */}
          <div className="px-0 py-3 md:p-3">

            {loading ? (
              <div className="flex items-center justify-center py-20 gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                <span className="text-sm">Loading virtual matches...</span>
              </div>
            ) : error ? (
              <div className="text-center py-20 text-destructive">
                <p className="text-sm font-bold">{error}</p>
                <button onClick={fetchData} className="mt-2 text-xs underline cursor-pointer text-accent">
                  Retry
                </button>
              </div>
            ) : (
              <>
                {/* Match cards grid */}
                <div className={`flex gap-3 ${isMobile ? "flex-col" : ""}`}>
                  {matches.map((m) => (
                    <MatchCard key={m.itemId} match={m} locked={oddsLocked} />
                  ))}
                </div>

                {/* Results bar */}
                <div className="mt-4 bg-card border-t border-b border-border md:border md:rounded-lg overflow-hidden">
                  <div className="flex items-center border-b border-border">
                    <span className="px-4 py-2 text-xs font-bold uppercase text-accent">
                      Last 3 Results
                    </span>
                    <button
                      onClick={() => navigate("/vs-results")}
                      className="ml-auto px-4 py-2 text-xs font-bold uppercase cursor-pointer transition-colors text-muted-foreground hover:text-foreground hover:bg-accent/10"
                    >
                      All Results →
                    </button>
                  </div>
                  <div className="px-4 py-2 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
                    {results.slice(0, 3).map((r) => (
                      <span key={r.id} className="flex items-center gap-1">
                        <span className="text-accent font-bold">{r.dailyId}:</span>
                        <span>{r.home} vs {r.away}</span>
                        <span className="font-bold text-foreground">
                          {r.ftHome}:{r.ftAway}
                        </span>
                        <span className="opacity-60">
                          ({r.htHome}:{r.htAway})
                        </span>
                      </span>
                    ))}
                    {results.length === 0 && (
                      <span className="italic">No results yet</span>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right sidebar - Stream + BetSlip */}
          {!isMobile && (
            <div className="border-l border-border">
              {/* Stream/Tracker tabs */}
              <div className="flex border-b border-border">
                <button
                  onClick={() => setActiveTab("stream")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold uppercase cursor-pointer transition-colors ${
                    activeTab === "stream"
                      ? "bg-accent text-accent-foreground"
                      : "bg-secondary text-primary-foreground hover:opacity-90"
                  }`}
                >
                  <Tv size={14} /> Stream
                </button>
                <button
                  onClick={() => setActiveTab("tracker")}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-bold uppercase cursor-pointer transition-colors ${
                    activeTab === "tracker"
                      ? "bg-accent text-accent-foreground"
                      : "bg-secondary text-primary-foreground hover:opacity-90"
                  }`}
                >
                  <BarChart3 size={14} /> Tracker
                </button>
              </div>

              {/* Stream/Tracker content — native 277×231 scaled to fill 320px sidebar */}
              {(() => {
                const desktopScale = 320 / EMBED_W;
                const desktopH = Math.round(EMBED_VIDEO_H * desktopScale);
                return (
                  <div
                    className="bg-black overflow-hidden"
                    style={{ height: desktopH, width: "100%" }}
                  >
                    <iframe
                      key={activeTab}
                      src={activeTab === "stream"
                        ? "https://zweb4ug.com/forteugvideo/index.php"
                        : "https://zweb4ug.com/forteug/index.php"
                      }
                      title={activeTab === "stream" ? "Virtual Soccer Stream" : "Virtual Soccer Tracker"}
                      style={{
                        display: "block",
                        width: EMBED_W,
                        height: EMBED_H,
                        border: "none",
                        transformOrigin: "0 0",
                        transform: `scale(${desktopScale}) translateY(-${EMBED_VIDEO_TOP}px)`,
                      }}
                      allowFullScreen
                      scrolling="no"
                    />
                  </div>
                );
              })()}

              {/* Virtual BetSlip */}
              <VirtualBetSlip />
            </div>
          )}
        </div>
      </div>

      {isMobile && (
        <>
          <BottomNav onOpenBetSlip={() => setBetSlipOpen(true)} onOpenSports={() => setSportsOpen(true)} />
          <VirtualMobileBetSlipDrawer open={betSlipOpen} onClose={() => setBetSlipOpen(false)} />
          <MobileSportsDrawer
            open={sportsOpen}
            onClose={() => setSportsOpen(false)}
            activeSport="Soccer"
            onSportChange={() => {}}
          />
        </>
      )}
    </>
  );
};

const VirtualSoccerWithProvider = () => (
  <VirtualBetSlipProvider>
    <VirtualSoccer />
  </VirtualBetSlipProvider>
);

export default VirtualSoccerWithProvider;
