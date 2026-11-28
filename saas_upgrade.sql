-- ============================================================================
-- HybridRadar GE — SaaS Upgrade (Auth, Personal Filters, Free/PRO, Admin Panel)
-- Copy-paste this entire file into Supabase SQL Editor and click "Run".
-- 100% Idempotent — safe to run multiple times without losing data!
-- ============================================================================

-- 1. User Profiles table (linked to Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
    pro_expires_at TIMESTAMPTZ,
    telegram_chat_id TEXT,
    telegram_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Per-User Personal Search Settings (replaces shared global editing for regular users)
CREATE TABLE IF NOT EXISTS public.user_search_settings (
    user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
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
        "Toyota Corolla Hybrid"
    ]'::jsonb,
    min_ai_score NUMERIC(3, 1) NOT NULL DEFAULT 7.0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Per-User Car Actions (personal favorites & ignored cars)
CREATE TABLE IF NOT EXISTS public.user_car_actions (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    myauto_id BIGINT NOT NULL,
    is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
    is_ignored BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, myauto_id)
);

-- 4. Per-User Telegram Notification Log (prevents duplicates + enforces Free 5/day limit)
CREATE TABLE IF NOT EXISTS public.user_notifications (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    myauto_id BIGINT NOT NULL,
    is_price_drop BOOLEAN NOT NULL DEFAULT FALSE,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, myauto_id, is_price_drop)
);

CREATE INDEX IF NOT EXISTS idx_user_notifications_user_sent
    ON public.user_notifications (user_id, sent_at DESC);

-- 5. Helper function to check if current logged-in user is admin (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    );
$$;

-- 6. Auto-create profile & personal search settings on new signup
--    THE VERY FIRST USER TO REGISTER AUTOMATICALLY BECOMES ADMIN + LIFETIME PRO!
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    has_admin BOOLEAN;
    assigned_role TEXT := 'user';
    assigned_plan TEXT := 'free';
    default_models JSONB := '["Toyota Camry Hybrid", "Toyota Corolla Hybrid"]'::jsonb;
BEGIN
    SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') INTO has_admin;
    IF NOT has_admin THEN
        assigned_role := 'admin';
        assigned_plan := 'pro';
        default_models := '[
            "Toyota Camry Hybrid",
            "Toyota Corolla Hybrid",
            "Honda Accord Hybrid",
            "Honda Insight",
            "Kia Niro Hybrid",
            "Hyundai Ioniq Hybrid",
            "Toyota Prius"
        ]'::jsonb;
    END IF;

    INSERT INTO public.profiles (id, email, full_name, role, plan)
    VALUES (
        NEW.id,
        COALESCE(NEW.email, ''),
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1)),
        assigned_role,
        assigned_plan
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_search_settings (user_id, target_models)
    VALUES (NEW.id, default_models)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for any already-existing auth.users (if any)
DO $$
DECLARE
    u RECORD;
    has_admin BOOLEAN;
BEGIN
    FOR u IN SELECT id, email FROM auth.users ORDER BY created_at ASC LOOP
        SELECT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') INTO has_admin;
        INSERT INTO public.profiles (id, email, full_name, role, plan)
        VALUES (
            u.id,
            COALESCE(u.email, ''),
            split_part(COALESCE(u.email, ''), '@', 1),
            CASE WHEN NOT has_admin THEN 'admin' ELSE 'user' END,
            CASE WHEN NOT has_admin THEN 'pro' ELSE 'free' END
        )
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.user_search_settings (user_id)
        VALUES (u.id)
        ON CONFLICT (user_id) DO NOTHING;
    END LOOP;
END $$;

-- 7. Grants
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_search_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_car_actions TO authenticated;
GRANT SELECT ON TABLE public.user_notifications TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 8. Row Level Security (RLS)

-- profiles: users read/update own profile (cannot self-upgrade role/plan); admins manage all
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own profile or admin reads all" ON public.profiles;
DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admin reads all profiles" ON public.profiles;
CREATE POLICY "Users read own profile"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

CREATE POLICY "Admin reads all profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            auth.uid() = id
            AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
            AND plan = (SELECT p.plan FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

-- user_search_settings: strictly per-user (or admin)
ALTER TABLE public.user_search_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own search settings" ON public.user_search_settings;
CREATE POLICY "Users manage own search settings"
    ON public.user_search_settings FOR ALL
    TO authenticated
    USING (auth.uid() = user_id OR public.is_admin())
    WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- user_car_actions: strictly per-user
ALTER TABLE public.user_car_actions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own car actions" ON public.user_car_actions;
CREATE POLICY "Users manage own car actions"
    ON public.user_car_actions FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- user_notifications: users read own logs
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own notifications" ON public.user_notifications;
CREATE POLICY "Users read own notifications"
    ON public.user_notifications FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id OR public.is_admin());

-- Lock legacy global search_settings so anonymous visitors CANNOT overwrite admin defaults!
DROP POLICY IF EXISTS "Public insert search settings" ON public.search_settings;
DROP POLICY IF EXISTS "Public update search settings" ON public.search_settings;
DROP POLICY IF EXISTS "Admin update global search settings" ON public.search_settings;
CREATE POLICY "Admin update global search settings"
    ON public.search_settings FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Verify created profiles (should show your email with role = 'admin', plan = 'pro')
SELECT email, role, plan FROM public.profiles;
