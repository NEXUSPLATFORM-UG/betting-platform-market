import { useInfiniteQuery } from "@tanstack/react-query";

const BASE = "https://fx.banda.software/ug/v2/highlights";

interface Outcome {
  alias: string;
  outcome_name: string;
  outcome_id: string;
  odds: number;
  active: number;
}

interface HighlightMarket {
  market_name: string;
  market_id: number;
  outcomes: Outcome[];
}

interface FixtureStatus {
  status_name: string;
  home_score: string;
  away_score: string;
  match_status: string;
  event_time: string;
  markets: number;
}

export interface ApiMatch {
  match_id: number;
  tournament: string;
  tournament_id: number;
  country: string;
  home_team: string;
  away_team: string;
  date: string;
  highlight_market: HighlightMarket;
  fixture_status: FixtureStatus;
}

interface ApiResponse {
  total: number;
  last_page: number;
  data: ApiMatch[];
}

export interface TransformedMatch {
  date: string;
  team1: string;
  team2: string;
  time: string;
  round: string;
  odds: (number | string)[];
  moreCount: string;
  matchId: number;
  liveScore?: string;
  liveTime?: string;
  isLive?: boolean;
}

export interface TransformedLeague {
  league: string;
  flag: string;
  tournamentId: number;
  country: string;
  matches: TransformedMatch[];
}

const countryFlags: Record<string, string> = {
  England: "🏴󠁧󠁢󠁥󠁮󠁧󠁿", Spain: "🇪🇸", Germany: "🇩🇪", Italy: "🇮🇹", France: "🇫🇷",
  Netherlands: "🇳🇱", Portugal: "🇵🇹", Brazil: "🇧🇷", Argentina: "🇦🇷",
  "United States of America": "🇺🇸", USA: "🇺🇸", Mexico: "🇲🇽", Turkey: "🇹🇷",
  Belgium: "🇧🇪", Scotland: "🏴󠁧󠁢󠁳󠁣󠁴󠁿", Greece: "🇬🇷", Japan: "🇯🇵",
  "South Korea": "🇰🇷", Australia: "🇦🇺", Russia: "🇷🇺", Ukraine: "🇺🇦",
  Poland: "🇵🇱", Austria: "🇦🇹", Switzerland: "🇨🇭", Denmark: "🇩🇰",
  Sweden: "🇸🇪", Norway: "🇳🇴", Croatia: "🇭🇷", Serbia: "🇷🇸", Romania: "🇷🇴",
  "Czech Republic": "🇨🇿", Hungary: "🇭🇺", Colombia: "🇨🇴", Chile: "🇨🇱",
  Uruguay: "🇺🇾", Paraguay: "🇵🇾", Peru: "🇵🇪", Ecuador: "🇪🇨",
  "Saudi Arabia": "🇸🇦", China: "🇨🇳", India: "🇮🇳", Kenya: "🇰🇪",
  Uganda: "🇺🇬", Nigeria: "🇳🇬", "South Africa": "🇿🇦", Egypt: "🇪🇬",
  Morocco: "🇲🇦", Tunisia: "🇹🇳", Algeria: "🇩🇿", Ghana: "🇬🇭",
  Senegal: "🇸🇳", "Ivory Coast": "🇨🇮", Cameroon: "🇨🇲", Tanzania: "🇹🇿",
  International: "🌍", Europe: "🇪🇺", World: "🌍",
  Lithuania: "🇱🇹", Israel: "🇮🇱", Philippines: "🇵🇭",
  "New Zealand": "🇳🇿", "Sri Lanka": "🇱🇰", Pakistan: "🇵🇰",
  Bangladesh: "🇧🇩", "West Indies": "🏏", Afghanistan: "🇦🇫",
  Zimbabwe: "🇿🇼", Ireland: "🇮🇪", Canada: "🇨🇦",
  Finland: "🇫🇮", Latvia: "🇱🇻", Estonia: "🇪🇪",
  Slovenia: "🇸🇮", Slovakia: "🇸🇰", Bulgaria: "🇧🇬",
  "Bosnia and Herzegovina": "🇧🇦", Montenegro: "🇲🇪",
  "North Macedonia": "🇲🇰", Albania: "🇦🇱", Georgia: "🇬🇪",
  Armenia: "🇦🇲", Azerbaijan: "🇦🇿", Kazakhstan: "🇰🇿",
  Uzbekistan: "🇺🇿", Thailand: "🇹🇭", Vietnam: "🇻🇳",
  Indonesia: "🇮🇩", Malaysia: "🇲🇾", Singapore: "🇸🇬",
  "United Arab Emirates": "🇦🇪", Qatar: "🇶🇦", Bahrain: "🇧🇭",
  Kuwait: "🇰🇼", Oman: "🇴🇲", Jordan: "🇯🇴", Lebanon: "🇱🇧",
  Iraq: "🇮🇶", Iran: "🇮🇷", Jamaica: "🇯🇲",
  "Costa Rica": "🇨🇷", Honduras: "🇭🇳", Panama: "🇵🇦",
  Bolivia: "🇧🇴", Venezuela: "🇻🇪",
};

const sportDefaultEmoji: Record<number, string> = {
  1: "⚽", 2: "🏀", 5: "🎾", 21: "🏏",
};

const STATUS_LABELS: Record<string, string> = {
  FirstHalf: "1st Half", SecondHalf: "2nd Half", HalfTime: "HT",
  ExtraTimeFirstHalf: "ET 1H", ExtraTimeSecondHalf: "ET 2H", ExtraTimeHalfTime: "ET HT",
  PenaltyShootout: "Pens", Overtime: "OT",
  OvertimeFirstHalf: "OT 1H", OvertimeSecondHalf: "OT 2H",
  Finished: "FT", FullTime: "FT", Interrupted: "INT", Suspended: "SUSP",
  PreMatch: "Pre", NotStarted: "NST",
  Set1: "1st Set", Set2: "2nd Set", Set3: "3rd Set", Set4: "4th Set", Set5: "5th Set",
  FirstSet: "1st Set", SecondSet: "2nd Set", ThirdSet: "3rd Set",
  Quarter1: "Q1", Quarter2: "Q2", Quarter3: "Q3", Quarter4: "Q4",
  FirstQuarter: "Q1", SecondQuarter: "Q2", ThirdQuarter: "Q3", FourthQuarter: "Q4",
  QuarterBreak: "Q Brk", BreakTime: "Break",
  FirstInnings: "1st Inn", SecondInnings: "2nd Inn",
};

function formatLiveTime(eventTime: string, statusName: string): string {
  if (!eventTime || eventTime === "00:00") {
    if (STATUS_LABELS[statusName]) return STATUS_LABELS[statusName];
    const roundMatch = statusName.match(/^Round(\d+)$/i);
    if (roundMatch) return `Rd ${roundMatch[1]}`;
    const setMatch = statusName.match(/^(\d+)(?:st|nd|rd|th)?Set$/i);
    if (setMatch) return `Set ${setMatch[1]}`;
    return statusName.replace(/([A-Z])/g, " $1").trim();
  }
  return eventTime;
}

function getFlag(country: string, sportId: number): string {
  return countryFlags[country] || sportDefaultEmoji[sportId] || "🏅";
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getDate()} ${d.toLocaleString("en", { month: "long" })}`;
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} / ${hh}:${min}`;
}

export type OddsExtractor = (match: ApiMatch) => (number | string)[];

export function twoWayOdds(match: ApiMatch): (number | string)[] {
  const outcomes = match.highlight_market?.outcomes || [];
  const get1 = outcomes.find((o) => o.alias === "1");
  const get2 = outcomes.find((o) => o.alias === "2");
  return [get1?.odds ?? "-", "-", get2?.odds ?? "-", "-", "-", "-", "-", "-"];
}

export function threeWayOdds(match: ApiMatch): (number | string)[] {
  const outcomes = match.highlight_market?.outcomes || [];
  const get1 = outcomes.find((o) => o.alias === "1");
  const getX = outcomes.find((o) => o.alias === "X");
  const get2 = outcomes.find((o) => o.alias === "2");
  return [get1?.odds ?? "-", getX?.odds ?? "-", get2?.odds ?? "-", "-", "-", "-", "-", "-"];
}

function buildUrl(sportId: number, page: number, tid: number, filter: "all" | "live" | "upcoming"): string {
  if (filter === "live") {
    return `${BASE}/${sportId}?page=${page}&per_page=50&boosted=0&highlight_market_id=0&tournament_id=${tid}&category_id=0&upcoming=0&today=1&match_live_status=1`;
  }
  if (filter === "upcoming") {
    return `${BASE}/${sportId}?page=${page}&per_page=50&boosted=0&highlight_market_id=0&tournament_id=${tid}&category_id=0&upcoming=1&today=0&match_live_status=0`;
  }
  return `${BASE}/${sportId}?page=${page}&per_page=50&boosted=0&highlight_market_id=0&tournament_id=${tid}&category_id=0&upcoming=0&today=0&match_live_status=0`;
}

function transformData(data: ApiMatch[], sportId: number, oddsExtractor: OddsExtractor, filter: "all" | "live" | "upcoming" = "all"): TransformedLeague[] {
  const grouped = new Map<string, { country: string; tournamentId: number; matches: ApiMatch[] }>();

  for (const match of data) {
    const key = match.tournament;
    if (!grouped.has(key)) {
      grouped.set(key, { country: match.country, tournamentId: match.tournament_id, matches: [] });
    }
    grouped.get(key)!.matches.push(match);
  }

  const result: TransformedLeague[] = [];
  const isLive = filter === "live";
  for (const [tournament, { country, tournamentId, matches }] of grouped) {
    result.push({
      league: `${country}. ${tournament}`,
      flag: getFlag(country, sportId),
      tournamentId,
      country,
      matches: matches.map((m) => {
        const fs = m.fixture_status;
        return {
          date: formatDate(m.date),
          team1: m.home_team,
          team2: m.away_team,
          time: formatTime(m.date),
          round: fs?.match_status || "PreMatch",
          odds: oddsExtractor(m),
          moreCount: `+${fs?.markets || 0}`,
          matchId: m.match_id,
          isLive,
          liveScore: isLive && fs ? `${fs.home_score} - ${fs.away_score}` : undefined,
          liveTime: isLive && fs ? formatLiveTime(fs.event_time, fs.status_name) : undefined,
        };
      }),
    });
  }
  return result;
}

function mergeLeagues(pages: TransformedLeague[][]): TransformedLeague[] {
  const map = new Map<string, TransformedLeague>();
  for (const page of pages) {
    for (const league of page) {
      if (map.has(league.league)) {
        map.get(league.league)!.matches.push(...league.matches);
      } else {
        map.set(league.league, { ...league, matches: [...league.matches] });
      }
    }
  }
  return Array.from(map.values());
}

export function useSportHighlights(
  sportId: number,
  oddsExtractor: OddsExtractor,
  tournamentId?: number,
  enabled = true,
  filter: "all" | "live" | "upcoming" = "all",
) {
  const query = useInfiniteQuery({
    queryKey: ["sport-highlights", sportId, tournamentId ?? 0, filter],
    queryFn: async ({ pageParam = 1 }): Promise<{ leagues: TransformedLeague[]; lastPage: number }> => {
      const tid = tournamentId ?? 0;
      const url = buildUrl(sportId, pageParam, tid, filter);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch sport ${sportId} highlights`);
      const json: ApiResponse = await res.json();
      return { leagues: transformData(json.data, sportId, oddsExtractor, filter), lastPage: json.last_page };
    },
    getNextPageParam: (lastPage, allPages) => {
      const nextPage = allPages.length + 1;
      return nextPage <= lastPage.lastPage ? nextPage : undefined;
    },
    initialPageParam: 1,
    staleTime: filter === "live" ? 15_000 : 30_000,
    refetchInterval: filter === "live" ? 15_000 : 30_000,
    refetchIntervalInBackground: false,
    enabled,
  });

  const allLeagues = query.data ? mergeLeagues(query.data.pages.map((p) => p.leagues)) : [];

  return {
    data: allLeagues,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
  };
}
