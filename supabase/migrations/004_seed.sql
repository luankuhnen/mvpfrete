-- ============================================================
-- MIGRATION 004: SEED DATA
-- Creates platform admin and PLATFORM_USER_ID for fee routing
-- ============================================================
-- IMPORTANT: Run this AFTER creating a real admin user in Supabase Auth dashboard
-- Replace the UUIDs below with actual values from your auth.users table
-- ============================================================

-- Step 1: Create a platform "virtual" user manually in Supabase Auth 
-- OR use the fixed UUID below and insert directly into profiles 
-- (platform account never logs in, just holds fees)

-- Fixed PLATFORM_USER_ID (copy this to your .env.local as VITE_PLATFORM_USER_ID)
-- You can regenerate with: SELECT gen_random_uuid();
DO $$
DECLARE
  platform_id uuid := '00000000-0000-4000-8000-000000000001';
  admin_email text := 'admin@mvpfrete.com';
BEGIN
  -- Insert platform virtual profile (no auth.users entry needed — only for ledger)
  -- We bypass FK by inserting into auth.users first if needed
  -- For MVP simplicity: insert into profiles only if id doesn't clash
  -- This requires a corresponding auth.users row; create via Auth dashboard or:
  
  -- Insert admin profile if not exists (after creating via Supabase Auth dashboard)
  -- UPDATE profiles SET role = 'admin' WHERE id = '<admin-uuid-from-dashboard>';
  
  RAISE NOTICE 'SEED: Use fixed PLATFORM_USER_ID = %', platform_id;
  RAISE NOTICE 'SEED: Create admin user via Supabase Auth dashboard with email: %', admin_email;
  RAISE NOTICE 'SEED: Then run: UPDATE public.profiles SET role = ''admin'' WHERE id = ''<your-admin-uuid>'';';
END $$;

-- ============================================================
-- Storage buckets setup (run via SQL or Supabase dashboard)
-- ============================================================
-- Note: Storage buckets are typically created via the Supabase dashboard or CLI.
-- The SQL below uses the storage schema if available.

-- Create buckets (execute if storage extension is enabled)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('cargo_photos', 'cargo_photos', false, 10485760, ARRAY['image/jpeg','image/png','image/webp']),
  ('pod_photos',   'pod_photos',   false, 10485760, ARRAY['image/jpeg','image/png','image/webp']),
  ('invoices',     'invoices',     false, 20971520, ARRAY['application/pdf','image/jpeg','image/png']),
  ('carrier_docs', 'carrier_docs', false, 20971520, ARRAY['application/pdf','image/jpeg','image/png'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies
-- cargo_photos: parties of shipment can read; carrier (uploader) can insert
CREATE POLICY "cargo_photos: parties read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'cargo_photos' AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
      )
    )
  );

CREATE POLICY "cargo_photos: carrier insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'cargo_photos' AND auth.uid() IS NOT NULL
  );

-- pod_photos: parties read; carrier insert
CREATE POLICY "pod_photos: parties read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'pod_photos' AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
      )
    )
  );

CREATE POLICY "pod_photos: carrier insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'pod_photos' AND auth.uid() IS NOT NULL
  );

-- invoices: parties read; shipper insert
CREATE POLICY "invoices: parties read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'invoices' AND (
      public.is_admin() OR EXISTS (
        SELECT 1 FROM public.shipments s
        WHERE s.id::text = (storage.foldername(name))[1]
          AND (s.shipper_id = auth.uid() OR s.carrier_id = auth.uid())
      )
    )
  );

CREATE POLICY "invoices: shipper insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'invoices' AND auth.uid() IS NOT NULL
  );

-- carrier_docs: owner read/insert; admin read
CREATE POLICY "carrier_docs: owner read"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'carrier_docs' AND (
      public.is_admin() OR auth.uid()::text = (storage.foldername(name))[1]
    )
  );

CREATE POLICY "carrier_docs: owner insert"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'carrier_docs' AND auth.uid()::text = (storage.foldername(name))[1]
  );
