import { useNavigate } from "react-router-dom";
import { useBetSlip } from "@/contexts/BetSlipContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRef, useEffect, useState, memo, useCallback } from "react";

interface Match {
  date: string;
  team1: string;
  team2: string;
  time: string;
  round: string;
  odds: (number | string)[];
  moreCount: string;
  matchId?: number;
  liveScore?: string;
  liveTime?: string;
  isLive?: boolean;
}

interface MatchTableProps {
  league: string;
  flag: string;
  headers: string[];
  matches: Match[];
  tournamentId?: number;
  country?: string;
  sportId?: number;
}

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

function getCountryFlagUrl(country?: string): string | null {
  if (!country) return null;
  const code = countryToCode[country];
  if (!code) return null;
  return `https://flagcdn.com/w40/${code}.png`;
}

/** Single odds cell — tracks previous value and plays animation on change */
function OddsButton({
  header,
  odd,
  selected,
  onClick,
}: {
  header: string;
  odd: number | string;
  selected: boolean;
  onClick: (e: React.MouseEvent) => void;
}) {
  const prevOdd = useRef<number | string>(odd);
  const [animClass, setAnimClass] = useState<"" | "odds-up" | "odds-down">("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const prev = prevOdd.current;
    if (prev !== odd && typeof odd === "number" && typeof prev === "number") {
      if (timerRef.current) clearTimeout(timerRef.current);
      setAnimClass(odd > prev ? "odds-up" : "odds-down");
      timerRef.current = setTimeout(() => setAnimClass(""), 1400);
    }
    prevOdd.current = odd;
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [odd]);

  if (odd === "-") {
    return (
      <div className="w-[38px] h-[32px] md:w-[56px] md:h-[40px] flex flex-col items-center justify-center border border-border rounded bg-background">
        <span className="text-[7px] md:text-[9px] text-muted-foreground font-semibold leading-none">{header}</span>
        <span className="text-[9px] md:text-xs text-muted-foreground">-</span>
      </div>
    );
  }

  return (
    <button
      onClick={onClick}
      className={`w-[38px] h-[32px] md:w-[56px] md:h-[40px] flex flex-col items-center justify-center rounded border cursor-pointer transition-colors relative overflow-hidden ${animClass} ${
        selected
          ? "bg-bet-blue text-bet-blue-foreground border-bet-blue"
          : "bg-background border-border text-foreground hover:border-bet-blue"
      }`}
    >
      <span className={`text-[7px] md:text-[9px] font-semibold leading-none ${selected ? "text-bet-blue-foreground/70" : "text-muted-foreground"}`}>
        {header}
      </span>
      <span className={`text-[9px] md:text-xs font-bold ${selected ? "text-bet-blue-foreground" : "text-bet-blue"}`}>
        {(odd as number).toFixed(2)}
      </span>
    </button>
  );
}

interface MatchRowProps {
  match: Match;
  prevMatch?: Match;
  league: string;
  headers: string[];
  visibleHeaders: string[];
  tournamentId?: number;
  country?: string;
  sportId?: number;
}

/**
 * Memoized match row — only re-renders when odds, live score/time, or matchId actually change.
 * This prevents the entire list from visually refreshing on background polls.
 */
const MatchRow = memo(
  function MatchRow({ match, league, headers, visibleHeaders, tournamentId, country, sportId }: MatchRowProps) {
    const { toggleSelection, isSelected } = useBetSlip();
    const navigate = useNavigate();
    const isLive = !!match.isLive;
    const matchKey = `${league}-${match.team1}-${match.team2}`;

    const handleOddClick = useCallback(
      (e: React.MouseEvent, headerIdx: number, odd: number) => {
        e.stopPropagation();
        const selId = `${matchKey}-${headers[headerIdx]}`;
        toggleSelection({
          id: selId,
          league,
          team1: match.team1,
          team2: match.team2,
          market: headers[headerIdx],
          odds: odd,
          matchId: match.matchId,
        });
      },
      [matchKey, headers, league, match.team1, match.team2, match.matchId, toggleSelection]
    );

    const handleRowClick = useCallback(() => {
      if (!match.matchId) return;
      navigate(`/match/${match.matchId}`, {
        state: {
          home_team: match.team1,
          away_team: match.team2,
          tournament: league.replace(/^[^.]+\.\s*/, ""),
          tournament_id: tournamentId,
          country: country || league.split(".")[0]?.trim() || "",
          date: match.time,
          fixture_status: undefined,
          sport_id: sportId,
        },
      });
    }, [match.matchId, match.team1, match.team2, match.time, league, tournamentId, country, sportId, navigate]);

    return (
      <div
        className="flex items-center bg-card border-b border-border hover:bg-muted/50 transition-colors py-0.5 md:py-1 cursor-pointer"
        onClick={handleRowClick}
      >
        {/* Teams + score/time */}
        <div className="flex-1 min-w-0 px-2 md:px-3">
          {isLive ? (
            <div className="flex items-stretch gap-1.5">
              <div className="flex flex-col items-center justify-center min-w-[32px] md:min-w-[40px] flex-shrink-0">
                <span className="flex items-center gap-0.5 mb-0.5">
                  <span className="w-1 h-1 md:w-1.5 md:h-1.5 rounded-full bg-live animate-pulse flex-shrink-0" />
                  <span className="text-[8px] md:text-[10px] font-bold text-live leading-none">{match.liveTime || "LIVE"}</span>
                </span>
                <span className="text-[9px] md:text-[11px] font-black text-foreground leading-none">{match.liveScore || "- -"}</span>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] md:text-xs font-medium text-foreground truncate">{match.team1}</div>
                <div className="text-[10px] md:text-xs font-medium text-foreground truncate">{match.team2}</div>
              </div>
            </div>
          ) : (
            <>
              <div className="text-[10px] md:text-xs font-medium text-foreground truncate">{match.team1}</div>
              <div className="text-[10px] md:text-xs font-medium text-foreground truncate">{match.team2}</div>
              <div className="text-[8px] md:text-[10px] text-muted-foreground mt-0.5 truncate">{match.time}</div>
            </>
          )}
        </div>

        {/* Odds cells */}
        <div className="flex gap-0.5 md:gap-1 pr-0.5 md:pr-1 flex-shrink-0">
          {visibleHeaders.map((header, oi) => {
            if (!header) return null;
            const odd = match.odds[oi];
            const selId = `${matchKey}-${header}`;
            const selected = isSelected(selId);
            return (
              <OddsButton
                key={`${match.matchId ?? matchKey}-${oi}`}
                header={header}
                odd={odd}
                selected={selected}
                onClick={(e) => {
                  if (typeof odd === "number") handleOddClick(e, oi, odd);
                  else e.stopPropagation();
                }}
              />
            );
          })}
        </div>

        {/* More markets count */}
        <div className="w-[30px] md:w-[46px] flex-shrink-0 text-center">
          <span
            className="text-[8px] md:text-[10px] text-bet-blue font-bold cursor-pointer hover:underline"
            onClick={(e) => {
              e.stopPropagation();
              if (match.matchId) navigate(`/match/${match.matchId}`);
            }}
          >
            {match.moreCount}
          </span>
        </div>
      </div>
    );
  },
  // Custom comparison — skip re-render unless odds or live data changed
  (prev, next) => {
    const pm = prev.match;
    const nm = next.match;
    if (pm.matchId !== nm.matchId) return false;
    if (pm.liveScore !== nm.liveScore) return false;
    if (pm.liveTime !== nm.liveTime) return false;
    if (pm.moreCount !== nm.moreCount) return false;
    if (pm.odds.length !== nm.odds.length) return false;
    for (let i = 0; i < pm.odds.length; i++) {
      if (pm.odds[i] !== nm.odds[i]) return false;
    }
    // Also re-render if headers/visible set changed
    if (prev.visibleHeaders.length !== next.visibleHeaders.length) return false;
    return true;
  }
);

const MatchTable = ({ league, flag, headers, matches, tournamentId, country, sportId }: MatchTableProps) => {
  const isMobile = useIsMobile();
  const flagUrl = getCountryFlagUrl(country || league.split(".")[0]?.trim());
  const visibleHeaders = isMobile ? headers.slice(0, 3) : headers;

  return (
    <div className="mb-3 md:mb-4">
      {/* League header */}
      <div className="bg-secondary text-primary-foreground flex items-center gap-1.5 px-2 md:px-3 py-1.5 md:py-2 text-[10px] md:text-xs font-bold">
        {flagUrl ? (
          <img
            src={flagUrl}
            alt={country || league}
            className="w-4 h-4 md:w-5 md:h-5 object-contain rounded-sm"
            onError={(e) => {
              e.currentTarget.style.display = "none";
              const fallback = e.currentTarget.nextElementSibling as HTMLElement;
              if (fallback) fallback.style.display = "inline";
            }}
          />
        ) : null}
        <span className={`text-xs md:text-sm ${flagUrl ? "hidden" : ""}`} style={{ display: flagUrl ? "none" : "inline" }}>{flag}</span>
        <span className="truncate">{league}</span>
      </div>

      {/* Match rows */}
      {matches.map((match, mi) => {
        const isLive = !!match.isLive;
        return (
          <div key={`${match.matchId ?? mi}`}>
            {(mi === 0 || matches[mi - 1].date !== match.date) && !isLive && (
              <div className="px-2 md:px-3 py-0.5 md:py-1 text-[9px] md:text-[11px] text-muted-foreground font-semibold bg-background border-b border-border">
                {match.date}
              </div>
            )}
            <MatchRow
              match={match}
              league={league}
              headers={headers}
              visibleHeaders={visibleHeaders}
              tournamentId={tournamentId}
              country={country}
              sportId={sportId}
            />
          </div>
        );
      })}
    </div>
  );
};

export default MatchTable;
