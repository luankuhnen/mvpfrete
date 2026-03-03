-- ============================================================
-- MIGRATION 002: INDEXES
-- ============================================================

-- posts: main feed query
CREATE INDEX IF NOT EXISTS idx_posts_cities_date
  ON public.posts (origin_city, destination_city, departure_date);

CREATE INDEX IF NOT EXISTS idx_posts_status
  ON public.posts (status);

CREATE INDEX IF NOT EXISTS idx_posts_author
  ON public.posts (author_id);

CREATE INDEX IF NOT EXISTS idx_posts_type
  ON public.posts (type);

-- offers
CREATE INDEX IF NOT EXISTS idx_offers_post_status
  ON public.offers (post_id, status);

CREATE INDEX IF NOT EXISTS idx_offers_from_user
  ON public.offers (from_user_id);

CREATE INDEX IF NOT EXISTS idx_offers_to_user
  ON public.offers (to_user_id);

-- shipments
CREATE INDEX IF NOT EXISTS idx_shipments_shipper
  ON public.shipments (shipper_id);

CREATE INDEX IF NOT EXISTS idx_shipments_carrier
  ON public.shipments (carrier_id);

CREATE INDEX IF NOT EXISTS idx_shipments_status
  ON public.shipments (status);

CREATE INDEX IF NOT EXISTS idx_shipments_offer
  ON public.shipments (offer_id);

-- shipment_events
CREATE INDEX IF NOT EXISTS idx_shipment_events_shipment
  ON public.shipment_events (shipment_id, created_at);

-- reviews
CREATE INDEX IF NOT EXISTS idx_reviews_to_user
  ON public.reviews (to_user_id);

-- ledger_transactions
CREATE INDEX IF NOT EXISTS idx_ledger_tx_shipment
  ON public.ledger_transactions (shipment_id);

CREATE INDEX IF NOT EXISTS idx_ledger_tx_from_user
  ON public.ledger_transactions (from_user_id);

CREATE INDEX IF NOT EXISTS idx_ledger_tx_to_user
  ON public.ledger_transactions (to_user_id);

-- carrier_profiles
CREATE INDEX IF NOT EXISTS idx_carrier_profiles_status
  ON public.carrier_profiles (verification_status);
