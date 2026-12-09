/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PLAN_LIMITS: Record<
  string,
  {
    monthly_call_limit: number;
    max_tokens: number;
    max_workspaces: number;
    allow_production: boolean;
    allow_draft_writes: boolean;
    allow_customization: boolean;
  }
> = {
  starter: {
    monthly_call_limit: 3000,
    max_tokens: 5,
    max_workspaces: 2,
    allow_production: true,
    allow_draft_writes: false,
    allow_customization: false,
  },
  pro: {
    monthly_call_limit: 15000,
    max_tokens: 20,
    max_workspaces: 3,
    allow_production: true,
    allow_draft_writes: true,
    allow_customization: true,
  },
  enterprise: {
    monthly_call_limit: 0,
    max_tokens: 999,
    max_workspaces: 999,
    allow_production: true,
    allow_draft_writes: true,
    allow_customization: true,
  },
};

async function verifyStripeSignature(
  payload: string,
  sigHeader: string,
  secret: string,
  toleranceSec = 300,
): Promise<boolean> {
  const parts = Object.fromEntries(
    sigHeader.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k?.trim(), v?.trim()];
    }),
  );
  const timestamp = Number(parts.t);
  const signature = parts.v1;
  if (!timestamp || !signature) return false;
  if (Math.abs(Date.now() / 1000 - timestamp) > toleranceSec) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${payload}`),
  );
  const expected = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";
  const sigHeader = req.headers.get("stripe-signature") ?? "";
  const rawBody = await req.text();

  if (!webhookSecret || !(await verifyStripeSignature(rawBody, sigHeader, webhookSecret))) {
    return Response.json({ error: "Invalid Stripe signature" }, { status: 401 });
  }

  const event = JSON.parse(rawBody);
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  );

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    const workspaceId = session.metadata?.workspace_id;
    const plan = session.metadata?.plan || "starter";
    const limits = PLAN_LIMITS[plan] || PLAN_LIMITS.starter;
    if (workspaceId) {
      await supabase
        .from("subscriptions")
        .update({
          plan,
          status: "active",
          billing_provider: "stripe",
          stripe_customer_id: session.customer,
          stripe_subscription_id: session.subscription,
          ...limits,
        })
        .eq("workspace_id", workspaceId);
    }
  } else if (event.type === "invoice.payment_failed") {
    const subId = event.data.object?.subscription;
    if (subId) {
      await supabase
        .from("subscriptions")
        .update({ status: "past_due" })
        .eq("stripe_subscription_id", subId);
    }
  } else if (event.type === "customer.subscription.deleted") {
    const subId = event.data.object?.id;
    if (subId) {
      await supabase
        .from("subscriptions")
        .update({
          status: "canceled",
          allow_production: false,
          allow_draft_writes: false,
          allow_customization: false,
        })
        .eq("stripe_subscription_id", subId);
    }
  }

  return Response.json({ received: true });
});
