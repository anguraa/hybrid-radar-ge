-- ============================================================================
-- HybridRadar GE v2 — Full MyAuto Filters, Billing & Hardened Server-Side Security
-- Copy-paste into Supabase SQL Editor -> New Query -> Run.
-- 100% Idempotent — safe to run multiple times without losing any data!
-- ============================================================================

-- 1. Extend user_search_settings & search_settings for ALL makes, models, fuels & transmissions
ALTER TABLE public.user_search_settings
    ADD COLUMN IF NOT EXISTS makes TEXT[] NOT NULL DEFAULT ARRAY['ყველა']::TEXT[],
    ADD COLUMN IF NOT EXISTS fuel_types TEXT[] NOT NULL DEFAULT ARRAY['ყველა']::TEXT[],
    ADD COLUMN IF NOT EXISTS transmission_filter TEXT NOT NULL DEFAULT 'all';

ALTER TABLE public.search_settings
    ADD COLUMN IF NOT EXISTS makes TEXT[] NOT NULL DEFAULT ARRAY['ყველა']::TEXT[],
    ADD COLUMN IF NOT EXISTS fuel_types TEXT[] NOT NULL DEFAULT ARRAY['ყველა']::TEXT[],
    ADD COLUMN IF NOT EXISTS transmission_filter TEXT NOT NULL DEFAULT 'all';

-- 2. Billing & Subscription Requests Table (Free -> PRO 9.99 GEL/mo or 99 GEL/yr)
CREATE TABLE IF NOT EXISTS public.billing_requests (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL,
    plan_type TEXT NOT NULL CHECK (plan_type IN ('pro_monthly', 'pro_yearly')),
    amount_gel NUMERIC(8, 2) NOT NULL,
    payment_note TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_billing_requests_user ON public.billing_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_requests_status ON public.billing_requests (status, created_at DESC);

-- 3. HARDENED SECURITY: Helper function checking active PRO or Admin status on the server
CREATE OR REPLACE FUNCTION public.is_pro_user()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND (
              role = 'admin'
              OR (plan = 'pro' AND (pro_expires_at IS NULL OR pro_expires_at > NOW()))
          )
    );
$$;

-- 4. HARDENED SECURITY: Database-level trigger preventing ANY privilege/plan self-escalation
--    Even if a malicious user calls Supabase REST API directly, they CANNOT make themselves PRO or Admin!
CREATE OR REPLACE FUNCTION public.protect_profile_privileges()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Allow service_role (backend/SQL editor) and verified admins
    IF current_setting('request.jwt.claim.role', true) = 'service_role'
       OR current_user IN ('postgres', 'supabase_admin')
       OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    -- Regular authenticated users: silently force role, plan, and pro_expires_at to remain unchanged
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.plan IS DISTINCT FROM OLD.plan
       OR NEW.pro_expires_at IS DISTINCT FROM OLD.pro_expires_at THEN
        RAISE EXCEPTION 'Unauthorized: role and subscription plan can only be changed by an administrator.'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileges ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileges
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_profile_privileges();

-- 5. HARDENED SECURITY: Server-side PRO-gated car fetcher RPC
--    Non-PRO / Guest callers receive NULL/empty for AI evaluation & VIN directly from PostgreSQL,
--    so DevTools / Network inspection CANNOT steal PRO AI insights!
CREATE OR REPLACE FUNCTION public.get_cars_secure(p_limit INTEGER DEFAULT 200)
RETURNS TABLE (
    id BIGINT,
    myauto_id BIGINT,
    title TEXT,
    make TEXT,
    model TEXT,
    year INTEGER,
    price_usd INTEGER,
    previous_price_usd INTEGER,
    price_dropped BOOLEAN,
    customs_cleared BOOLEAN,
    estimated_customs_usd INTEGER,
    total_landed_price_usd INTEGER,
    mileage_km INTEGER,
    engine_volume_cc INTEGER,
    fuel_type TEXT,
    transmission TEXT,
    location TEXT,
    location_name TEXT,
    in_georgia BOOLEAN,
    status TEXT,
    vin TEXT,
    description TEXT,
    url TEXT,
    image_url TEXT,
    images JSONB,
    seller_phone TEXT,
    ai_score NUMERIC,
    ai_verdict TEXT,
    ai_summary_ka TEXT,
    ai_pros_ka JSONB,
    ai_cons_ka JSONB,
    ai_red_flags_ka JSONB,
    is_favorite BOOLEAN,
    is_ignored BOOLEAN,
    notified_telegram BOOLEAN,
    first_seen_at TIMESTAMPTZ,
    last_seen_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
DECLARE
    v_is_pro BOOLEAN := public.is_pro_user();
    v_uid UUID := auth.uid();
    v_safe_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 200), 1), 300);
BEGIN
    RETURN QUERY
    SELECT
        c.id,
        c.myauto_id,
        c.title,
        c.make,
        c.model,
        c.year,
        c.price_usd,
        c.previous_price_usd,
        c.price_dropped,
        c.customs_cleared,
        c.estimated_customs_usd,
        c.total_landed_price_usd,
        c.mileage_km,
        c.engine_volume_cc,
        c.fuel_type,
        c.transmission,
        c.location,
        COALESCE(c.location_name, c.location, 'თბილისი') AS location_name,
        COALESCE(c.in_georgia, TRUE) AS in_georgia,
        COALESCE(c.status, 'active') AS status,
        CASE WHEN v_is_pro THEN c.vin ELSE NULL END AS vin,
        c.description,
        c.url,
        c.image_url,
        c.images,
        c.seller_phone,
        CASE WHEN v_is_pro THEN c.ai_score ELSE 0.0::NUMERIC END AS ai_score,
        CASE WHEN v_is_pro THEN c.ai_verdict ELSE 'FAIR' END AS ai_verdict,
        CASE WHEN v_is_pro THEN c.ai_summary_ka ELSE NULL END AS ai_summary_ka,
        CASE WHEN v_is_pro THEN c.ai_pros_ka ELSE '[]'::JSONB END AS ai_pros_ka,
        CASE WHEN v_is_pro THEN c.ai_cons_ka ELSE '[]'::JSONB END AS ai_cons_ka,
        CASE WHEN v_is_pro THEN c.ai_red_flags_ka ELSE '[]'::JSONB END AS ai_red_flags_ka,
        COALESCE(a.is_favorite, FALSE) AS is_favorite,
        COALESCE(a.is_ignored, FALSE) AS is_ignored,
        c.notified_telegram,
        c.first_seen_at,
        c.last_seen_at
    FROM public.cars c
    LEFT JOIN public.user_car_actions a
        ON a.user_id = v_uid AND a.myauto_id = c.myauto_id
    ORDER BY
        CASE WHEN v_is_pro THEN c.ai_score ELSE 0 END DESC,
        c.last_seen_at DESC
    LIMIT v_safe_limit;
END;
$$;

-- 6. Admin RPC to approve/reject a billing request & atomically activate PRO
CREATE OR REPLACE FUNCTION public.review_billing_request(
    p_request_id BIGINT,
    p_approve BOOLEAN,
    p_admin_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_req RECORD;
    v_days INTEGER;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Forbidden: admin access required.' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_req FROM public.billing_requests WHERE id = p_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Billing request not found.';
    END IF;

    UPDATE public.billing_requests
    SET
        status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
        admin_note = p_admin_note,
        reviewed_at = NOW()
    WHERE id = p_request_id;

    IF p_approve THEN
        v_days := CASE WHEN v_req.plan_type = 'pro_yearly' THEN 365 ELSE 30 END;
        UPDATE public.profiles
        SET
            plan = 'pro',
            pro_expires_at = GREATEST(COALESCE(pro_expires_at, NOW()), NOW()) + make_interval(days => v_days),
            updated_at = NOW()
        WHERE id = v_req.user_id;
    END IF;
END;
$$;

-- 7. RLS & Grants for billing_requests & RPCs
GRANT SELECT, INSERT ON TABLE public.billing_requests TO authenticated;
GRANT UPDATE ON TABLE public.billing_requests TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_cars_secure(INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_pro_user() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_billing_request(BIGINT, BOOLEAN, TEXT) TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

ALTER TABLE public.billing_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own billing requests or admin reads all" ON public.billing_requests;
CREATE POLICY "Users read own billing requests or admin reads all"
    ON public.billing_requests FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users create own pending billing requests" ON public.billing_requests;
CREATE POLICY "Users create own pending billing requests"
    ON public.billing_requests FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS "Admin updates billing requests" ON public.billing_requests;
CREATE POLICY "Admin updates billing requests"
    ON public.billing_requests FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());
