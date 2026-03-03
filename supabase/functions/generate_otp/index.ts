// Edge Function: generate_otp
// Generates a 6-digit OTP for the shipper, stores bcrypt hash in pod table
// Called by: shipper_id (to share OTP with receiver out-of-band)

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

        const { shipment_id } = await req.json();
        if (!shipment_id) return json({ error: "Missing shipment_id" }, 400);

        // Fetch shipment
        const { data: shipment, error: shipmentError } = await adminSupabase
            .from("shipments")
            .select("*")
            .eq("id", shipment_id)
            .single();

        if (shipmentError || !shipment) return json({ error: "Shipment not found" }, 404);

        // Only shipper can generate OTP
        if (shipment.shipper_id !== user.id) {
            return json({ error: "Only the shipper can generate the delivery OTP" }, 403);
        }

        // Shipment must be at least 'paid' to generate OTP
        const validStatuses = ["paid", "pickup_done", "in_transit"];
        if (!validStatuses.includes(shipment.status)) {
            return json({
                error: `Shipment must be in one of: ${validStatuses.join(", ")} to generate OTP (current: ${shipment.status})`,
            }, 400);
        }

        // Generate cryptographically secure 6-digit OTP
        const otp = Math.floor(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000).toString();

        // Hash OTP with bcrypt (cost 10)
        const otpHash = await bcrypt.hash(otp);

        // Upsert preliminary pod row with hash (will be completed by deliver_with_pod)
        const { error: podError } = await adminSupabase
            .from("pod")
            .upsert({
                shipment_id: shipment.id,
                otp_hash: otpHash,
                // These get filled by deliver_with_pod
                delivered_photo_url: "pending",
                receiver_name: "pending",
                delivered_at: new Date().toISOString(),
            }, { onConflict: "shipment_id" });

        if (podError) {
            console.error("Pod upsert error:", podError);
            return json({ error: "Failed to store OTP" }, 500);
        }

        // Return OTP plaintext ONLY to the shipper (never stored in DB)
        return json({ otp, message: "Compartilhe este código com o destinatário. Ele é válido até a entrega." });
    } catch (err) {
        console.error("generate_otp error:", err);
        return json({ error: "Internal server error" }, 500);
    }
});

function json(data: unknown, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
}
