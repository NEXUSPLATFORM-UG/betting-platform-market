import { useSportHighlights, twoWayOdds } from "./useSportHighlights";
export type { TransformedMatch, TransformedLeague } from "./useSportHighlights";

export function useBasketballHighlights(tournamentId?: number) {
  return useSportHighlights(2, twoWayOdds, tournamentId);
}
