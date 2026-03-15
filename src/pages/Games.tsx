import { useState, useEffect, useRef, useCallback } from "react";
import spinWheelImg from "@assets/vector-realistic-illustration-casino-fortune-wheel-shiny-luck_1773356437343.avif";
import SiteHeader from "@/components/SiteHeader";
import BottomNav from "@/components/BottomNav";
import AuthModal from "@/components/AuthModal";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAuth } from "@/contexts/AuthContext";
import {
  getLucky3WinningNumbers,
  getLucky3RoundInfo,
  calcLucky3Payout,
  fmtCountdown,
  LUCKY3_ROUND_DURATION,
  type Lucky3RoundInfo,
} from "@/lib/lucky3";
import { toast } from "sonner";
import {
  Gamepad2, Play, ChevronLeft, Trophy, X, CheckCircle2,
  ListOrdered, Wallet, Target, CircleDot, Sparkles, Frown, Dices,
} from "lucide-react";

// ─── Games catalogue ───────────────────────────────────────────────────────────

const games = [
  {
    id: "lucky3",
    name: "Lucky 3",
    description: "Pick 3 lucky numbers and win big!",
    poster: "https://content.instructables.com/FHB/0RMS/KYLWMYD3/FHB0RMSKYLWMYD3.png",
    tag: "NEW",
    tagColor: "bg-accent text-accent-foreground",
    available: true,
  },
  { id: "spin2win", name: "Spin & Win", description: "Spin the wheel and land on your prize!", poster: spinWheelImg, tag: "NEW", tagColor: "bg-accent text-accent-foreground", available: true },
];

const POSTER = "https://content.instructables.com/FHB/0RMS/KYLWMYD3/FHB0RMSKYLWMYD3.png";

const statusStyle: Record<string, { bg: string; text: string; label: string }> = {
  pending: { bg: "rgba(234,179,8,0.15)", text: "#facc15", label: "Pending" },
  won:     { bg: "rgba(34,197,94,0.15)", text: "#4ade80", label: "Won" },
  lost:    { bg: "rgba(239,68,68,0.15)", text: "#f87171", label: "Lost" },
};

// ─── Lucky 3 inline game ───────────────────────────────────────────────────────

interface Bet { picks: number[]; stake: number; roundId: number; docId?: string }

const Lucky3Inline = ({ onBack }: { onBack: () => void }) => {
  const { isLoggedIn, balance, bonusBalance, bets, placeLucky3Bet } = useAuth();
  const totalBalance = balance + bonusBalance;

  const [round, setRound] = useState<Lucky3RoundInfo>(() => getLucky3RoundInfo());
  const [picks, setPicks] = useState<number[]>([]);
  const [stake, setStake] = useState("1000");
  const [activeBet, setActiveBet] = useState<Bet | null>(null);
  const [placing, setPlacing] = useState(false);
  const prevRoundRef = useRef(round.roundId);

  // Tick every second — always from wall clock, no caching
  useEffect(() => {
    const id = setInterval(() => {
      const info = getLucky3RoundInfo();
      setRound(info);
      if (info.roundId !== prevRoundRef.current) {
        prevRoundRef.current = info.roundId;
        setPicks([]);
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const { roundId, isRevealPhase, timeLeft } = round;

  const revealWinning = getLucky3WinningNumbers(roundId - 1);
  const stakeNum = Math.max(0, parseInt(stake) || 0);

  // Sync activeBet from Firebase bets for this round
  useEffect(() => {
    const found = bets.find(b => b.type === "lucky3" && b.roundId === roundId);
    if (found) {
      setActiveBet({ picks: found.picks ?? [], stake: found.stake, roundId: found.roundId!, docId: found.id });
    } else {
      setActiveBet(null);
    }
  }, [bets, roundId]);

  const alreadyBet = !!activeBet;
  const result =
    isRevealPhase && activeBet && activeBet.roundId === roundId - 1
      ? calcLucky3Payout(activeBet.picks, revealWinning, activeBet.stake)
      : null;

  // Check Firebase for last round's bet too
  const lastRoundBet = bets.find(b => b.type === "lucky3" && b.roundId === roundId - 1);
  const revealResult = isRevealPhase && lastRoundBet
    ? calcLucky3Payout(lastRoundBet.picks ?? [], revealWinning, lastRoundBet.stake)
    : null;

  const togglePick = (n: number) => {
    if (isRevealPhase || alreadyBet) return;
    setPicks(prev =>
      prev.includes(n)
        ? prev.filter(x => x !== n)
        : prev.length < 3 ? [...prev, n].sort((a, b) => a - b) : prev
    );
  };

  const handlePlaceBet = async () => {
    if (!isLoggedIn) { toast.error("Please log in to place a bet"); return; }
    if (picks.length !== 3) { toast.error("Pick exactly 3 numbers"); return; }
    if (stakeNum < 100) { toast.error("Minimum stake is UGX 100"); return; }
    if (stakeNum > totalBalance) { toast.error("Insufficient balance"); return; }
    if (isRevealPhase) { toast.error("Wait for the next round to start"); return; }
    setPlacing(true);
    try {
      await placeLucky3Bet(picks, stakeNum, roundId);
      // Optimistic update — show confirmation immediately before Firebase responds
      setActiveBet({ picks: [...picks], stake: stakeNum, roundId });
      toast.success("Bet placed! Good luck");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to place bet");
    } finally {
      setPlacing(false);
    }
  };

  // During reveal phase, use last round's bet picks so they stay visible
  const picksToShow: number[] = isRevealPhase && lastRoundBet
    ? (lastRoundBet.picks ?? [])
    : alreadyBet
    ? activeBet!.picks
    : picks;

  return (
    <div className="w-full flex-1 flex flex-col relative" style={{ minHeight: "calc(100vh - 58px)" }}>
      {/* Background */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url(${POSTER})`, filter: "blur(8px) brightness(0.25) saturate(1.3)", transform: "scale(1.06)" }}
      />
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg,rgba(0,0,0,.6) 0%,rgba(5,10,30,.88) 55%,rgba(0,0,0,.96) 100%)" }} />

      <div className="relative z-10 flex flex-col items-center w-full px-3 pt-3 pb-3 gap-2.5 overflow-hidden" style={{ maxHeight: "calc(100vh - 58px)" }}>

        {/* ── Top bar ── */}
        <div className="w-full max-w-sm flex items-center gap-2">
          <button
            onClick={onBack}
            data-testid="button-back-lobby"
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            style={{ background: "radial-gradient(circle,#f59e0b,#b45309)", boxShadow: "0 0 8px #f59e0b88" }}
          >
            <ChevronLeft size={16} className="text-white" />
          </button>
          <div className="flex-1 text-center">
            <div className="text-base font-black uppercase tracking-widest leading-none" style={{ color: "#facc15", textShadow: "0 0 16px #facc15,0 2px 3px #000" }}>
              Lucky 3
            </div>
            <div className="text-[10px] text-white/50">4× Multiplier · Pick 3 to Win</div>
          </div>
          {/* Balance holder */}
          <div
            className="flex flex-col items-end shrink-0 px-2.5 py-1.5 rounded-xl"
            style={{
              background: "linear-gradient(135deg,rgba(250,204,21,.18),rgba(245,158,11,.1))",
              border: "1px solid rgba(250,204,21,.35)",
              boxShadow: "0 0 10px rgba(250,204,21,.12)",
              minWidth: "72px",
            }}
          >
            <div className="text-[8px] font-bold uppercase tracking-wider leading-none" style={{ color: "rgba(250,204,21,.6)" }}>
              Balance
            </div>
            <div className="text-[11px] font-black leading-tight" style={{ color: "#facc15", textShadow: "0 0 8px #facc1588" }}>
              {isLoggedIn ? `UGX ${totalBalance.toLocaleString()}` : "—"}
            </div>
          </div>
        </div>

        {/* ── Phase banner ── */}
        <div className="w-full max-w-sm">
          {isRevealPhase ? (
            <div className="rounded-lg px-3 py-1.5 text-center text-[11px] font-bold flex items-center justify-center gap-1.5" style={{ background: "rgba(250,204,21,.12)", border: "1px solid #facc1555", color: "#facc15" }}>
              <Target size={11} /> Round #{roundId - 1} Results — New round in <span className="font-black">{timeLeft}s</span>
            </div>
          ) : (
            <div className="rounded-lg px-3 py-1.5 text-center text-[11px] font-bold flex items-center justify-center gap-1.5" style={{ background: "rgba(34,197,94,.1)", border: "1px solid #22c55e44", color: "#4ade80" }}>
              <CircleDot size={11} /> Round #{roundId} — Closes in <span className="font-black">{fmtCountdown(timeLeft)}</span>
            </div>
          )}
        </div>

        {/* ── Winning + Picks boxes (side by side, compact) ── */}
        <div className="w-full max-w-sm flex gap-3 items-start">
          {/* Winning numbers */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <div className="text-[9px] font-black uppercase tracking-wider text-white/40">Winning</div>
            <div className="flex gap-1.5 justify-center">
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  className="w-11 h-11 rounded-xl flex items-center justify-center font-black text-lg transition-all duration-500"
                  style={isRevealPhase
                    ? { background: "linear-gradient(135deg,#1a4731,#14532d)", border: "2px solid #22c55e", boxShadow: "0 0 14px #22c55e44", color: "#4ade80" }
                    : { background: "linear-gradient(135deg,#1e293b,#0f172a)", border: "2px solid #334155", color: "#475569" }}
                >
                  {isRevealPhase ? revealWinning[i] : "?"}
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center pt-5 text-white/20 text-xs font-bold">vs</div>

          {/* User picks */}
          <div className="flex-1 flex flex-col items-center gap-1.5">
            <div className="text-[9px] font-black uppercase tracking-wider text-white/40">Your Picks</div>
            <div className="flex gap-1.5 justify-center">
              {[0, 1, 2].map(i => {
                const num = picksToShow[i];
                const isMatch = isRevealPhase && num !== undefined && revealWinning.includes(num);
                const isMiss = isRevealPhase && num !== undefined && !revealWinning.includes(num);
                return (
                  <div
                    key={i}
                    className="w-11 h-11 rounded-xl flex items-center justify-center font-black text-lg transition-all duration-300"
                    style={num !== undefined
                      ? isMatch
                        ? { background: "linear-gradient(135deg,#22c55e,#15803d)", border: "2px solid #4ade80", boxShadow: "0 0 14px #22c55e66", color: "#fff" }
                        : isMiss
                        ? { background: "linear-gradient(135deg,#7f1d1d,#991818)", border: "2px solid #ef4444", color: "#fff" }
                        : { background: "linear-gradient(135deg,#f59e0b,#d97706)", border: "2px solid #fbbf24", boxShadow: "0 0 10px #f59e0b55", color: "#fff" }
                      : { background: "linear-gradient(135deg,#1e293b,#0f172a)", border: "2px dashed #334155", color: "#334155" }}
                  >
                    {num !== undefined ? num : "—"}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* ── Result banner (reveal phase) ── */}
        {isRevealPhase && lastRoundBet && revealResult && (
          <div
            className="w-full max-w-sm rounded-xl px-3 py-2.5"
            style={{
              background: revealResult.payout > 0 ? "rgba(34,197,94,.14)" : "rgba(239,68,68,.14)",
              border: `1px solid ${revealResult.payout > 0 ? "#22c55e55" : "#ef444455"}`,
            }}
          >
            {/* Bet details */}
            <div className="flex flex-col gap-0.5 mb-1.5 text-[10px]">
              <div className="flex justify-between">
                <span style={{ color: "rgba(255,255,255,.4)" }}>Round <span className="text-white/60 font-bold">#{roundId - 1}</span></span>
                <span style={{ color: "rgba(255,255,255,.4)" }}>Stake <span className="text-white/60 font-bold">UGX {lastRoundBet.stake.toLocaleString()}</span></span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "rgba(255,255,255,.4)" }}>Picks <span className="font-bold" style={{ color: "#93c5fd" }}>{(lastRoundBet.picks ?? []).join(", ")}</span></span>
                <span style={{ color: "rgba(255,255,255,.4)" }}>Winning <span className="font-bold" style={{ color: "#4ade80" }}>{revealWinning.join(", ")}</span></span>
              </div>
              <div className="flex justify-between" style={{ color: "rgba(255,255,255,.4)" }}>
                <span>Matched <span className="font-bold text-white/70">{revealResult.matched}/3</span></span>
                {(() => {
                  const matchedNums = (lastRoundBet.picks ?? []).filter(p => revealWinning.includes(p));
                  return matchedNums.length > 0 ? (
                    <span>result <span className="font-bold" style={{ color: "#fbbf24" }}>{matchedNums.join(", ")}</span></span>
                  ) : (
                    <span>result <span className="font-bold text-red-400">none</span></span>
                  );
                })()}
              </div>
            </div>
            {/* Win/loss result */}
            {revealResult.payout > 0 ? (
              <div className="flex items-center justify-center gap-1.5">
                <Trophy size={14} className="text-yellow-400" />
                <span className="text-sm font-black" style={{ color: "#4ade80" }}>You Won!</span>
                <span className="text-xs font-black text-yellow-300">UGX {revealResult.payout.toLocaleString()}</span>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-1.5">
                <X size={14} className="text-red-400" />
                <span className="text-sm font-black text-red-400">Better luck next round!</span>
              </div>
            )}
          </div>
        )}

        {/* ── Number picker (betting phase, before bet) ── */}
        {!isRevealPhase && !alreadyBet && (
          <div className="w-full max-w-sm">
            <div className="text-[9px] font-black uppercase tracking-wider mb-1.5 text-center text-white/40">
              Pick 3 numbers (1–20)
            </div>
            <div className="grid grid-cols-5 gap-1">
              {Array.from({ length: 20 }, (_, i) => i + 1).map(n => {
                const sel = picks.includes(n);
                return (
                  <button
                    key={n}
                    onClick={() => togglePick(n)}
                    data-testid={`pick-num-${n}`}
                    className="h-9 rounded-lg font-black text-sm transition-all duration-150 cursor-pointer active:scale-95 select-none"
                    style={sel
                      ? { background: "linear-gradient(135deg,#f59e0b,#d97706)", border: "2px solid #fbbf24", boxShadow: "0 0 10px #f59e0b77", color: "#fff", transform: "scale(1.06)" }
                      : { background: "linear-gradient(135deg,#1e3a5f,#0f2040)", border: "2px solid #2563eb33", color: "#93c5fd" }}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Stake + Place Bet (betting phase, before bet) ── */}
        {!isRevealPhase && !alreadyBet && (
          <div className="w-full max-w-sm flex flex-col gap-2">
            {/* Balance + stake row */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-lg px-2.5 h-10 flex-1" style={{ background: "rgba(15,23,42,.8)", border: "1px solid #334155" }}>
                <span className="text-[10px] text-white/40 font-bold shrink-0">UGX</span>
                <input
                  type="number" min={100} step={100} value={stake}
                  onChange={e => setStake(e.target.value)}
                  data-testid="input-stake"
                  className="flex-1 bg-transparent text-white font-black text-sm outline-none w-full"
                  placeholder="1000"
                />
              </div>
              {[500, 1000, 5000].map(s => (
                <button
                  key={s}
                  onClick={() => setStake(String(s))}
                  data-testid={`chip-${s}`}
                  className="h-10 px-2 rounded-lg text-[10px] font-black cursor-pointer hover:opacity-90 active:scale-95 shrink-0"
                  style={{ background: "rgba(124,58,237,.25)", border: "1px solid #7c3aed44", color: "#c4b5fd" }}
                >
                  {s >= 1000 ? `${s / 1000}K` : s}
                </button>
              ))}
            </div>

            {/* Payout info */}
            <div className="flex justify-between text-[10px] px-1" style={{ color: "#94a3b8" }}>
              <span>3 match → <span className="text-yellow-300 font-black">UGX {(stakeNum * 5).toLocaleString()}</span></span>
              <span>2 match → <span className="text-blue-300 font-black">UGX {(stakeNum * 2).toLocaleString()}</span></span>
            </div>

            {/* Balance line */}
            {isLoggedIn && (
              <div className="text-[10px] text-center" style={{ color: "#64748b" }}>
                Balance: <span className="font-bold text-white/60">UGX {totalBalance.toLocaleString()}</span>
              </div>
            )}

            <button
              onClick={handlePlaceBet}
              disabled={picks.length !== 3 || stakeNum < 100 || placing}
              data-testid="button-place-bet"
              className="w-full h-11 rounded-xl font-black text-sm uppercase tracking-wide transition-all cursor-pointer active:scale-[.98] disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: picks.length === 3 && stakeNum >= 100 ? "linear-gradient(135deg,#22c55e,#15803d)" : "rgba(30,41,59,.8)",
                border: picks.length === 3 && stakeNum >= 100 ? "2px solid #4ade80" : "2px solid #334155",
                color: "#fff",
                boxShadow: picks.length === 3 && stakeNum >= 100 ? "0 0 16px #22c55e44" : "none",
              }}
            >
              {placing ? "Placing…" : picks.length < 3 ? `Pick ${3 - picks.length} more` : !isLoggedIn ? "Login to Bet" : "Place Bet"}
            </button>
          </div>
        )}

        {/* ── Bet placed waiting state ── */}
        {!isRevealPhase && alreadyBet && (
          <div className="w-full max-w-sm rounded-xl px-3 py-3 text-center" style={{ background: "rgba(124,58,237,.15)", border: "1px solid #7c3aed44" }}>
            <CheckCircle2 size={24} className="mx-auto mb-1 text-purple-400" />
            <div className="text-white font-black text-sm mb-0.5">Bet Placed!</div>
            <div className="text-[11px]" style={{ color: "#94a3b8" }}>
              Stake <span className="font-bold text-yellow-300">UGX {activeBet!.stake.toLocaleString()}</span> · Picks{" "}
              <span className="font-bold text-blue-300">{activeBet!.picks.join(", ")}</span>
            </div>
            <div className="text-[10px] mt-1" style={{ color: "#64748b" }}>
              Results in <span className="font-black text-yellow-400">{fmtCountdown(timeLeft)}</span>
            </div>
          </div>
        )}

        {/* ── Reveal phase, no bet ── */}
        {isRevealPhase && !revealResult && (
          <div className="w-full max-w-sm rounded-xl px-3 py-2.5 text-center" style={{ background: "rgba(15,23,42,.5)", border: "1px solid #1e293b" }}>
            <div className="text-white/40 text-xs">No bet placed this round.</div>
            <div className="text-[10px] mt-0.5" style={{ color: "#64748b" }}>
              New round in <span className="font-black text-yellow-400">{timeLeft}s</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Spin & Win game ──────────────────────────────────────────────────────────

const SPIN_SEGS = [
  { label: "LOSE", mult: 0,   color: "#0f172a", hi: "#1e293b" },
  { label: "1.5×", mult: 1.5, color: "#1d4ed8", hi: "#3b82f6" },
  { label: "LOSE", mult: 0,   color: "#1e293b", hi: "#334155" },
  { label: "2×",   mult: 2,   color: "#166534", hi: "#22c55e" },
  { label: "LOSE", mult: 0,   color: "#0f172a", hi: "#1e293b" },
  { label: "3×",   mult: 3,   color: "#7c3aed", hi: "#a78bfa" },
  { label: "LOSE", mult: 0,   color: "#1e293b", hi: "#334155" },
  { label: "1.5×", mult: 1.5, color: "#dc2626", hi: "#f87171" },
  { label: "LOSE", mult: 0,   color: "#0f172a", hi: "#1e293b" },
  { label: "5×",   mult: 5,   color: "#b45309", hi: "#fde68a" },
  { label: "LOSE", mult: 0,   color: "#1e293b", hi: "#334155" },
  { label: "2×",   mult: 2,   color: "#0e7490", hi: "#67e8f9" },
];

const SpinWinGame = ({ onBack }: { onBack: () => void }) => {
  const { isLoggedIn, balance, bonusBalance, placeSpinWinBet } = useAuth();
  const totalBalance = balance + bonusBalance;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotRef = useRef(0);
  const animRef = useRef<number>();
  const [spinning, setSpinning] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [stake, setStake] = useState("500");
  const [result, setResult] = useState<{ mult: number; label: string; payout: number } | null>(null);
  const [showResult, setShowResult] = useState(false);
  const stakeNum = parseInt(stake) || 0;
  const N = SPIN_SEGS.length;

  const drawWheel = useCallback((rot: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width;
    const cx = W / 2;
    const cy = W / 2;
    const outerR = cx - 2;
    const ringW = 14;
    const wheelR = outerR - ringW;
    const sa = (2 * Math.PI) / N;

    ctx.clearRect(0, 0, W, W);

    // Gold outer ring
    const goldG = ctx.createLinearGradient(0, 0, W, W);
    goldG.addColorStop(0, "#fef3c7");
    goldG.addColorStop(0.25, "#fbbf24");
    goldG.addColorStop(0.5, "#d97706");
    goldG.addColorStop(0.75, "#fbbf24");
    goldG.addColorStop(1, "#92400e");
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = goldG;
    ctx.fill();

    // Studs on ring
    for (let i = 0; i < N * 2; i++) {
      const a = (Math.PI * 2 / (N * 2)) * i + rot;
      const sx = cx + (outerR - 7) * Math.cos(a - Math.PI / 2);
      const sy = cy + (outerR - 7) * Math.sin(a - Math.PI / 2);
      ctx.beginPath();
      ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? "#fffbeb" : "#78350f";
      ctx.fill();
    }

    // Segments
    for (let i = 0; i < N; i++) {
      const startA = rot + i * sa - Math.PI / 2;
      const endA = startA + sa;
      const midA = startA + sa / 2;
      const seg = SPIN_SEGS[i];

      // Segment fill with gradient
      const gx1 = cx + wheelR * 0.15 * Math.cos(midA);
      const gy1 = cy + wheelR * 0.15 * Math.sin(midA);
      const gx2 = cx + wheelR * Math.cos(midA);
      const gy2 = cy + wheelR * Math.sin(midA);
      const segG = ctx.createLinearGradient(gx1, gy1, gx2, gy2);
      segG.addColorStop(0, seg.hi + "55");
      segG.addColorStop(1, seg.color);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, wheelR, startA, endA);
      ctx.closePath();
      ctx.fillStyle = segG;
      ctx.fill();
      ctx.strokeStyle = "#f59e0b88";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Text — radially outward from center
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(midA);
      ctx.textAlign = "right";
      ctx.fillStyle = seg.mult > 0 ? "#ffffff" : "#64748b";
      ctx.font = `bold ${Math.max(9, W * 0.052)}px system-ui,sans-serif`;
      ctx.shadowColor = "rgba(0,0,0,0.7)";
      ctx.shadowBlur = 4;
      ctx.fillText(seg.label, wheelR - 10, 4);
      ctx.restore();
    }

    // Inner hub
    const hubG = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 22);
    hubG.addColorStop(0, "#fef3c7");
    hubG.addColorStop(0.5, "#f59e0b");
    hubG.addColorStop(1, "#78350f");
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = hubG;
    ctx.fill();
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `bold ${W * 0.04}px system-ui`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowBlur = 0;
    ctx.fillText("*", cx, cy);
  }, [N]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 220;
    canvas.height = 220;
    drawWheel(0);
  }, [drawWheel]);

  const spin = async () => {
    if (spinning || placing) return;
    if (!isLoggedIn) { toast.error("Please log in to play"); return; }
    if (stakeNum < 100) { toast.error("Minimum stake is UGX 100"); return; }
    if (stakeNum > totalBalance) { toast.error("Insufficient balance"); return; }

    // Weighted odds: LOSE ~82%, 1.5× ~9%, 2× ~5%, 3× ~3%, 5× ~1%
    const WEIGHTS = [14, 5, 13, 2.5, 14, 1.5, 13, 4, 14, 1, 13, 2.5];
    const totalW = WEIGHTS.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    let winIdx = 0;
    for (let i = 0; i < N; i++) { r -= WEIGHTS[i]; if (r <= 0) { winIdx = i; break; } }
    const winSeg = SPIN_SEGS[winIdx];
    const payout = winSeg.mult > 0 ? Math.round(stakeNum * winSeg.mult) : 0;

    // Deduct stake + credit payout now (instant game)
    setPlacing(true);
    try {
      await placeSpinWinBet(stakeNum, winSeg.mult);
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to place bet");
      setPlacing(false);
      return;
    }
    setPlacing(false);
    setResult(null);
    setShowResult(false);
    setSpinning(true);

    // Calculate target rotation: bring segment winIdx to pointer (top)
    const sa = (2 * Math.PI) / N;
    const segCenter = winIdx * sa + sa / 2;          // from 12 o'clock
    const toTop = (2 * Math.PI - segCenter) % (2 * Math.PI);
    const currentRem = rotRef.current % (2 * Math.PI);
    let extra = toTop - currentRem;
    if (extra < 0.2) extra += 2 * Math.PI;          // ensure visible movement
    const totalSpin = extra + 6 * 2 * Math.PI;       // 6 full rotations
    const startRot = rotRef.current;
    const endRot = startRot + totalSpin;
    const duration = 4200;
    const startTime = performance.now();

    function easeOut(t: number) { return 1 - Math.pow(1 - t, 3); }

    function animate(now: number) {
      const t = Math.min((now - startTime) / duration, 1);
      const current = startRot + totalSpin * easeOut(t);
      rotRef.current = current;
      drawWheel(current);
      if (t < 1) {
        animRef.current = requestAnimationFrame(animate);
      } else {
        rotRef.current = endRot;
        setSpinning(false);
        setResult({ mult: winSeg.mult, label: winSeg.label, payout });
        setShowResult(true);
      }
    }
    animRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current); }, []);

  return (
    <div className="w-full flex-1 flex flex-col relative" style={{ minHeight: "calc(100vh - 58px)" }}>
      {/* BG */}
      <div className="absolute inset-0" style={{ background: "linear-gradient(160deg,#0a0a1a 0%,#0d1b2a 40%,#0a0f1e 100%)" }} />
      <div className="absolute inset-0 opacity-10" style={{ backgroundImage: `url(${spinWheelImg})`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(20px) saturate(1.5)", transform: "scale(1.1)" }} />
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 0%,rgba(245,158,11,.12) 0%,transparent 65%)" }} />

      <div className="relative z-10 flex flex-col items-center w-full px-3 pt-3 pb-4 gap-2.5">
        {/* Top bar */}
        <div className="w-full max-w-sm flex items-center gap-2">
          <button
            onClick={onBack}
            data-testid="button-back-spinwin"
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
            style={{ background: "radial-gradient(circle,#f59e0b,#b45309)", boxShadow: "0 0 8px #f59e0b88" }}
          >
            <ChevronLeft size={16} className="text-white" />
          </button>
          <div className="flex-1 text-center">
            <div className="text-base font-black uppercase tracking-widest leading-none" style={{ color: "#fbbf24", textShadow: "0 0 16px #f59e0b,0 2px 3px #000" }}>
              Spin &amp; Win
            </div>
            <div className="text-[10px] text-white/40">Spin the wheel · Win up to 5×</div>
          </div>
          {/* Balance holder */}
          <div
            className="flex flex-col items-end shrink-0 px-2.5 py-1.5 rounded-xl"
            style={{
              background: "linear-gradient(135deg,rgba(250,204,21,.18),rgba(245,158,11,.1))",
              border: "1px solid rgba(250,204,21,.35)",
              boxShadow: "0 0 10px rgba(250,204,21,.12)",
              minWidth: "72px",
            }}
          >
            <div className="text-[8px] font-bold uppercase tracking-wider leading-none" style={{ color: "rgba(250,204,21,.6)" }}>Balance</div>
            <div className="text-[11px] font-black leading-tight" style={{ color: "#facc15", textShadow: "0 0 8px #facc1588" }}>
              {isLoggedIn ? `UGX ${totalBalance.toLocaleString()}` : "—"}
            </div>
          </div>
        </div>

        {/* Wheel container */}
        <div className="relative flex items-center justify-center mt-0.5">
          {/* Glowing ring behind wheel */}
          <div className="absolute rounded-full" style={{ width: 240, height: 240, background: "radial-gradient(circle,rgba(245,158,11,.22) 0%,transparent 70%)", filter: "blur(10px)" }} />
          {/* Pointer arrow */}
          <div
            className="absolute top-0 left-1/2 z-20"
            style={{
              transform: "translate(-50%, -9px)",
              width: 0, height: 0,
              borderLeft: "9px solid transparent",
              borderRight: "9px solid transparent",
              borderTop: "20px solid #ef4444",
              filter: "drop-shadow(0 2px 6px #ef444488)",
            }}
          />
          {/* Shadow under wheel */}
          <div className="absolute bottom-0 rounded-full" style={{ width: 200, height: 16, background: "rgba(0,0,0,.5)", filter: "blur(10px)", transform: "translateY(10px)" }} />
          <canvas
            ref={canvasRef}
            data-testid="canvas-spin-wheel"
            style={{ width: 220, height: 220, borderRadius: "50%", boxShadow: "0 0 28px rgba(245,158,11,.4), 0 0 56px rgba(245,158,11,.18)" }}
          />
        </div>

        {/* Result overlay */}
        {showResult && result && (
          <div
            className="w-full max-w-sm rounded-xl px-4 py-3 text-center"
            style={{
              background: result.mult > 0
                ? "linear-gradient(135deg,rgba(34,197,94,.22),rgba(16,185,129,.14))"
                : "linear-gradient(135deg,rgba(239,68,68,.2),rgba(185,28,28,.12))",
              border: `2px solid ${result.mult > 0 ? "#22c55e88" : "#ef444488"}`,
              boxShadow: result.mult > 0
                ? "0 0 28px rgba(34,197,94,.35), 0 0 8px rgba(34,197,94,.2)"
                : "0 0 24px rgba(239,68,68,.3), 0 0 8px rgba(239,68,68,.15)",
              animation: result.mult > 0 ? "spinWin .45s cubic-bezier(.22,1,.36,1)" : "spinLose .4s cubic-bezier(.22,1,.36,1)",
            }}
          >
            {result.mult > 0 ? (
              <>
                <Sparkles size={24} className="mx-auto mb-0.5 text-yellow-300" style={{ animation: "bounce 0.6s ease infinite alternate" }} />
                <div className="text-xl font-black" style={{ color: "#4ade80", textShadow: "0 0 18px #22c55e, 0 0 4px #22c55e" }}>YOU WIN!</div>
                <div className="text-base font-black text-yellow-300" style={{ textShadow: "0 0 10px #fbbf2488" }}>UGX {result.payout.toLocaleString()}</div>
                <div className="text-[10px] mt-0.5" style={{ color: "#4ade8099" }}>{result.label} multiplier on UGX {stakeNum.toLocaleString()}</div>
              </>
            ) : (
              <>
                <Frown size={24} className="mx-auto mb-0.5 text-red-400" />
                <div className="text-base font-black text-red-400" style={{ textShadow: "0 0 12px #ef444466" }}>Better Luck Next Spin!</div>
                <div className="text-[10px] mt-0.5 text-red-400/60">Stake UGX {stakeNum.toLocaleString()} lost</div>
              </>
            )}
          </div>
        )}

        {/* Stake row + spin button */}
        <div className="w-full max-w-sm flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg px-2.5 h-10 flex-1" style={{ background: "rgba(15,23,42,.85)", border: "1px solid #334155" }}>
              <span className="text-[10px] text-white/40 font-bold shrink-0">UGX</span>
              <input
                type="number" min={100} step={100} value={stake}
                onChange={e => setStake(e.target.value)}
                data-testid="input-spin-stake"
                className="flex-1 bg-transparent text-white font-black text-sm outline-none w-full"
                placeholder="500"
              />
            </div>
            {[500, 1000, 2000].map(s => (
              <button
                key={s}
                onClick={() => setStake(String(s))}
                data-testid={`chip-spin-${s}`}
                className="h-10 px-2 rounded-lg text-[10px] font-black cursor-pointer hover:opacity-90 active:scale-95 shrink-0"
                style={{ background: "rgba(245,158,11,.2)", border: "1px solid rgba(245,158,11,.3)", color: "#fde68a" }}
              >
                {s >= 1000 ? `${s / 1000}K` : s}
              </button>
            ))}
          </div>

          {/* Prize info */}
          <div className="flex justify-between text-[10px] px-1" style={{ color: "#64748b" }}>
            <span>5× → <span className="text-yellow-300 font-black">UGX {(stakeNum * 5).toLocaleString()}</span></span>
            <span>3× → <span className="text-purple-300 font-black">UGX {(stakeNum * 3).toLocaleString()}</span></span>
            <span>2× → <span className="text-green-300 font-black">UGX {(stakeNum * 2).toLocaleString()}</span></span>
          </div>

          <button
            onClick={spin}
            disabled={spinning || placing || stakeNum < 100}
            data-testid="button-spin"
            className="w-full h-12 rounded-xl font-black text-base uppercase tracking-widest transition-all cursor-pointer active:scale-[.98] disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              background: spinning || placing ? "rgba(30,41,59,.8)" : "linear-gradient(135deg,#f59e0b,#d97706,#f59e0b)",
              border: "2px solid #fbbf24",
              color: "#fff",
              boxShadow: spinning || placing ? "none" : "0 0 20px rgba(245,158,11,.5)",
              textShadow: "0 1px 3px rgba(0,0,0,.5)",
            }}
          >
            {placing ? "Processing…" : spinning ? "Spinning…" : <span className="flex items-center justify-center gap-2"><Dices size={16} /> SPIN!</span>}
          </button>
        </div>
      </div>
    </div>
  );
};

// ─── My Bets tab for games ────────────────────────────────────────────────────

const Lucky3Bets = () => {
  const { isLoggedIn, bets } = useAuth();
  const lucky3Bets = bets.filter(b => b.type === "lucky3" || b.type === "spinwin").slice(0, 20);

  if (!isLoggedIn) {
    return (
      <div className="text-center py-10 text-muted-foreground text-sm">
        Log in to see your Lucky 3 bet history.
      </div>
    );
  }

  if (lucky3Bets.length === 0) {
    return (
      <div className="text-center py-10 text-muted-foreground text-sm">
        No Lucky 3 bets yet. Play a round to get started!
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {lucky3Bets.map(bet => {
        const s = statusStyle[bet.status] ?? statusStyle.pending;
        return (
          <div key={bet.id} className="bg-card border border-border rounded-xl p-3 flex flex-col gap-1.5" data-testid={`bet-lucky3-${bet.id}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-foreground">Round #{bet.roundId}</span>
                <span className="text-[10px] text-muted-foreground">{bet.date}</span>
              </div>
              <span
                className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase"
                style={{ background: s.bg, color: s.text }}
              >
                {s.label}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div>
                <span className="text-muted-foreground">Picks: </span>
                <span className="font-bold text-foreground">{(bet.picks ?? []).join(", ")}</span>
              </div>
              {bet.winningNumbers && bet.winningNumbers.length > 0 && (
                <div>
                  <span className="text-muted-foreground">Winning: </span>
                  <span className="font-bold text-foreground">{bet.winningNumbers.join(", ")}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs flex-wrap">
              <div>
                <span className="text-muted-foreground">Stake: </span>
                <span className="font-bold text-foreground">UGX {bet.stake.toLocaleString()}</span>
              </div>
              {bet.status === "won" && (
                <div>
                  <span className="text-muted-foreground">Won: </span>
                  <span className="font-black text-green-400">UGX {bet.potentialWin.toLocaleString()}</span>
                </div>
              )}
              {bet.matchedCount !== undefined && bet.matchedCount !== null && (
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Matched: </span>
                  <span className="font-bold text-foreground">{bet.matchedCount}/3</span>
                  {bet.type === "lucky3" && bet.picks && bet.winningNumbers && bet.winningNumbers.length > 0 && (() => {
                    const matchedNums = bet.picks.filter(p => (bet.winningNumbers ?? []).includes(p));
                    return (
                      <span className="text-muted-foreground">
                        result <span className="font-bold" style={{ color: matchedNums.length > 0 ? "#fbbf24" : "#f87171" }}>
                          {matchedNums.length > 0 ? matchedNums.join(", ") : "none"}
                        </span>
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ─── Games lobby ─────────────────────────────────────────────────────────────

const Games = () => {
  const isMobile = useIsMobile();
  const { isLoggedIn, balance, bonusBalance } = useAuth();
  const [playing, setPlaying] = useState<string | null>(null);
  const [lobbyTab, setLobbyTab] = useState<"games" | "mybets">("games");
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingGame, setPendingGame] = useState<string | null>(null);

  // Auto-launch game once user logs in
  useEffect(() => {
    if (isLoggedIn && pendingGame) {
      setPlaying(pendingGame);
      setPendingGame(null);
      setAuthOpen(false);
    }
  }, [isLoggedIn, pendingGame]);

  const handlePlayNow = (gameId: string) => {
    if (!isLoggedIn) {
      setPendingGame(gameId);
      setAuthOpen(true);
      return;
    }
    setPlaying(gameId);
  };

  const totalBalance = balance + bonusBalance;

  return (
    <>
      <SiteHeader />
      <div className={`min-h-screen pt-[58px] md:pt-[72px] ${isMobile ? "pb-20" : ""} bg-background flex flex-col`}>
        {playing === "lucky3" ? (
          <Lucky3Inline onBack={() => setPlaying(null)} />
        ) : playing === "spin2win" ? (
          <SpinWinGame onBack={() => setPlaying(null)} />
        ) : (
          <>
            {/* Page header */}
            <div className="bg-primary px-2.5 py-1.5 md:px-4 md:py-4">
              <div className="max-w-5xl mx-auto flex items-center gap-2">
                <div className="w-6 h-6 md:w-9 md:h-9 rounded-lg md:rounded-xl bg-accent/20 flex items-center justify-center shrink-0">
                  <Gamepad2 className="w-3 h-3 md:w-4 md:h-4 text-accent" />
                </div>
                <div className="flex-1 min-w-0">
                  <h1 className="text-[11px] md:text-lg font-extrabold text-primary-foreground leading-tight">Games Lobby</h1>
                  <p className="text-[8px] md:text-[10px] text-primary-foreground/60 leading-tight truncate">Play exciting games and win real UGX</p>
                </div>
                {/* Balance display */}
                {isLoggedIn && (
                  <div
                    className="flex items-center gap-1 px-2 py-0.5 md:px-3 md:py-1.5 rounded-lg md:rounded-xl shrink-0"
                    style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.15)" }}
                  >
                    <Wallet size={9} className="text-accent md:w-[11px] md:h-[11px]" />
                    <div className="text-right">
                      <div className="text-[7px] md:text-[9px] text-primary-foreground/50 leading-none">Balance</div>
                      <div className="text-[10px] md:text-xs font-black text-primary-foreground leading-tight">
                        UGX {totalBalance.toLocaleString()}
                      </div>
                    </div>
                  </div>
                )}
                {!isLoggedIn && (
                  <button
                    onClick={() => setAuthOpen(true)}
                    data-testid="button-login-games"
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[9px] md:text-[10px] font-bold cursor-pointer hover:opacity-90 transition-opacity shrink-0"
                    style={{ background: "hsl(var(--accent))", color: "hsl(var(--accent-foreground))" }}
                  >
                    Login to Play
                  </button>
                )}
              </div>
            </div>

            {/* Tabs */}
            <div className="max-w-5xl mx-auto w-full px-3 md:px-6 pt-3">
              <div className="flex gap-1 bg-muted rounded-lg p-0.5 w-fit">
                <button
                  onClick={() => setLobbyTab("games")}
                  data-testid="tab-games"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer"
                  style={lobbyTab === "games"
                    ? { background: "hsl(var(--card))", color: "hsl(var(--foreground))", boxShadow: "0 1px 3px rgba(0,0,0,.15)" }
                    : { color: "hsl(var(--muted-foreground))" }}
                >
                  <Gamepad2 size={12} /> Games
                </button>
                <button
                  onClick={() => setLobbyTab("mybets")}
                  data-testid="tab-mybets"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer"
                  style={lobbyTab === "mybets"
                    ? { background: "hsl(var(--card))", color: "hsl(var(--foreground))", boxShadow: "0 1px 3px rgba(0,0,0,.15)" }
                    : { color: "hsl(var(--muted-foreground))" }}
                >
                  <ListOrdered size={12} /> My Bets
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="max-w-5xl mx-auto px-3 md:px-6 py-3 md:py-5 w-full">
              {lobbyTab === "games" ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
                  {games.map(game => (
                    <div
                      key={game.id}
                      className={`bg-card border border-border rounded-xl overflow-hidden flex flex-col group transition-transform ${game.available ? "hover:-translate-y-0.5 hover:border-accent/50" : "opacity-75"}`}
                    >
                      <div className="relative aspect-[4/3] bg-muted overflow-hidden">
                        {game.poster
                          ? <img src={game.poster} alt={game.name} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
                          : <div className="w-full h-full flex items-center justify-center"><Gamepad2 className="w-10 h-10 text-muted-foreground/40" /></div>
                        }
                        <span className={`absolute top-2 left-2 text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wide ${game.tagColor}`}>{game.tag}</span>
                      </div>
                      <div className="p-2.5 md:p-3 flex flex-col flex-1 gap-1.5">
                        <div className="font-extrabold text-[12px] md:text-sm text-foreground leading-tight">{game.name}</div>
                        <p className="text-[9px] md:text-[10px] text-muted-foreground leading-snug flex-1">{game.description}</p>
                        {game.available ? (
                          <button
                            onClick={() => handlePlayNow(game.id)}
                            data-testid={`button-play-${game.id}`}
                            className="mt-1 w-full flex items-center justify-center gap-1.5 h-8 md:h-9 bg-accent text-accent-foreground rounded-lg text-[11px] md:text-xs font-bold hover:opacity-90 transition-opacity cursor-pointer"
                          >
                            <Play size={12} /> Play Now
                          </button>
                        ) : (
                          <button disabled className="mt-1 w-full flex items-center justify-center gap-1.5 h-8 md:h-9 bg-muted text-muted-foreground rounded-lg text-[11px] md:text-xs font-bold cursor-not-allowed">
                            <Lock size={11} /> Coming Soon
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Lucky3Bets />
              )}
            </div>
          </>
        )}
      </div>
      {isMobile && <BottomNav onOpenBetSlip={() => {}} onOpenSports={() => {}} />}
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} defaultTab="login" />
    </>
  );
};

export default Games;
