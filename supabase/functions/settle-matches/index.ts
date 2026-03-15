import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const HIGHLIGHTS_API = "https://fx.banda.software/ug/v2/highlights";
const MATCH_API = "https://fx.banda.software/ug/v2/match";
const SPORT_IDS = [1, 2, 5, 21]; // Soccer, Basketball, Tennis, Cricket

const FINISHED_STATUSES = [
  "ended", "finished", "closed", "complete", "completed",
  "ft", "aet", "ap", "postmatch", "fulltime", "fulltimeover",
  "after_extra_time", "afterextratime", "afterpenalties",
  "penalty", "penalties", "abandoned", "cancelled", "postponed",
  "awarded", "retired", "walkover", "defaulted",
];

function isFinished(status: string): boolean {
  const s = status.toLowerCase().replace(/[\s_-]/g, "");
  return FINISHED_STATUSES.some((f) => s === f || s.includes(f));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  let totalCached = 0;

  try {
    // Scan all sports highlights (both live and non-live)
    for (const sportId of SPORT_IDS) {
      for (const liveStatus of [0, 1]) {
        for (let page = 1; page <= 3; page++) {
          try {
            const url = `${HIGHLIGHTS_API}/${sportId}?page=${page}&per_page=50&boosted=0&highlight_market_id=0&tournament_id=0&category_id=0&upcoming=0&today=0&match_live_status=${liveStatus}`;
            const res = await fetch(url);
            if (!res.ok) continue;
            const json = await res.json();
            const data = json?.data;
            if (!Array.isArray(data) || data.length === 0) break;

            const rows: any[] = [];
            for (const match of data) {
              const fs = match?.fixture_status;
              if (!fs || !match.match_id) continue;
              const status = (fs.status_name || fs.match_status || "").toString();
              if (isFinished(status)) {
                rows.push({
                  match_id: match.match_id,
                  home_team: match.home_team || "",
                  away_team: match.away_team || "",
                  home_score: parseInt(String(fs.home_score)) || 0,
                  away_score: parseInt(String(fs.away_score)) || 0,
                  match_status: status,
                  sport_id: sportId,
                  cached_at: new Date().toISOString(),
                });
              }
            }

            if (rows.length > 0) {
              const { error } = await supabase
                .from("match_results")
                .upsert(rows, { onConflict: "match_id" });
              if (!error) totalCached += rows.length;
            }

            if (data.length < 50) break;
          } catch {
            continue;
          }
        }
      }
    }

    // Also try to fetch individual match results for recently cached pending matches
    // Get match IDs that might need checking (not yet finished in our cache)
    console.log(`[settle-matches] Cached ${totalCached} finished match results`);

    return new Response(
      JSON.stringify({ success: true, cached: totalCached }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("[settle-matches] Error:", err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
