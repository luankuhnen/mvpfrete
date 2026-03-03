-- ============================================================
-- MIGRATION 001 (CORRIGIDO): SCHEMA
-- Grupo de Frete MVP - All tables and constraints
-- MUDANÇA: handle_new_profile() movida para depois de ledger_accounts
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- --------------------------------------------------------
-- 1) profiles
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id          uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('shipper','carrier','admin')) DEFAULT 'shipper',
  full_name   text,
  phone       text,
  doc_id      text,
  avatar_url  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 2) carrier_profiles
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.carrier_profiles (
  user_id             uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  verification_status text NOT NULL CHECK (verification_status IN ('pending','verified','rejected')) DEFAULT 'pending',
  vehicle_type        text,
  vehicle_plate       text,
  rntrc               text,
  verified_at         timestamptz,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 3) posts
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.posts (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type                text NOT NULL CHECK (type IN ('route','cargo')),
  origin_city         text NOT NULL,
  destination_city    text NOT NULL,
  departure_date      date NOT NULL,
  departure_time      time,
  capacity_kg         numeric,
  capacity_desc       text,
  cargo_title         text,
  cargo_desc          text,
  weight_kg           numeric,
  dimensions_cm       text,
  declared_value_brl  numeric CHECK (declared_value_brl IS NULL OR declared_value_brl <= 1000),
  allowed_categories  text[] DEFAULT '{box,document,nonperishable}',
  status              text NOT NULL CHECK (status IN ('open','closed','expired')) DEFAULT 'open',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 4) offers
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.offers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id      uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES public.profiles(id),
  to_user_id   uuid NOT NULL REFERENCES public.profiles(id),
  price_brl    numeric NOT NULL CHECK (price_brl > 0),
  message      text,
  status       text NOT NULL CHECK (status IN ('sent','accepted','rejected','cancelled')) DEFAULT 'sent',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 5) shipments
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shipments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id             uuid REFERENCES public.posts(id),
  offer_id            uuid REFERENCES public.offers(id),
  shipper_id          uuid NOT NULL REFERENCES public.profiles(id),
  carrier_id          uuid NOT NULL REFERENCES public.profiles(id),
  cargo_title         text,
  cargo_desc          text,
  weight_kg           numeric,
  dimensions_cm       text,
  declared_value_brl  numeric,
  requires_invoice    boolean NOT NULL DEFAULT false,
  invoice_url         text,
  pickup_address      text NOT NULL,
  dropoff_address     text NOT NULL,
  status              text NOT NULL CHECK (status IN (
    'reserved','paid','pickup_done','in_transit','delivered','confirmed','disputed','cancelled'
  )) DEFAULT 'reserved',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 6) shipment_events
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shipment_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id  uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  actor_id     uuid NOT NULL REFERENCES public.profiles(id),
  type         text NOT NULL CHECK (type IN (
    'reserved','paid','pickup_done','in_transit','delivered','confirmed','cancelled','disputed'
  )),
  note         text,
  photo_url    text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 7) pod (Proof of Delivery)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pod (
  shipment_id        uuid PRIMARY KEY REFERENCES public.shipments(id) ON DELETE CASCADE,
  delivered_photo_url text NOT NULL,
  receiver_name       text NOT NULL,
  receiver_doc        text,
  otp_hash            text NOT NULL,
  delivered_at        timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 8) disputes
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.disputes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id      uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  opened_by        uuid NOT NULL REFERENCES public.profiles(id),
  reason           text NOT NULL,
  status           text NOT NULL CHECK (status IN (
    'open','under_review','resolved_refund','resolved_release','rejected'
  )) DEFAULT 'open',
  resolution_note  text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 9) reviews
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id  uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  from_user_id uuid NOT NULL REFERENCES public.profiles(id),
  to_user_id   uuid NOT NULL REFERENCES public.profiles(id),
  rating       int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shipment_id, from_user_id, to_user_id)
);

-- --------------------------------------------------------
-- 10) ledger_accounts ("wallet")
-- IMPORTANTE: precisa existir ANTES das funções que a referenciam
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ledger_accounts (
  user_id     uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance_brl numeric NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- 11) ledger_transactions
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ledger_transactions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id  uuid REFERENCES public.shipments(id),
  from_user_id uuid REFERENCES public.profiles(id),
  to_user_id   uuid REFERENCES public.profiles(id),
  amount_brl   numeric NOT NULL CHECK (amount_brl > 0),
  type         text NOT NULL CHECK (type IN ('escrow_hold','escrow_release','refund','fee')),
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- --------------------------------------------------------
-- Triggers (criados DEPOIS de todas as tabelas existirem)
-- --------------------------------------------------------

-- Trigger 1: Auto-criar profile quando usuário se registra no Auth
-- Também salva o role e full_name enviados nos metadados do signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'role', 'shipper')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Trigger 2: Auto-criar ledger account quando profile é criado
CREATE OR REPLACE FUNCTION public.handle_new_profile()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.ledger_accounts (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_profile_created ON public.profiles;
CREATE TRIGGER on_profile_created
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_profile();
