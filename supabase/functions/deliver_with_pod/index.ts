// Edge Function: deliver_with_pod
// Carrier submits proof of delivery: photo URL + OTP code (validated against hash)
// Called by: carrier_id

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as bcrypt from "https://deno.land/x/bcrypt@v0.4.1/mod.ts";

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

        const body = await req.json();
        const { shipment_id, receiver_name, receiver_doc, delivered_photo_url, otp_code } = body;

        if (!shipment_id || !receiver_name || !delivered_photo_url || !otp_code) {
            return json({ error: "Missing required fields: shipment_id, receiver_name, delivered_photo_url, otp_code" }, 400);
        }

        // Fetch shipment
        const { data: shipment, error: shipmentError } = await adminSupabase
            .from("shipments")
            .select("*")
            .eq("id", shipment_id)
            .single();

        if (shipmentError || !shipment) return json({ error: "Shipment not found" }, 404);

        // Only carrier can mark as delivered
        if (shipment.carrier_id !== user.id) {
            return json({ error: "Only the carrier can submit proof of delivery" }, 403);
        }

        // Shipment must be in transit or pickup done
        const validStatuses = ["pickup_done", "in_transit"];
        if (!validStatuses.includes(shipment.status)) {
            return json({
                error: `Shipment must be in one of: ${validStatuses.join(", ")} to submit delivery (current: ${shipment.status})`,
            }, 400);
        }

        // Fetch stored OTP hash from pod table
        const { data: podRow, error: podError } = await adminSupabase
            .from("pod")
            .select("otp_hash")
            .eq("shipment_id", shipment_id)
            .single();

        if (podError || !podRow) {
            return json({ error: "OTP not found. Shipper must generate OTP first via generate_otp." }, 404);
        }

        if (!podRow.otp_hash || podRow.otp_hash === "pending") {
            return json({ error: "OTP not yet generated. Shipper must call generate_otp first." }, 400);
        }

        // Validate OTP
        const isValid = await bcrypt.compare(otp_code.toString(), podRow.otp_hash);
        if (!isValid) {
            return json({ error: "Invalid OTP code. Verification failed." }, 400);
        }

        // Update pod with full delivery proof
        const { error: podUpdateError } = await adminSupabase
            .from("pod")
            .update({
                delivered_photo_url,
                receiver_name,
                receiver_doc: receiver_doc ?? null,
                delivered_at: new Date().toISOString(),
            })
            .eq("shipment_id", shipment_id);

        if (podUpdateError) {
            console.error("Pod update error:", podUpdateError);
            return json({ error: "Failed to save proof of delivery" }, 500);
        }

        // Update shipment status to 'delivered'
        await adminSupabase
            .from("shipments")
            .update({ status: "delivered", updated_at: new Date().toISOString() })
            .eq("id", shipment_id);

        // Create shipment event
        await adminSupabase.from("shipment_events").insert({
            shipment_id: shipment.id,
            actor_id: user.id,
            type: "delivered",
            note: `Entregue para: ${receiver_name}. OTP validado com sucesso.`,
            photo_url: delivered_photo_url,
        });

        return json({ ok: true, message: "Entrega confirmada com sucesso! Aguardando confirmação do embarcador." });
    } catch (err) {
        console.error("deliver_with_pod error:", err);
        return json({ error: "Internal server error" }, 500);
    }
});

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}
