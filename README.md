# FreteSeguro MVP — Setup & Deploy Guide

## Prerequisites
- Node.js 20+
- A Supabase account (free tier works)
- Supabase CLI (optional, for Edge Function deploy)

---

## Step 1 — Supabase Project Setup

1. Go to [supabase.com](https://supabase.com) → **New project**
2. Note your **Project URL** and **anon key** from _Settings → API_

---

## Step 2 — Run SQL Migrations

In the Supabase Dashboard → **SQL Editor**, run each file **in order**:

```
supabase/migrations/001_schema.sql   ← Tables + triggers
supabase/migrations/002_indexes.sql  ← Performance indexes
supabase/migrations/003_rls.sql      ← RLS policies + views
supabase/migrations/004_seed.sql     ← Storage buckets + policies
```

> **Note:** `004_seed.sql` requires the `storage` schema to be available (it is by default in Supabase).

---

## Step 3 — Create Admin User

1. Supabase Dashboard → **Auth → Users → Invite user** with `admin@yourdomain.com`
2. Copy the user UUID, then run:
```sql
UPDATE public.profiles SET role = 'admin' WHERE id = '<your-admin-uuid>';
```

---

## Step 4 — Frontend Configuration

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

```env
VITE_SUPABASE_URL=https://yourproject.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_PLATFORM_USER_ID=00000000-0000-4000-8000-000000000001
```

---

## Step 5 — Deploy Edge Functions

Install [Supabase CLI](https://supabase.com/docs/guides/cli), then:

```bash
supabase login
supabase link --project-ref your-project-ref
supabase functions deploy accept_offer
supabase functions deploy escrow_hold
supabase functions deploy generate_otp
supabase functions deploy deliver_with_pod
supabase functions deploy confirm_delivery_and_release
```

Set the `PLATFORM_USER_ID` secret (used in Edge Functions):
```bash
supabase secrets set PLATFORM_USER_ID=00000000-0000-4000-8000-000000000001
```

---

## Step 6 — Run Frontend

```bash
npm install   # if not done yet
npm run dev   # starts at http://localhost:5173
```

---

## Architecture Overview

```
Frontend (React+Vite+TS)
    ↓ Supabase JS client
Supabase Auth         ← email+password sign in/up
Supabase Postgres     ← 11 tables, RLS on all, 2 views
Supabase Storage      ← 4 private buckets
Supabase Edge Fns     ← 5 Deno functions (service role)
```

## Complete User Flow

```
1. Shipper registers → creates cargo post
2. Carrier registers → fills vehicle info (pending verification)
3. Admin verifies carrier → status becomes 'verified'
4. Carrier browses feed → sends offer on cargo post
5. Shipper receives offer → accepts → enters full addresses
   → accept_offer Edge Fn creates shipment + closes post
6. Shipper clicks "Pagar" → escrow_hold Edge Fn
   → Carrier now sees pickup/dropoff address
7. Shipper calls generate_otp → shares 6-digit code with receiver
8. Carrier picks up → marks pickup_done, in_transit
9. Carrier delivers → enter OTP + photo → deliver_with_pod validates
10. Shipper confirms → confirm_delivery_and_release → carrier gets 88%, platform 12%
11. Both can leave reviews after status = confirmed
```

## Security Highlights

- **RLS** on all 11 tables — no client can access other users' data
- **Sensitive data** (phone, address) only revealed post-payment
- **Carrier verification** enforced server-side in `accept_offer`
- **OTP** stored as bcrypt hash — never plaintext in DB
- **Escrow** blocks payment release if open dispute exists
- **Declared value** capped at R$1,000 in both UI and DB constraint
