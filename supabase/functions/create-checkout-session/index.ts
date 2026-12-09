/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PLAN_PRICES: Record<string, string | undefined> = {
  starter: Deno.env.get("STRIPE_PRICE_STARTER"),
  pro: Deno.env.get("STRIPE_PRICE_PRO"),
  enterprise: Deno.env.get("STRIPE_PRICE_ENTERPRISE"),
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const portalUrl = Deno.env.get("PORTAL_PUBLIC_URL") ?? "http://localhost:5173";

  if (!stripeKey) {
    return Response.json({ error: "STRIPE_SECRET_KEY is not configured" }, { status: 500 });
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const supabase = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { workspace_id, plan } = await req.json();
  const priceId = PLAN_PRICES[String(plan)];
  if (!workspace_id || !priceId) {
    return Response.json({ error: "Invalid workspace_id or plan" }, { status: 400 });
  }

  // Verify caller owns this workspace (RLS enforces owner_id = auth.uid())
  const { data: ws } = await supabase
    .from("workspaces")
    .select("id, name")
    .eq("id", workspace_id)
    .maybeSingle();
  if (!ws) {
    return Response.json({ error: "Workspace not found or access denied" }, { status: 403 });
  }

  const body = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price]": priceId,
    "line_items[0][quantity]": "1",
    success_url: `${portalUrl}/?billing=success`,
    cancel_url: `${portalUrl}/?billing=canceled`,
    customer_email: userData.user.email ?? "",
    "metadata[workspace_id]": workspace_id,
    "metadata[plan]": String(plan),
  });

  const stripeResp = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const session = await stripeResp.json();
  if (!stripeResp.ok) {
    return Response.json({ error: session.error?.message || "Stripe error" }, { status: 502 });
  }

  return Response.json({ url: session.url, session_id: session.id });
});
