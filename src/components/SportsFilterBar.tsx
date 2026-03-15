import { useState } from "react";
import { Search } from "lucide-react";

const sportsFilters = [
  "Football", "Tennis", "Basketball", "Ice Hockey", "Volleyball", "Table Tennis",
  "Cricket", "American Football", "Esports", "Alpine Skiing", "Arm Wrestling",
  "Australian Rules", "Badminton", "Bandy", "Baseball", "Beach Soccer",
  "Biathlon", "Bicycle Racing", "Bowling", "Boxing", "Chess", "Curling",
  "Darts", "Equestrianism",
];

const SportsFilterBar = () => {
  const [active, setActive] = useState("Football");

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-none bg-muted px-2 py-1.5 rounded">
      {sportsFilters.map((s) => (
        <button
          key={s}
          onClick={() => setActive(s)}
          className={`whitespace-nowrap px-2 py-1 text-[11px] font-medium rounded transition-colors border-none cursor-pointer ${
            active === s
              ? "bg-card text-foreground font-bold shadow-sm"
              : "bg-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          {s}
        </button>
      ))}
      <button className="ml-auto flex-shrink-0 p-1 text-muted-foreground hover:text-foreground">
        <Search size={14} />
      </button>
    </div>
  );
};

export default SportsFilterBar;
