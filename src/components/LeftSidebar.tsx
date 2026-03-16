import { Trophy } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getMinDeposit } from "@/lib/currency";
import soccerIcon from "@/assets/icons/soccer.svg";
import basketballIcon from "@/assets/icons/basketball.svg";
import cricketIcon from "@/assets/icons/cricket.svg";
import boxingIcon from "@/assets/icons/boxing.svg";
import tennisIcon from "@/assets/icons/tennis.svg";

/**
 * Detect a currency code for a guest (non-logged-in) user using the browser's
 * language/region code (e.g. "en-UG" → "UGX").
 */
function detectGuestCurrency(): string {
  try {
    const lang = (navigator.language || navigator.languages?.[0] || "").toLowerCase();
    if (lang.includes("-ug") || lang.startsWith("lg") || lang.startsWith("ach")) return "UGX";
    if (lang.includes("-ng") || lang.startsWith("yo") || lang.startsWith("ha") || lang.startsWith("ig")) return "NGN";
    if (lang.includes("-gh")) return "GHS";
    if (lang.includes("-ke") || lang.startsWith("sw-ke")) return "KES";
    if (lang.includes("-za")) return "ZAR";
    if (lang.includes("-tz") || lang.startsWith("sw-tz")) return "TZS";
    if (lang.includes("-zm")) return "ZMW";
  } catch (_) {}
  return "UGX";
}

const sports = [
  { icon: soccerIcon, label: "Soccer", count: "1,200+" },
  { icon: basketballIcon, label: "Basketball", count: "480+" },
  { icon: tennisIcon, label: "Tennis", count: "320+" },
  { icon: cricketIcon, label: "Cricket", count: "140+" },
  { icon: boxingIcon, label: "Boxing", count: "60+" },
];

interface LeftSidebarProps {
  activeSport: string;
  onSportChange: (sport: string) => void;
}

const LeftSidebar = ({ activeSport, onSportChange }: LeftSidebarProps) => {
  const { currency: profileCurrency, isLoggedIn } = useAuth();
  const currency = isLoggedIn ? profileCurrency : (profileCurrency || detectGuestCurrency());
  return (
    <aside className="bg-card border-r border-border h-[calc(100vh-100px)] sticky top-[100px] flex flex-col overflow-hidden">
      {/* Sidebar header */}
      <div className="bg-secondary px-3 py-2.5 flex-shrink-0">
        <p className="text-[9px] font-black text-primary-foreground/50 uppercase tracking-[0.15em]">
          Sports
        </p>
      </div>

      {/* Sport buttons */}
      <div className="flex flex-col flex-1 overflow-y-auto scrollbar-none">
        {sports.map((sport) => {
          const active = activeSport === sport.label;
          return (
            <button
              key={sport.label}
              onClick={() => onSportChange(sport.label)}
              className={`relative w-full flex items-center gap-2.5 px-3 py-3 text-left transition-all cursor-pointer group border-b border-border/40 ${
                active
                  ? "bg-bet-blue text-bet-blue-foreground"
                  : "text-foreground hover:bg-muted"
              }`}
            >
              {/* Active left accent bar */}
              {active && (
                <span className="absolute left-0 top-1 bottom-1 w-[3px] bg-accent rounded-r-full" />
              )}

              {/* Icon container */}
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors ${
                  active ? "bg-white/15" : "bg-muted group-hover:bg-background"
                }`}
              >
                <img
                  src={sport.icon}
                  alt={sport.label}
                  className="w-5 h-5"
                  style={{ filter: active ? "brightness(0) invert(1)" : "none" }}
                />
              </div>

              {/* Label + count */}
              <div className="flex-1 min-w-0">
                <div className={`text-[11px] font-bold uppercase tracking-wide leading-tight ${active ? "text-bet-blue-foreground" : "text-foreground"}`}>
                  {sport.label}
                </div>
                <div className={`text-[9px] font-medium leading-tight ${active ? "text-bet-blue-foreground/60" : "text-muted-foreground"}`}>
                  {sport.count} events
                </div>
              </div>

              {/* Active dot */}
              {active && (
                <span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* Promo banner */}
      <div className="flex-shrink-0 p-3 border-t border-border bg-card">
        <div className="bg-gradient-to-br from-accent/20 to-bet-blue/10 border border-accent/30 rounded-xl p-3 text-center space-y-0.5">
          <Trophy size={16} className="mx-auto text-accent" />
          <div className="text-[9px] font-black text-accent uppercase tracking-widest">New Member Bonus</div>
          <div className="text-xl font-black text-foreground leading-none">{getMinDeposit(currency || "UGX").toLocaleString()} <span className="text-[10px] font-bold text-muted-foreground">{currency || "UGX"}</span></div>
          <div className="text-[8px] text-muted-foreground leading-snug">Free bet on registration</div>
        </div>
      </div>
    </aside>
  );
};

export default LeftSidebar;
