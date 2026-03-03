// Edge Function: accept_offer
// Validates offer, creates shipment, closes post, updates offer status
// Called by: post author (to_user_id) who wants to accept the carrier's offer

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // 1. Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Missing authorization" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const adminSupabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return json({ error: "Unauthorized" }, 401);
    }

    // 2. Parse body
    const body = await req.json();
    const {
      offer_id,
      pickup_address,
      dropoff_address,
      requires_invoice = false,
      cargo_title,
      cargo_desc,
      weight_kg,
      dimensions_cm,
      declared_value_brl,
    } = body;

    if (!offer_id || !pickup_address || !dropoff_address) {
      return json({ error: "Missing required fields: offer_id, pickup_address, dropoff_address" }, 400);
    }

    // 3. Fetch offer (use admin to bypass RLS for read)
    const { data: offer, error: offerError } = await adminSupabase
      .from("offers")
      .select("*, posts(*)")
      .eq("id", offer_id)
      .single();

    if (offerError || !offer) {
      return json({ error: "Offer not found" }, 404);
    }

    // 4. Validate caller is the post author (to_user_id)
    if (offer.to_user_id !== user.id) {
      return json({ error: "Only the post author can accept this offer" }, 403);
    }

    // 5. Validate offer status
    if (offer.status !== "sent") {
      return json({ error: `Offer is not in 'sent' status (current: ${offer.status})` }, 400);
    }

    // 6. Validate post is still open
    if (offer.posts?.status !== "open") {
      return json({ error: "Post is no longer open" }, 400);
    }

    // 7. Validate carrier is verified
    const { data: carrierProfile } = await adminSupabase
      .from("carrier_profiles")
      .select("verification_status")
      .eq("user_id", offer.from_user_id)
      .single();

    if (!carrierProfile || carrierProfile.verification_status !== "verified") {
      return json({ error: "Carrier is not verified. Only verified carriers can be accepted." }, 403);
    }

    // 8. Create shipment (use service role to bypass RLS)
    const { data: shipment, error: shipmentError } = await adminSupabase
      .from("shipments")
      .insert({
        post_id: offer.post_id,
        offer_id: offer.id,
        shipper_id: offer.to_user_id,
        carrier_id: offer.from_user_id,
        cargo_title: cargo_title ?? offer.posts?.cargo_title,
        cargo_desc: cargo_desc ?? offer.posts?.cargo_desc,
        weight_kg: weight_kg ?? offer.posts?.weight_kg,
        dimensions_cm: dimensions_cm ?? offer.posts?.dimensions_cm,
        declared_value_brl: declared_value_brl ?? offer.posts?.declared_value_brl,
        requires_invoice,
        pickup_address,
        dropoff_address,
        status: "reserved",
      })
      .select()
      .single();

    if (shipmentError || !shipment) {
      console.error("Shipment insert error:", shipmentError);
      return json({ error: "Failed to create shipment" }, 500);
    }

    // 9. Create initial shipment_event
    await adminSupabase.from("shipment_events").insert({
      shipment_id: shipment.id,
      actor_id: user.id,
      type: "reserved",
      note: "Oferta aceita. Frete reservado.",
    });

    // 10. Update offer status to 'accepted'
    await adminSupabase
      .from("offers")
      .update({ status: "accepted", updated_at: new Date().toISOString() })
      .eq("id", offer_id);

    // 11. Close the post (status = 'closed')
    await adminSupabase
      .from("posts")
      .update({ status: "closed", updated_at: new Date().toISOString() })
      .eq("id", offer.post_id);

    // 12. Create ledger account for carrier if not exists
    await adminSupabase
      .from("ledger_accounts")
      .upsert({ user_id: offer.from_user_id }, { onConflict: "user_id", ignoreDuplicates: true });

    return json({ shipment_id: shipment.id }, 200);
  } catch (err) {
    console.error("accept_offer error:", err);
    return json({ error: "Internal server error" }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
