// Edge Function: confirm_delivery_and_release
// Shipper confirms delivery and releases escrow payment to carrier (minus platform fee)
// Called by: shipper_id

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PLATFORM_FEE_RATE = 0.12; // 12% platform fee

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

        // Only shipper can confirm
        if (shipment.shipper_id !== user.id) {
            return json({ error: "Only the shipper can confirm delivery" }, 403);
        }

        // Shipment must be 'delivered'
        if (shipment.status !== "delivered") {
            return json({ error: `Shipment must be 'delivered' to confirm (current: ${shipment.status})` }, 400);
        }

        // Check for open disputes — block if any dispute is open or under_review
        const { data: openDisputes } = await adminSupabase
            .from("disputes")
            .select("id, status")
            .eq("shipment_id", shipment_id)
            .in("status", ["open", "under_review"]);

        if (openDisputes && openDisputes.length > 0) {
            return json({
                error: "Cannot confirm delivery while there is an open dispute. Wait for admin resolution.",
                dispute_ids: openDisputes.map((d) => d.id),
            }, 409);
        }

        const platformId = Deno.env.get("PLATFORM_USER_ID") ?? "00000000-0000-4000-8000-000000000001";
        const totalAmount = shipment.declared_value_brl ?? 0;
        const feeAmount = Math.round(totalAmount * PLATFORM_FEE_RATE * 100) / 100;
        const releasedAmount = Math.round((totalAmount - feeAmount) * 100) / 100;

        // Create ledger_transactions: escrow_release (to carrier)
        if (releasedAmount > 0) {
            const { error: releaseError } = await adminSupabase
                .from("ledger_transactions")
                .insert({
                    shipment_id: shipment.id,
                    from_user_id: platformId, // from escrow
                    to_user_id: shipment.carrier_id,
                    amount_brl: releasedAmount,
                    type: "escrow_release",
                    note: `Liberação de pagamento: ${(1 - PLATFORM_FEE_RATE) * 100}% do valor declarado`,
                });

            if (releaseError) {
                console.error("Release ledger error:", releaseError);
                return json({ error: "Failed to create release ledger entry" }, 500);
            }

            // Update carrier balance
            const { data: carrierAccount } = await adminSupabase
                .from("ledger_accounts")
                .select("balance_brl")
                .eq("user_id", shipment.carrier_id)
                .single();

            await adminSupabase
                .from("ledger_accounts")
                .upsert({
                    user_id: shipment.carrier_id,
                    balance_brl: (carrierAccount?.balance_brl ?? 0) + releasedAmount,
                    updated_at: new Date().toISOString(),
                }, { onConflict: "user_id" });
        }

        // Create ledger_transactions: fee (to platform)
        if (feeAmount > 0) {
            await adminSupabase
                .from("ledger_transactions")
                .insert({
                    shipment_id: shipment.id,
                    from_user_id: platformId,
                    to_user_id: platformId, // stays with platform
                    amount_brl: feeAmount,
                    type: "fee",
                    note: `Taxa da plataforma: ${PLATFORM_FEE_RATE * 100}%`,
                });
        }

        // Update shipment status to 'confirmed'
        await adminSupabase
            .from("shipments")
            .update({ status: "confirmed", updated_at: new Date().toISOString() })
            .eq("id", shipment_id);

        // Create shipment event
        await adminSupabase.from("shipment_events").insert({
            shipment_id: shipment.id,
            actor_id: user.id,
            type: "confirmed",
            note: `Entrega confirmada pelo embarcador. Pagamento liberado: R$ ${releasedAmount.toFixed(2)} (taxa: R$ ${feeAmount.toFixed(2)})`,
        });

        return json({
            ok: true,
            released_amount: releasedAmount,
            fee_amount: feeAmount,
            total_amount: totalAmount,
            fee_rate: PLATFORM_FEE_RATE,
        });
    } catch (err) {
        console.error("confirm_delivery_and_release error:", err);
        return json({ error: "Internal server error" }, 500);
    }
});

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}
