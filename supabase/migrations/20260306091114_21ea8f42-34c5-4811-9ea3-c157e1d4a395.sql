
-- Table to cache match results server-side so they persist even after the API removes them
CREATE TABLE public.match_results (
  match_id BIGINT PRIMARY KEY,
  home_team TEXT NOT NULL DEFAULT '',
  away_team TEXT NOT NULL DEFAULT '',
  home_score INTEGER NOT NULL DEFAULT 0,
  away_score INTEGER NOT NULL DEFAULT 0,
  match_status TEXT NOT NULL DEFAULT '',
  sport_id INTEGER NOT NULL DEFAULT 0,
  cached_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Allow public read (no auth needed), only edge function writes
ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read match results"
ON public.match_results FOR SELECT USING (true);

-- Enable pg_cron and pg_net for scheduled edge function calls
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Index for fast lookup
CREATE INDEX idx_match_results_status ON public.match_results (match_status);
CREATE INDEX idx_match_results_cached_at ON public.match_results (cached_at);
