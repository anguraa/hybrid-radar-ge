-- ============================================================================
-- HybridRadar GE — Supabase (PostgreSQL) Schema
-- Run this entire script once in Supabase SQL Editor:
-- https://supabase.com/dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1. Main table storing curated hybrid car listings
CREATE TABLE IF NOT EXISTS public.cars (
    id BIGSERIAL PRIMARY KEY,
    myauto_id BIGINT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    make TEXT NOT NULL,
    model TEXT NOT NULL,
    year INTEGER NOT NULL,

    -- Pricing & Georgian Customs (განბაჟება)
    price_usd INTEGER NOT NULL,
    previous_price_usd INTEGER,
    price_dropped BOOLEAN NOT NULL DEFAULT FALSE,
    customs_cleared BOOLEAN NOT NULL DEFAULT FALSE,
    estimated_customs_usd INTEGER NOT NULL DEFAULT 0,
    total_landed_price_usd INTEGER NOT NULL,

    -- Vehicle specs
    mileage_km INTEGER NOT NULL,
    engine_volume_cc INTEGER NOT NULL DEFAULT 2000,
    fuel_type TEXT NOT NULL DEFAULT 'Hybrid',
    transmission TEXT DEFAULT 'ავტომატიკა',
    location TEXT DEFAULT 'თბილისი',
    vin TEXT,
    description TEXT,

    -- Links & Media
    url TEXT NOT NULL,
    image_url TEXT,
    images JSONB NOT NULL DEFAULT '[]'::jsonb,
    seller_phone TEXT,

    -- Gemini AI Evaluation
    ai_score NUMERIC(3, 1) NOT NULL DEFAULT 0.0,
    ai_verdict TEXT NOT NULL DEFAULT 'FAIR', -- MUST_BUY | GOOD_DEAL | FAIR | AVOID
    ai_summary_ka TEXT,
    ai_pros_ka JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_cons_ka JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_red_flags_ka JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- User Dashboard State
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    is_ignored BOOLEAN NOT NULL DEFAULT FALSE,
    notified_telegram BOOLEAN NOT NULL DEFAULT FALSE,

    -- Timestamps
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Scrape run history (for dashboard "Last Scan" status)
CREATE TABLE IF NOT EXISTS public.scrape_runs (
    id BIGSERIAL PRIMARY KEY,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_scanned INTEGER NOT NULL DEFAULT 0,
    candidates_filtered INTEGER NOT NULL DEFAULT 0,
    new_saved INTEGER NOT NULL DEFAULT 0,
    price_drops_found INTEGER NOT NULL DEFAULT 0,
    alerts_sent INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'success',
    error_message TEXT
);

-- 3. Performance Indexes
CREATE INDEX IF NOT EXISTS idx_cars_myauto_id ON public.cars (myauto_id);
CREATE INDEX IF NOT EXISTS idx_cars_ai_score ON public.cars (ai_score DESC);
CREATE INDEX IF NOT EXISTS idx_cars_landed_price ON public.cars (total_landed_price_usd ASC);
CREATE INDEX IF NOT EXISTS idx_cars_active ON public.cars (is_ignored, ai_score DESC);
CREATE INDEX IF NOT EXISTS idx_cars_favorite ON public.cars (is_favorite) WHERE is_favorite = TRUE;
CREATE INDEX IF NOT EXISTS idx_cars_last_seen ON public.cars (last_seen_at DESC);

-- 4. Auto-update `updated_at` timestamp trigger
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_cars_updated_at ON public.cars;
CREATE TRIGGER set_cars_updated_at
    BEFORE UPDATE ON public.cars
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 5. Row Level Security (RLS)
-- The scraper uses the `service_role` key (bypasses RLS for full insert/update).
-- The web dashboard uses the public `anon` key to read listings and toggle favorites/ignored.
ALTER TABLE public.cars ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrape_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read cars" ON public.cars;
CREATE POLICY "Public read cars"
    ON public.cars
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public update favorite and ignored" ON public.cars;
CREATE POLICY "Public update favorite and ignored"
    ON public.cars
    FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Public read scrape runs" ON public.scrape_runs;
CREATE POLICY "Public read scrape runs"
    ON public.scrape_runs
    FOR SELECT
    TO anon, authenticated
    USING (true);
