import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Read type from query param or request body
    const url = new URL(req.url);
    let type = url.searchParams.get("type") ?? "offer";

    if (type === "offer") {
      try {
        const body = await req.json();
        if (body?.type) type = body.type;
      } catch { /* no body / not JSON */ }
    }

    const apiPath = type === "results" ? "results" : "offer";

    const res = await fetch(
      `https://www.fortebet.ug/api/web/v1/virtual-soccer/${apiPath}`,
      { headers: { "Accept": "application/json" } }
    );

    if (!res.ok) {
      return new Response(JSON.stringify({ error: `Upstream ${res.status}` }), {
        status: res.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await res.json();
    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
