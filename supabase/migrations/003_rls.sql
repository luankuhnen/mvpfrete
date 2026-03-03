-- ============================================================
-- MIGRATION 003: ROW LEVEL SECURITY + VIEWS
-- ============================================================

-- --------------------------------------------------------
-- Enable RLS on all tables
-- --------------------------------------------------------
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carrier_profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_events     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pod                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_accounts     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;

-- Helper function: is caller an admin?
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Helper function: is caller a verified carrier?
CREATE OR REPLACE FUNCTION public.is_verified_carrier(user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.carrier_profiles cp
    WHERE cp.user_id = $1 AND cp.verification_status = 'verified'
  );
$$;

-- --------------------------------------------------------
-- profiles policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "profiles: self select" ON public.profiles;
CREATE POLICY "profiles: self select"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles: public select basic" ON public.profiles;
CREATE POLICY "profiles: public select basic"
  ON public.profiles FOR SELECT
  USING (true);  -- Allow reading basic profile info; sensitive fields protected by app layer

DROP POLICY IF EXISTS "profiles: self update" ON public.profiles;
CREATE POLICY "profiles: self update"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles: admin delete" ON public.profiles;
CREATE POLICY "profiles: admin delete"
  ON public.profiles FOR DELETE
  USING (public.is_admin());

DROP POLICY IF EXISTS "profiles: insert own" ON public.profiles;
CREATE POLICY "profiles: insert own"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- --------------------------------------------------------
-- carrier_profiles policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "carrier_profiles: self or admin" ON public.carrier_profiles;
CREATE POLICY "carrier_profiles: self or admin"
  ON public.carrier_profiles FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "carrier_profiles: public select limited" ON public.carrier_profiles;
CREATE POLICY "carrier_profiles: public select limited"
  ON public.carrier_profiles FOR SELECT
  USING (true);  -- full table visible via RLS; sensitive columns exposed via VIEW only

DROP POLICY IF EXISTS "carrier_profiles: self insert" ON public.carrier_profiles;
CREATE POLICY "carrier_profiles: self insert"
  ON public.carrier_profiles FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "carrier_profiles: self or admin update" ON public.carrier_profiles;
CREATE POLICY "carrier_profiles: self or admin update"
  ON public.carrier_profiles FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- --------------------------------------------------------
-- posts policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "posts: public select open" ON public.posts;
CREATE POLICY "posts: public select open"
  ON public.posts FOR SELECT
  USING (status = 'open' OR auth.uid() = author_id OR public.is_admin());

DROP POLICY IF EXISTS "posts: authenticated insert" ON public.posts;
CREATE POLICY "posts: authenticated insert"
  ON public.posts FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = author_id);

DROP POLICY IF EXISTS "posts: author or admin update" ON public.posts;
CREATE POLICY "posts: author or admin update"
  ON public.posts FOR UPDATE
  USING (auth.uid() = author_id OR public.is_admin())
  WITH CHECK (auth.uid() = author_id OR public.is_admin());

DROP POLICY IF EXISTS "posts: author or admin delete" ON public.posts;
CREATE POLICY "posts: author or admin delete"
  ON public.posts FOR DELETE
  USING (auth.uid() = author_id OR public.is_admin());

-- --------------------------------------------------------
-- offers policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "offers: parties select" ON public.offers;
CREATE POLICY "offers: parties select"
  ON public.offers FOR SELECT
  USING (auth.uid() = from_user_id OR auth.uid() = to_user_id OR public.is_admin());

DROP POLICY IF EXISTS "offers: authenticated insert" ON public.offers;
CREATE POLICY "offers: authenticated insert"
  ON public.offers FOR INSERT
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid() = from_user_id
  );

DROP POLICY IF EXISTS "offers: parties update" ON public.offers;
CREATE POLICY "offers: parties update"
  ON public.offers FOR UPDATE
  USING (auth.uid() = from_user_id OR auth.uid() = to_user_id OR public.is_admin());

-- --------------------------------------------------------
-- shipments policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "shipments: parties select" ON public.shipments;
CREATE POLICY "shipments: parties select"
  ON public.shipments FOR SELECT
  USING (auth.uid() = shipper_id OR auth.uid() = carrier_id OR public.is_admin());

-- INSERT only via Edge Functions (service role bypasses RLS)
DROP POLICY IF EXISTS "shipments: no direct insert" ON public.shipments;
CREATE POLICY "shipments: no direct insert"
  ON public.shipments FOR INSERT
  WITH CHECK (false);  -- blocked; only service role (edge functions) can insert

DROP POLICY IF EXISTS "shipments: parties update" ON public.shipments;
CREATE POLICY "shipments: parties update"
  ON public.shipments FOR UPDATE
  USING (auth.uid() = shipper_id OR auth.uid() = carrier_id OR public.is_admin());

-- --------------------------------------------------------
-- shipment_events policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "shipment_events: parties select" ON public.shipment_events;
CREATE POLICY "shipment_events: parties select"
  ON public.shipment_events FOR SELECT
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "shipment_events: parties insert" ON public.shipment_events;
CREATE POLICY "shipment_events: parties insert"
  ON public.shipment_events FOR INSERT
  WITH CHECK (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
    )
  );

-- --------------------------------------------------------
-- pod policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "pod: parties select" ON public.pod;
CREATE POLICY "pod: parties select"
  ON public.pod FOR SELECT
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
    )
  );

-- INSERT only via edge functions (service role)
DROP POLICY IF EXISTS "pod: no direct insert" ON public.pod;
CREATE POLICY "pod: no direct insert"
  ON public.pod FOR INSERT
  WITH CHECK (false);

-- --------------------------------------------------------
-- disputes policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "disputes: parties select" ON public.disputes;
CREATE POLICY "disputes: parties select"
  ON public.disputes FOR SELECT
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "disputes: parties insert" ON public.disputes;
CREATE POLICY "disputes: parties insert"
  ON public.disputes FOR INSERT
  WITH CHECK (
    auth.uid() = opened_by AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "disputes: admin update" ON public.disputes;
CREATE POLICY "disputes: admin update"
  ON public.disputes FOR UPDATE
  USING (public.is_admin());

-- --------------------------------------------------------
-- reviews policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "reviews: public select" ON public.reviews;
CREATE POLICY "reviews: public select"
  ON public.reviews FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "reviews: confirmed shipment insert" ON public.reviews;
CREATE POLICY "reviews: confirmed shipment insert"
  ON public.reviews FOR INSERT
  WITH CHECK (
    auth.uid() = from_user_id AND EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_id
        AND s.status = 'confirmed'
        AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
    )
  );

-- --------------------------------------------------------
-- ledger_accounts policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "ledger_accounts: owner select" ON public.ledger_accounts;
CREATE POLICY "ledger_accounts: owner select"
  ON public.ledger_accounts FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

-- No direct INSERT/UPDATE from client (only edge functions via service role)
DROP POLICY IF EXISTS "ledger_accounts: no direct write" ON public.ledger_accounts;
CREATE POLICY "ledger_accounts: no direct write"
  ON public.ledger_accounts FOR INSERT
  WITH CHECK (false);

DROP POLICY IF EXISTS "ledger_accounts: no direct update" ON public.ledger_accounts;
CREATE POLICY "ledger_accounts: no direct update"
  ON public.ledger_accounts FOR UPDATE
  USING (false);

-- --------------------------------------------------------
-- ledger_transactions policies
-- --------------------------------------------------------
DROP POLICY IF EXISTS "ledger_tx: owner select" ON public.ledger_transactions;
CREATE POLICY "ledger_tx: owner select"
  ON public.ledger_transactions FOR SELECT
  USING (auth.uid() = from_user_id OR auth.uid() = to_user_id OR public.is_admin());

DROP POLICY IF EXISTS "ledger_tx: no direct insert" ON public.ledger_transactions;
CREATE POLICY "ledger_tx: no direct insert"
  ON public.ledger_transactions FOR INSERT
  WITH CHECK (false);

-- ============================================================
-- VIEWS
-- ============================================================

-- carrier_public_info: safe public view (no rntrc, doc_id)
CREATE OR REPLACE VIEW public.carrier_public_info
WITH (security_invoker = true) AS
  SELECT
    cp.user_id,
    cp.verification_status,
    cp.vehicle_type,
    cp.verified_at,
    p.full_name,
    p.avatar_url
  FROM public.carrier_profiles cp
  JOIN public.profiles p ON p.id = cp.user_id;

-- review_stats: aggregated ratings per user (public)
CREATE OR REPLACE VIEW public.review_stats
WITH (security_invoker = true) AS
  SELECT
    to_user_id,
    COUNT(*)::int              AS total_reviews,
    ROUND(AVG(rating), 2)      AS avg_rating,
    COUNT(*) FILTER (WHERE rating = 5)::int AS five_star,
    COUNT(*) FILTER (WHERE rating = 1)::int AS one_star
  FROM public.reviews
  GROUP BY to_user_id;
