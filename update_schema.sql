-- ============================================================================
-- HybridRadar GE — Idempotent Schema Update & RLS Fix
-- Copy-paste this entire file into Supabase SQL Editor and click "Run".
-- Safe to run multiple times!
-- ============================================================================

-- 1. Add new columns to public.cars (safe if already present)
ALTER TABLE public.cars
    ADD COLUMN IF NOT EXISTS location_name TEXT DEFAULT 'თბილისი',
    ADD COLUMN IF NOT EXISTS in_georgia BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- Backfill location_name from legacy location column where empty
UPDATE public.cars
SET location_name = COALESCE(NULLIF(location_name, ''), NULLIF(location, ''), 'თბილისი')
WHERE location_name IS NULL OR location_name = '';

-- 2. Create public.search_settings (single-row dynamic filter config synced with scraper)
CREATE TABLE IF NOT EXISTS public.search_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    min_price_usd INTEGER NOT NULL DEFAULT 0,
    max_price_usd INTEGER NOT NULL DEFAULT 11000,
    stretch_budget_usd INTEGER NOT NULL DEFAULT 11500,
    min_year INTEGER NOT NULL DEFAULT 2014,
    max_year INTEGER NOT NULL DEFAULT 2026,
    max_mileage_km INTEGER NOT NULL DEFAULT 200000,
    customs_filter TEXT NOT NULL DEFAULT 'all' CHECK (customs_filter IN ('all', 'cleared', 'not_cleared')),
    location_filter TEXT NOT NULL DEFAULT 'all' CHECK (location_filter IN ('all', 'georgia', 'abroad')),
    regions TEXT[] NOT NULL DEFAULT ARRAY['ყველა']::TEXT[],
    target_models JSONB NOT NULL DEFAULT '[
        "Toyota Camry Hybrid",
        "Toyota Corolla Hybrid",
        "Honda Accord Hybrid",
        "Honda Insight",
        "Kia Niro Hybrid",
        "Hyundai Ioniq Hybrid",
        "Toyota Prius"
    ]'::jsonb,
    min_ai_score NUMERIC(3, 1) NOT NULL DEFAULT 7.0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default settings row (id = 1) if not exists
INSERT INTO public.search_settings (
    id,
    min_price_usd,
    max_price_usd,
    stretch_budget_usd,
    min_year,
    max_year,
    max_mileage_km,
    customs_filter,
    location_filter,
    regions,
    target_models,
    min_ai_score
) VALUES (
    1,
    0,
    11000,
    11500,
    2014,
    2026,
    200000,
    'all',
    'all',
    ARRAY['ყველა']::TEXT[],
    '[
        "Toyota Camry Hybrid",
        "Toyota Corolla Hybrid",
        "Honda Accord Hybrid",
        "Honda Insight",
        "Kia Niro Hybrid",
        "Hyundai Ioniq Hybrid",
        "Toyota Prius"
    ]'::jsonb,
    7.0
)
ON CONFLICT (id) DO NOTHING;

-- Auto-update updated_at trigger for search_settings
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_search_settings_updated_at ON public.search_settings;
CREATE TRIGGER set_search_settings_updated_at
    BEFORE UPDATE ON public.search_settings
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- 3. Explicit Grants for anon & authenticated roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.cars TO anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.scrape_runs TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.search_settings TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 4. Fix & Recreate RLS Policies on public.cars
ALTER TABLE public.cars ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read cars" ON public.cars;
CREATE POLICY "Public read cars"
    ON public.cars
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public insert cars" ON public.cars;
CREATE POLICY "Public insert cars"
    ON public.cars
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

DROP POLICY IF EXISTS "Public update favorite and ignored" ON public.cars;
DROP POLICY IF EXISTS "Public update cars" ON public.cars;
CREATE POLICY "Public update cars"
    ON public.cars
    FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

-- 5. Fix & Recreate RLS Policies on public.scrape_runs
ALTER TABLE public.scrape_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read scrape runs" ON public.scrape_runs;
CREATE POLICY "Public read scrape runs"
    ON public.scrape_runs
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public insert scrape runs" ON public.scrape_runs;
CREATE POLICY "Public insert scrape runs"
    ON public.scrape_runs
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

-- 6. RLS Policies on public.search_settings
ALTER TABLE public.search_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read search settings" ON public.search_settings;
CREATE POLICY "Public read search settings"
    ON public.search_settings
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Public insert search settings" ON public.search_settings;
CREATE POLICY "Public insert search settings"
    ON public.search_settings
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (id = 1);

DROP POLICY IF EXISTS "Public update search settings" ON public.search_settings;
CREATE POLICY "Public update search settings"
    ON public.search_settings
    FOR UPDATE
    TO anon, authenticated
    USING (id = 1)
    WITH CHECK (id = 1);
