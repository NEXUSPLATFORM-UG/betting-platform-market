import { useInfiniteQuery } from "@tanstack/react-query";

const BASE_API = "https://fx.banda.software/ug/v2/highlights/1";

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
  country: string;
  tournamentId: number;
  matches: TransformedMatch[];
}

export interface ExtraOdds {
  dc1X?: number;
  dc12?: number;
  dcX2?: number;
  bttsYes?: number;
  bttsNo?: number;
}

const countryFlags: Record<string, string> = {
  England: "🏴󠁧󠁢󠁥󠁮󠁧󠁿",
  Spain: "🇪🇸",
  Germany: "🇩🇪",
  Italy: "🇮🇹",
  France: "🇫🇷",
  Netherlands: "🇳🇱",
  Portugal: "🇵🇹",
  Brazil: "🇧🇷",
  Argentina: "🇦🇷",
  USA: "🇺🇸",
  Mexico: "🇲🇽",
  Turkey: "🇹🇷",
  Belgium: "🇧🇪",
  Scotland: "🏴󠁧󠁢󠁳󠁣󠁴󠁿",
  Greece: "🇬🇷",
  Japan: "🇯🇵",
  "South Korea": "🇰🇷",
  Australia: "🇦🇺",
  Russia: "🇷🇺",
  Ukraine: "🇺🇦",
  Poland: "🇵🇱",
  Austria: "🇦🇹",
  Switzerland: "🇨🇭",
  Denmark: "🇩🇰",
  Sweden: "🇸🇪",
  Norway: "🇳🇴",
  Croatia: "🇭🇷",
  Serbia: "🇷🇸",
  Romania: "🇷🇴",
  "Czech Republic": "🇨🇿",
  Hungary: "🇭🇺",
  Colombia: "🇨🇴",
  Chile: "🇨🇱",
  Uruguay: "🇺🇾",
  Paraguay: "🇵🇾",
  Peru: "🇵🇪",
  Ecuador: "🇪🇨",
  "Saudi Arabia": "🇸🇦",
  China: "🇨🇳",
  India: "🇮🇳",
  Kenya: "🇰🇪",
  Uganda: "🇺🇬",
  Nigeria: "🇳🇬",
  "South Africa": "🇿🇦",
  Egypt: "🇪🇬",
  Morocco: "🇲🇦",
  Tunisia: "🇹🇳",
  Algeria: "🇩🇿",
  Ghana: "🇬🇭",
  Senegal: "🇸🇳",
  "Ivory Coast": "🇨🇮",
  Cameroon: "🇨🇲",
  Tanzania: "🇹🇿",
  International: "🌍",
  Europe: "🇪🇺",
  World: "🌍",
};

function getFlag(country: string): string {
  return countryFlags[country] || "⚽";
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  const day = d.getDate();
  const month = d.toLocaleString("en", { month: "long" });
  return `${day} ${month}`;
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} / ${hh}:${min}`;
}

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

function buildUrl(page: number, perPage: number, tid: number, filter: "all" | "live" | "upcoming", marketId = 0): string {
  if (filter === "live") {
    return `${BASE_API}?page=${page}&per_page=${perPage}&boosted=0&highlight_market_id=${marketId}&tournament_id=${tid}&category_id=0&upcoming=0&today=1&match_live_status=1`;
  }
  if (filter === "upcoming") {
    return `${BASE_API}?page=${page}&per_page=${perPage}&boosted=0&highlight_market_id=${marketId}&tournament_id=${tid}&category_id=0&upcoming=1&today=0&match_live_status=0`;
  }
  return `${BASE_API}?page=${page}&per_page=${perPage}&boosted=0&highlight_market_id=${marketId}&tournament_id=${tid}&category_id=0&upcoming=0&today=0&match_live_status=0`;
}

function transformData(data: ApiMatch[], extraOddsMap?: Map<number, ExtraOdds>, filter: "all" | "live" | "upcoming" = "all"): TransformedLeague[] {
  const grouped = new Map<string, { country: string; tournamentId: number; matches: ApiMatch[] }>();

  for (const match of data) {
    const key = match.tournament;
    if (!grouped.has(key)) {
      grouped.set(key, { country: match.country, tournamentId: match.tournament_id, matches: [] });
    }
    grouped.get(key)!.matches.push(match);
  }

  const result: TransformedLeague[] = [];

  for (const [tournament, { country, tournamentId, matches }] of grouped) {
    result.push({
      league: `${country}. ${tournament}`,
      flag: getFlag(country),
      country,
      tournamentId,
      matches: matches.map((m) => {
        const outcomes = m.highlight_market?.outcomes || [];
        const get1 = outcomes.find((o) => o.alias === "1");
        const getX = outcomes.find((o) => o.alias === "X");
        const get2 = outcomes.find((o) => o.alias === "2");

        const extra = extraOddsMap?.get(m.match_id);
        const fs = m.fixture_status;
        const isLive = filter === "live";

        return {
          date: formatDate(m.date),
          team1: m.home_team,
          team2: m.away_team,
          time: formatTime(m.date),
          round: fs?.match_status || "PreMatch",
          odds: [
            get1?.odds ?? "-",
            getX?.odds ?? "-",
            get2?.odds ?? "-",
            extra?.dc1X ?? "-",
            extra?.dc12 ?? "-",
            extra?.dcX2 ?? "-",
            extra?.bttsYes ?? "-",
            extra?.bttsNo ?? "-",
          ],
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

async function fetchExtraMarkets(page: number, perPage: number, tournamentId: number, filter: "all" | "live" | "upcoming"): Promise<Map<number, ExtraOdds>> {
  const tid = tournamentId;
  const [dcRes, bttsRes] = await Promise.all([
    fetch(buildUrl(page, perPage, tid, filter, 10)),
    fetch(buildUrl(page, perPage, tid, filter, 29)),
  ]);

  const map = new Map<number, ExtraOdds>();

  if (dcRes.ok) {
    const dcJson = await dcRes.json();
    for (const m of dcJson.data || []) {
      const outcomes = m.highlight_market?.outcomes || [];
      const entry: ExtraOdds = map.get(m.match_id) || {};
      entry.dc1X = outcomes.find((o: any) => o.alias === "1 or X")?.odds;
      entry.dc12 = outcomes.find((o: any) => o.alias === "1 or 2")?.odds;
      entry.dcX2 = outcomes.find((o: any) => o.alias === "X or 2")?.odds;
      map.set(m.match_id, entry);
    }
  }

  if (bttsRes.ok) {
    const bttsJson = await bttsRes.json();
    for (const m of bttsJson.data || []) {
      const outcomes = m.highlight_market?.outcomes || [];
      const entry: ExtraOdds = map.get(m.match_id) || {};
      entry.bttsYes = outcomes.find((o: any) => o.alias === "Yes")?.odds;
      entry.bttsNo = outcomes.find((o: any) => o.alias === "No")?.odds;
      map.set(m.match_id, entry);
    }
  }

  return map;
}

export function useSoccerHighlights(tournamentId?: number, filter: "all" | "live" | "upcoming" = "all") {
  const query = useInfiniteQuery({
    queryKey: ["soccer-highlights", tournamentId ?? 0, filter],
    queryFn: async ({ pageParam = 1 }): Promise<{ leagues: TransformedLeague[]; lastPage: number }> => {
      const tid = tournamentId ?? 0;
      const perPage = 50;
      const url = buildUrl(pageParam, perPage, tid, filter);

      const fetchMain = fetch(url).then(r => { if (!r.ok) throw new Error("Failed"); return r.json() as Promise<ApiResponse>; });

      const [mainRes, extraOddsMap] = await Promise.all([
        fetchMain,
        fetchExtraMarkets(pageParam, perPage, tid, filter),
      ]);

      return { leagues: transformData(mainRes.data, extraOddsMap, filter), lastPage: mainRes.last_page };
    },
    getNextPageParam: (lastPage, allPages) => {
      const nextPage = allPages.length + 1;
      return nextPage <= lastPage.lastPage ? nextPage : undefined;
    },
    initialPageParam: 1,
    staleTime: filter === "live" ? 15_000 : 30_000,
    refetchInterval: filter === "live" ? 15_000 : 30_000,
    refetchIntervalInBackground: false,
  });

  const allLeagues = query.data
    ? mergeLeagues(query.data.pages.map((p) => p.leagues))
    : [];

  return {
    data: allLeagues,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
  };
}
