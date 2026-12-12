// Cartão de fidelidade no Google Wallet.
//
// POST { action: "save", restaurant_id }  →  { ok, url }   (link "Adicionar ao Google Wallet")
// POST { action: "sync", restaurant_id }  →  { ok, synced } (atualiza selos do cartão já salvo)
//
// Segredos (supabase secrets set, nunca no app): GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SA_JSON.
// Sem eles a função responde 503 e o app esconde o botão.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { accessToken, signRs256 } from "../_shared/googleJwt.ts";
import { buildLoyaltyClass, buildLoyaltyObject, objectId, parseWalletInput, saveJwtClaims, walletGoal } from "../_shared/walletRules.ts";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, message: "Use POST." }, 405);

  const issuer = Deno.env.get("GOOGLE_WALLET_ISSUER_ID");
  const saRaw = Deno.env.get("GOOGLE_WALLET_SA_JSON");
  if (!issuer || !saRaw) return json({ ok: false, error: "wallet_indisponivel" }, 503);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: auth } = await asUser.auth.getUser();
    const customerId = auth?.user?.id;
    if (!customerId) return json({ ok: false, message: "Faça login." }, 401);

    const input = parseWalletInput(await req.json().catch(() => null));
    if ("error" in input) return json({ ok: false, message: input.error }, 400);

    const { data: store } = await admin.from("restaurants")
      .select("id, slug, name, logo_url, brand_id, is_active").eq("id", input.restaurantId).maybeSingle();
    if (!store || !store.is_active) return json({ ok: false, message: "Loja não encontrada." }, 404);

    const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
    const { data: prog } = await admin.from("loyalty_programs").select("id, stamps_required")
      .eq("brand_id", store.brand_id).eq("is_default", true).maybeSingle();
    const { data: bal } = prog
      ? await admin.from("stamp_balances").select("balance").eq("customer_id", customerId).eq("program_id", prog.id).maybeSingle()
      : { data: null };
    const { data: rw } = prog
      ? await admin.from("rewards").select("name, stamps_cost, stock").eq("program_id", prog.id).eq("is_active", true)
      : { data: [] };
    const rewards = (rw ?? []).filter((r) => r.stock === null || r.stock > 0);
    const balance = bal?.balance ?? 0;
    const goal = walletGoal(balance, rewards, prog?.stamps_required ?? 10);
    const next = rewards.filter((r) => r.stamps_cost > balance).sort((a, b) => a.stamps_cost - b.stamps_cost)[0]
      ?? rewards.sort((a, b) => b.stamps_cost - a.stamps_cost)[0];

    // save: registra o cartão (o banco cria o card_code na primeira vez e o mantém depois).
    // sync: só se o cliente já salvou o cartão.
    const key = { customer_id: customerId, restaurant_id: store.id, provider: "google" };
    const { data: pass } = input.action === "save"
      ? await admin.from("wallet_passes").upsert({ ...key, object_id: objectId(issuer, customerId, store.id) },
          { onConflict: "customer_id,restaurant_id,provider" }).select("card_code").single()
      : await admin.from("wallet_passes").select("card_code").match(key).maybeSingle();
    if (input.action === "sync" && !pass) return json({ ok: true, synced: false });
    const obj = buildLoyaltyObject({ issuer, customerId, store, balance, goal, nextRewardName: next?.name ?? null, appUrl, cardCode: pass?.card_code ?? null });
    const sa = JSON.parse(saRaw) as { client_email: string; private_key: string };

    if (input.action === "save") {
      const cls = buildLoyaltyClass({ issuer, store, appUrl });
      const jwt = await signRs256(saveJwtClaims(sa.client_email, appUrl, cls, obj, Math.floor(Date.now() / 1000)), sa.private_key);
      return json({ ok: true, url: `https://pay.google.com/gp/v/save/${jwt}` });
    }

    // sync: só se o cliente já salvou o cartão
    const token = await accessToken(sa);
    const r = await fetch(`${API}/loyaltyObject/${encodeURIComponent(obj.id)}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ loyaltyPoints: obj.loyaltyPoints, textModulesData: obj.textModulesData, barcode: obj.barcode }),
    });
    // 404: o cliente ainda não confirmou no Google; não é erro para o app
    return json({ ok: true, synced: r.ok });
  } catch (e) {
    console.error("wallet-google", e instanceof Error ? e.message : "erro");
    return json({ ok: false, message: "Não foi possível falar com o Google Wallet." }, 502);
  }
});
