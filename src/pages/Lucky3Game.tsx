import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";

const GRID_COLS = 5;
const GRID_ROWS = 4;
const TOTAL_TILES = GRID_COLS * GRID_ROWS;
const TARGET_NUMBER = 3;
const LEVEL_TIME = 60; // seconds per level

function buildLevel(level: number) {
  // As level increases, more target numbers hidden across tiles
  const targetCount = Math.min(3 + level, 10);
  const nums: number[] = [];
  for (let i = 0; i < TOTAL_TILES; i++) nums.push(0);
  // Place targetCount tiles with TARGET_NUMBER
  const positions = shuffle([...Array(TOTAL_TILES).keys()]).slice(0, targetCount);
  positions.forEach(p => { nums[p] = TARGET_NUMBER; });
  // Fill rest with random numbers 1-9 that are not the target
  for (let i = 0; i < TOTAL_TILES; i++) {
    if (nums[i] === 0) {
      let r;
      do { r = Math.floor(Math.random() * 8) + 1; } while (r === TARGET_NUMBER);
      nums[i] = r;
    }
  }
  return { nums, targetCount, positions: new Set(positions) };
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type TileState = "hidden" | "correct" | "wrong" | "peek";

const Lucky3Game = () => {
  const navigate = useNavigate();
  const [level, setLevel] = useState(1);
  const [timeLeft, setTimeLeft] = useState(LEVEL_TIME);
  const [gameState, setGameState] = useState<"playing" | "won" | "lost">("playing");
  const [tiles, setTiles] = useState<number[]>([]);
  const [tileStates, setTileStates] = useState<TileState[]>([]);
  const [targetPositions, setTargetPositions] = useState<Set<number>>(new Set());
  const [remaining, setRemaining] = useState(0);
  const [score, setScore] = useState(0);
  const peekTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const initLevel = useCallback((lvl: number) => {
    const { nums, targetCount, positions } = buildLevel(lvl);
    setTiles(nums);
    setTileStates(Array(TOTAL_TILES).fill("hidden"));
    setTargetPositions(positions);
    setRemaining(targetCount);
    setTimeLeft(Math.max(LEVEL_TIME - (lvl - 1) * 5, 20));
    setGameState("playing");
  }, []);

  useEffect(() => { initLevel(level); }, [level, initLevel]);

  // Timer countdown
  useEffect(() => {
    if (gameState !== "playing") return;
    if (timeLeft <= 0) { setGameState("lost"); return; }
    const t = setTimeout(() => setTimeLeft(p => p - 1), 1000);
    return () => clearTimeout(t);
  }, [timeLeft, gameState]);

  const handleTileClick = (idx: number) => {
    if (gameState !== "playing") return;
    if (tileStates[idx] === "correct") return;
    if (tileStates[idx] === "peek" || tileStates[idx] === "wrong") return;

    if (targetPositions.has(idx)) {
      // Correct!
      setTileStates(prev => {
        const next = [...prev];
        next[idx] = "correct";
        return next;
      });
      setScore(s => s + 10 * level);
      setRemaining(r => {
        const next = r - 1;
        if (next === 0) setGameState("won");
        return next;
      });
    } else {
      // Wrong — show number briefly then hide again
      setTileStates(prev => {
        const next = [...prev];
        next[idx] = "peek";
        return next;
      });
      if (peekTimers.current[idx]) clearTimeout(peekTimers.current[idx]);
      peekTimers.current[idx] = setTimeout(() => {
        setTileStates(prev => {
          const next = [...prev];
          if (next[idx] === "peek") next[idx] = "wrong";
          return next;
        });
        setTimeout(() => {
          setTileStates(prev => {
            const next = [...prev];
            if (next[idx] === "wrong") next[idx] = "hidden";
            return next;
          });
        }, 400);
      }, 700);
    }
  };

  const nextLevel = () => setLevel(l => l + 1);
  const retry = () => initLevel(level);

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center relative overflow-hidden"
      style={{
        background: "radial-gradient(ellipse at 30% 40%, #0a1a3a 0%, #050d1f 50%, #0a0a1a 100%)",
      }}
    >
      {/* Animated grid background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Vertical grid lines */}
        {[...Array(16)].map((_, i) => (
          <div
            key={`v${i}`}
            className="absolute top-0 bottom-0 w-px opacity-10"
            style={{ left: `${(i + 1) * 6.25}%`, background: "linear-gradient(to bottom, transparent, #4af, transparent)" }}
          />
        ))}
        {/* Horizontal grid lines */}
        {[...Array(12)].map((_, i) => (
          <div
            key={`h${i}`}
            className="absolute left-0 right-0 h-px opacity-10"
            style={{ top: `${(i + 1) * 8.33}%`, background: "linear-gradient(to right, transparent, #4af, transparent)" }}
          />
        ))}
        {/* Glow orbs */}
        <div className="absolute top-1/4 left-1/4 w-48 h-48 rounded-full opacity-10 blur-3xl" style={{ background: "#3b82f6" }} />
        <div className="absolute bottom-1/3 right-1/4 w-64 h-64 rounded-full opacity-10 blur-3xl" style={{ background: "#8b5cf6" }} />
        <div className="absolute top-1/2 right-1/3 w-32 h-32 rounded-full opacity-15 blur-2xl" style={{ background: "#06b6d4" }} />
      </div>

      {/* Game container - full width on mobile, centered card on desktop */}
      <div className="relative z-10 w-full max-w-lg md:max-w-2xl px-2 md:px-4 py-4 flex flex-col gap-3">

        {/* Top bar: back arrow | title | forward arrow */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate("/games")}
            className="w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110 active:scale-95"
            style={{ background: "radial-gradient(circle, #f59e0b, #b45309)", boxShadow: "0 0 12px #f59e0b88" }}
          >
            <ChevronLeft size={20} className="text-white" />
          </button>

          <div className="text-center flex-1 px-2">
            <div
              className="text-sm md:text-base font-extrabold uppercase tracking-wide leading-tight"
              style={{ color: "#fff", textShadow: "0 0 16px #60a5fa, 0 2px 4px #000" }}
            >
              Find all the numbers below that are
              <span className="text-yellow-400 text-lg md:text-xl ml-1">{TARGET_NUMBER}!</span>
            </div>
            <div className="text-xs md:text-sm font-bold mt-0.5" style={{ color: "#facc15", textShadow: "0 0 8px #facc15" }}>
              Remaining number:&nbsp;
              <span className="text-white text-base md:text-lg font-black">{remaining}</span>
            </div>
          </div>

          <button
            onClick={gameState === "won" ? nextLevel : retry}
            className="w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center cursor-pointer transition-transform hover:scale-110 active:scale-95"
            style={{ background: "radial-gradient(circle, #f59e0b, #b45309)", boxShadow: "0 0 12px #f59e0b88" }}
          >
            <ChevronRight size={20} className="text-white" />
          </button>
        </div>

        {/* Game board row: sidebar | grid */}
        <div className="flex gap-2 md:gap-4 items-start">

          {/* Left sidebar: time + level */}
          <div className="flex flex-col gap-3 md:gap-5 pt-2 flex-shrink-0 w-16 md:w-20">
            <div>
              <div
                className="text-[11px] md:text-sm font-black leading-tight"
                style={{ color: "#4ade80", textShadow: "0 0 10px #4ade80" }}
              >
                Time :
              </div>
              <div
                className="text-base md:text-xl font-black"
                style={{ color: timeLeft <= 10 ? "#f87171" : "#4ade80", textShadow: `0 0 10px ${timeLeft <= 10 ? "#f87171" : "#4ade80"}` }}
              >
                {timeLeft} S
              </div>
            </div>
            <div>
              <div
                className="text-[11px] md:text-sm font-black leading-tight"
                style={{ color: "#4ade80", textShadow: "0 0 10px #4ade80" }}
              >
                Level :
              </div>
              <div
                className="text-base md:text-xl font-black"
                style={{ color: "#4ade80", textShadow: "0 0 10px #4ade80" }}
              >
                {level}
              </div>
            </div>
            <div>
              <div
                className="text-[11px] md:text-sm font-black leading-tight"
                style={{ color: "#facc15", textShadow: "0 0 10px #facc15" }}
              >
                Score :
              </div>
              <div
                className="text-sm md:text-base font-black"
                style={{ color: "#facc15", textShadow: "0 0 10px #facc15" }}
              >
                {score}
              </div>
            </div>
          </div>

          {/* Tile grid */}
          <div
            className="flex-1 grid gap-1.5 md:gap-2"
            style={{ gridTemplateColumns: `repeat(${GRID_COLS}, 1fr)` }}
          >
            {tiles.map((num, idx) => {
              const state = tileStates[idx];
              const revealed = state === "correct" || state === "peek" || state === "wrong";
              const isCorrect = state === "correct";
              const isWrong = state === "wrong" || state === "peek";

              return (
                <button
                  key={idx}
                  onClick={() => handleTileClick(idx)}
                  disabled={gameState !== "playing" || state === "correct"}
                  className="relative aspect-square rounded-lg md:rounded-xl flex items-center justify-center font-black text-sm md:text-lg transition-all duration-150 cursor-pointer active:scale-95 select-none"
                  style={
                    isCorrect
                      ? {
                          background: "linear-gradient(135deg, #22c55e 0%, #16a34a 100%)",
                          boxShadow: "0 0 14px #22c55e, 0 2px 4px #000",
                          border: "2px solid #4ade80",
                          color: "#fff",
                          textShadow: "0 0 8px #fff",
                          transform: "scale(1.04)",
                        }
                      : isWrong
                      ? {
                          background: "linear-gradient(135deg, #ef4444 0%, #991b1b 100%)",
                          boxShadow: "0 0 10px #ef444488",
                          border: "2px solid #f87171",
                          color: "#fff",
                        }
                      : {
                          background: "linear-gradient(135deg, #f59e0b 0%, #d97706 60%, #92400e 100%)",
                          boxShadow: "0 4px 10px #00000066, inset 0 1px 0 #fde68a44",
                          border: "2px solid #fbbf24",
                          color: "#fff",
                        }
                  }
                >
                  {revealed ? (
                    <span style={{ textShadow: isCorrect ? "0 0 8px #fff" : "none" }}>{num}</span>
                  ) : (
                    <span
                      className="text-lg md:text-2xl font-black"
                      style={{ color: "#fff8", textShadow: "0 2px 6px #00000088" }}
                    >
                      ?
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Win / Loss overlay message inside the game area */}
        {gameState !== "playing" && (
          <div
            className="rounded-2xl px-4 py-4 md:py-5 text-center flex flex-col items-center gap-3"
            style={{
              background: gameState === "won"
                ? "linear-gradient(135deg, #14532d88, #15803d44)"
                : "linear-gradient(135deg, #7f1d1d88, #99181844)",
              border: `2px solid ${gameState === "won" ? "#22c55e" : "#ef4444"}`,
              boxShadow: `0 0 24px ${gameState === "won" ? "#22c55e44" : "#ef444444"}`,
            }}
          >
            <div
              className="text-xl md:text-2xl font-black"
              style={{
                color: gameState === "won" ? "#4ade80" : "#f87171",
                textShadow: `0 0 16px ${gameState === "won" ? "#4ade80" : "#f87171"}`,
              }}
            >
              {gameState === "won" ? "🏆 You Won!" : "⏰ Time's Up!"}
            </div>
            <div className="text-sm text-white/80">
              {gameState === "won"
                ? `Level ${level} complete! Score: ${score}`
                : `Found ${(3 + Math.min(level, 7)) - remaining} of ${3 + Math.min(level, 7)} — try again!`}
            </div>
            <div className="flex gap-3">
              <button
                onClick={retry}
                className="px-4 py-2 rounded-xl font-bold text-sm text-white cursor-pointer transition-transform hover:scale-105 active:scale-95"
                style={{ background: "linear-gradient(135deg, #f59e0b, #b45309)", boxShadow: "0 0 12px #f59e0b66" }}
              >
                Retry
              </button>
              {gameState === "won" && (
                <button
                  onClick={nextLevel}
                  className="px-4 py-2 rounded-xl font-bold text-sm text-white cursor-pointer transition-transform hover:scale-105 active:scale-95"
                  style={{ background: "linear-gradient(135deg, #22c55e, #15803d)", boxShadow: "0 0 12px #22c55e66" }}
                >
                  Next Level →
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Lucky3Game;
