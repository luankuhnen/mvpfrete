-- ============================================================
-- FIX SCRIPT — Rode no SQL Editor do Supabase
-- Corrige triggers de autenticação (banco já existente)
-- ============================================================

-- 1. Recriar handle_new_user para salvar role + full_name do signup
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

-- 2. Recriar o trigger (caso não exista ou esteja quebrado)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Recriar handle_new_profile para criar ledger_account automaticamente
CREATE OR REPLACE FUNCTION public.handle_new_profile()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.ledger_accounts (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- 4. Recriar o trigger da ledger
DROP TRIGGER IF EXISTS on_profile_created ON public.profiles;
CREATE TRIGGER on_profile_created
  AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_profile();

-- 5. Criar ledger accounts para usuários que já existem sem conta
INSERT INTO public.ledger_accounts (user_id)
SELECT id FROM public.profiles
WHERE id NOT IN (SELECT user_id FROM public.ledger_accounts)
ON CONFLICT DO NOTHING;

-- Verificar resultado
SELECT 
  'Trigger auth' AS item,
  COUNT(*)::text AS quantidade
FROM information_schema.triggers 
WHERE trigger_name = 'on_auth_user_created'
UNION ALL
SELECT 
  'Trigger profile',
  COUNT(*)::text
FROM information_schema.triggers 
WHERE trigger_name = 'on_profile_created'
UNION ALL
SELECT 
  'Profiles',
  COUNT(*)::text
FROM public.profiles
UNION ALL
SELECT 
  'Ledger accounts',
  COUNT(*)::text
FROM public.ledger_accounts;
