// Edge Function: escrow_hold
// Simulates payment by creating a ledger hold entry
// Called by: shipper_id once they want to "pay" and lock in the carrier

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
        const authHeader = req.headers.get("Authorization");
        if (!authHeader) return json({ error: "Missing authorization" }, 401);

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
        if (userError || !user) return json({ error: "Unauthorized" }, 401);

        const { shipment_id } = await req.json();
        if (!shipment_id) return json({ error: "Missing shipment_id" }, 400);

        // Fetch shipment
        const { data: shipment, error: shipmentError } = await adminSupabase
            .from("shipments")
            .select("*")
            .eq("id", shipment_id)
            .single();

        if (shipmentError || !shipment) return json({ error: "Shipment not found" }, 404);

        // Validate caller is shipper
        if (shipment.shipper_id !== user.id) {
            return json({ error: "Only the shipper can initiate payment" }, 403);
        }

        // Validate status
        if (shipment.status !== "reserved") {
            return json({ error: `Shipment must be in 'reserved' status to pay (current: ${shipment.status})` }, 400);
        }

        const amount = shipment.declared_value_brl ?? 0;
        const platformId = Deno.env.get("PLATFORM_USER_ID") ?? "00000000-0000-4000-8000-000000000001";

        // Create ledger hold transaction (simulated escrow)
        const { error: ledgerError } = await adminSupabase
            .from("ledger_transactions")
            .insert({
                shipment_id: shipment.id,
                from_user_id: user.id,
                to_user_id: platformId, // escrow virtual = platform
                amount_brl: amount > 0 ? amount : 1, // minimum 1 for ledger entry
                type: "escrow_hold",
                note: `Escrow hold para frete ${shipment_id}`,
            });

        if (ledgerError) {
            console.error("Ledger error:", ledgerError);
            return json({ error: "Failed to create ledger entry" }, 500);
        }

        // Update shipment status to 'paid'
        await adminSupabase
            .from("shipments")
            .update({ status: "paid", updated_at: new Date().toISOString() })
            .eq("id", shipment_id);

        // Create shipment event
        await adminSupabase.from("shipment_events").insert({
            shipment_id: shipment.id,
            actor_id: user.id,
            type: "paid",
            note: `Pagamento em escrow confirmado. Valor: R$ ${amount.toFixed(2)}`,
        });

        return json({ ok: true, held_amount: amount });
    } catch (err) {
        console.error("escrow_hold error:", err);
        return json({ error: "Internal server error" }, 500);
    }
});

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}
