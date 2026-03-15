import sportIcon from "@/assets/nav-sport.png";
import { Clock } from "lucide-react";

const countryToCode: Record<string, string> = {
  England: "gb-eng", Spain: "es", Germany: "de", Italy: "it", France: "fr",
  Netherlands: "nl", Portugal: "pt", Brazil: "br", Argentina: "ar",
  "United States of America": "us", USA: "us", Mexico: "mx", Turkey: "tr",
  Belgium: "be", Scotland: "gb-sct", Greece: "gr", Japan: "jp",
  "South Korea": "kr", Australia: "au", Russia: "ru", Ukraine: "ua",
  Poland: "pl", Austria: "at", Switzerland: "ch", Denmark: "dk",
  Sweden: "se", Norway: "no", Croatia: "hr", Serbia: "rs", Romania: "ro",
  "Czech Republic": "cz", Hungary: "hu", Colombia: "co", Chile: "cl",
  Uruguay: "uy", Paraguay: "py", Peru: "pe", Ecuador: "ec",
  "Saudi Arabia": "sa", China: "cn", India: "in", Kenya: "ke",
  Uganda: "ug", Nigeria: "ng", "South Africa": "za", Egypt: "eg",
  Morocco: "ma", Tunisia: "tn", Algeria: "dz", Ghana: "gh",
  Senegal: "sn", "Ivory Coast": "ci", Cameroon: "cm", Tanzania: "tz",
  Lithuania: "lt", Israel: "il", Philippines: "ph",
  "New Zealand": "nz", "Sri Lanka": "lk", Pakistan: "pk",
  Bangladesh: "bd", Afghanistan: "af", Zimbabwe: "zw", Ireland: "ie",
  Canada: "ca", Finland: "fi", Latvia: "lv", Estonia: "ee",
  Slovenia: "si", Slovakia: "sk", Bulgaria: "bg",
  "Bosnia and Herzegovina": "ba", Montenegro: "me",
  "North Macedonia": "mk", Albania: "al", Georgia: "ge",
  Armenia: "am", Azerbaijan: "az", Kazakhstan: "kz",
  Uzbekistan: "uz", Thailand: "th", Vietnam: "vn",
  Indonesia: "id", Malaysia: "my", Singapore: "sg",
  "United Arab Emirates": "ae", Qatar: "qa", Bahrain: "bh",
  Kuwait: "kw", Oman: "om", Jordan: "jo", Lebanon: "lb",
  Iraq: "iq", Iran: "ir", Jamaica: "jm",
  "Costa Rica": "cr", Honduras: "hn", Panama: "pa",
  Bolivia: "bo", Venezuela: "ve", Cyprus: "cy",
  Luxembourg: "lu", Iceland: "is", Malta: "mt",
  Belarus: "by", Moldova: "md", Kosovo: "xk",
};

function getFlagUrl(country: string): string | null {
  const code = countryToCode[country];
  if (!code) return null;
  return `https://flagcdn.com/w40/${code}.png`;
}

export type MatchFilter = "all" | "live" | "upcoming";

interface LeagueFilterBarProps {
  leagues: { league: string; flag: string; country?: string; tournamentId?: number }[];
  activeLeague: string | null;
  onLeagueChange: (league: string | null) => void;
  activeFilter?: MatchFilter;
  onFilterChange?: (filter: MatchFilter) => void;
}

const LeagueFilterBar = ({ leagues, activeLeague, onLeagueChange, activeFilter = "all", onFilterChange }: LeagueFilterBarProps) => {
  return (
    <div className="w-full md:rounded-md overflow-hidden mb-2 md:mb-3 bg-primary">
      {/* Filter type row: TOP / LIVE / UPCOMING */}
      <div className="flex items-center border-b border-white/10 scrollbar-none overflow-x-auto">
        {/* TOP */}
        <button
          onClick={() => onFilterChange?.("all")}
          className={`flex-shrink-0 flex items-center gap-0.5 md:gap-1 px-2 md:px-5 py-1 md:py-2 text-[8px] md:text-xs font-black tracking-wider uppercase transition-colors cursor-pointer border-r border-white/10 ${
            activeFilter === "all"
              ? "bg-white/15 text-white"
              : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
        >
          <img src={sportIcon} alt="Top" className="w-3 h-3 md:w-4 md:h-4 object-contain flex-shrink-0" />
          TOP
        </button>

        {/* LIVE */}
        <button
          onClick={() => onFilterChange?.("live")}
          className={`flex-shrink-0 flex items-center gap-1 px-2 md:px-4 py-1 md:py-2 text-[8px] md:text-xs font-black tracking-wider uppercase transition-colors cursor-pointer border-r border-white/10 ${
            activeFilter === "live"
              ? "bg-white/15 text-white"
              : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-live animate-pulse flex-shrink-0" />
          LIVE
        </button>

        {/* UPCOMING */}
        <button
          onClick={() => onFilterChange?.("upcoming")}
          className={`flex-shrink-0 flex items-center gap-1 px-2 md:px-4 py-1 md:py-2 text-[8px] md:text-xs font-black tracking-wider uppercase transition-colors cursor-pointer border-r border-white/10 ${
            activeFilter === "upcoming"
              ? "bg-white/15 text-white"
              : "text-white/70 hover:bg-white/10 hover:text-white"
          }`}
        >
          <Clock className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 flex-shrink-0" />
          UPCOMING
        </button>

        {/* Divider then league buttons */}
        <div className="w-px h-4 bg-white/20 flex-shrink-0" />

        <div className="flex items-center scrollbar-none overflow-x-auto">
          {leagues.map((l) => {
            const country = l.country || l.league.split(".")[0]?.trim() || "";
            const flagUrl = getFlagUrl(country);
            return (
              <button
                key={l.league}
                onClick={() => onLeagueChange(l.league)}
                className={`flex-shrink-0 flex items-center gap-1 md:gap-1.5 px-1.5 md:px-4 py-1 md:py-2 text-[8px] md:text-xs font-bold transition-colors cursor-pointer border-r border-white/10 ${
                  activeLeague === l.league
                    ? "bg-white/15 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {flagUrl ? (
                  <img
                    src={flagUrl}
                    alt={country}
                    className="w-3.5 h-2.5 md:w-5 md:h-4 object-cover rounded-sm flex-shrink-0"
                    onError={(e) => { e.currentTarget.style.display = "none"; }}
                  />
                ) : (
                  <span className="text-[8px] md:text-xs">{l.flag}</span>
                )}
                <span className="whitespace-nowrap">
                  {l.league.length > 10 ? l.league.slice(0, 8) + "…" : l.league}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default LeagueFilterBar;
