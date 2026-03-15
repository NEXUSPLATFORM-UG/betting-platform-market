interface GameBlockProps {
  league: string;
  liveTime?: string;
  team1: string;
  team2: string;
  score1: number;
  score2: number;
  odds: { label: string; value: number }[];
}

const GameBlock = ({ league, liveTime, team1, team2, score1, score2, odds }: GameBlockProps) => {
  return (
    <div className="bg-card border border-border rounded-lg mb-3 overflow-hidden">
      <div className="bg-muted px-4 py-2 flex justify-between text-[11px] border-b border-border">
        <span>{league}</span>
        {liveTime && <span className="text-live font-bold">● {liveTime}</span>}
      </div>
      <div className="p-4 grid grid-cols-[1fr_auto] gap-5">
        <div className="font-bold text-sm">
          <div className="flex justify-between mb-1">
            <span>{team1}</span>
            <span className="text-bet-blue">{score1}</span>
          </div>
          <div className="flex justify-between">
            <span>{team2}</span>
            <span className="text-bet-blue">{score2}</span>
          </div>
        </div>
        <div className="flex gap-1">
          {odds.map((odd) => (
            <button
              key={odd.label}
              className="bg-odd-bg w-[75px] h-[45px] flex flex-col items-center justify-center rounded cursor-pointer border-none hover:bg-bet-blue hover:text-bet-blue-foreground group transition-colors"
            >
              <span className="text-xs">{odd.label}</span>
              <span className="font-black text-bet-blue group-hover:text-bet-blue-foreground transition-colors">
                {odd.value.toFixed(2)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default GameBlock;
