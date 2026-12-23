// Cartão de fidelidade no Google Wallet.
//
// POST { action: "save", restaurant_id }  →  { ok, url }   (link "Adicionar ao Google Wallet")
// POST { action: "sync", restaurant_id }  →  { ok, synced } (cliente: atualiza os cartões já salvos na marca)
// POST { action: "sync_card", restaurant_id, card } →  { ok, synced } (caixa: atualiza o cliente do cartão lido)
//
// Segredos (supabase secrets set, nunca no app): GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SA_JSON.
// Sem eles a função responde 503 e o app esconde o botão.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { accessToken, signRs256 } from "../_shared/googleJwt.ts";
import { buildLoyaltyClass, buildLoyaltyObject, objectId, parseWalletInput, saveJwtClaims, walletGoal, type WalletStore } from "../_shared/walletRules.ts";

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
    const callerId = auth?.user?.id;
    if (!callerId) return json({ ok: false, message: "Faça login." }, 401);

    const input = parseWalletInput(await req.json().catch(() => null));
    if ("error" in input) return json({ ok: false, message: input.error }, 400);

    const { data: store } = await admin.from("restaurants")
      .select("id, slug, name, logo_url, brand_id, is_active").eq("id", input.restaurantId).maybeSingle();
    if (!store || !store.is_active) return json({ ok: false, message: "Loja não encontrada." }, 404);

    let customerId = callerId;
    if (input.action === "sync_card") {
      // o banco confere se quem chama é o caixa e se o cartão é da marca dele
      const { data: look } = await asUser.rpc("lookup_wallet_card", { p_text: input.cardCode });
      if (!look?.ok) return json({ ok: false, message: "Sem permissão." }, 403);
      const { data: owner } = await admin.from("wallet_passes").select("customer_id, restaurants(brand_id)")
        .eq("card_code", input.cardCode).maybeSingle();
      const brand = (owner?.restaurants as unknown as { brand_id: string } | null)?.brand_id;
      if (!owner || brand !== store.brand_id) return json({ ok: false, message: "Cartão não encontrado." }, 404);
      customerId = owner.customer_id as string;
    }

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

    const sa = JSON.parse(saRaw) as { client_email: string; private_key: string };
    const objFor = (st: WalletStore, cardCode: string | null) =>
      buildLoyaltyObject({ issuer, customerId, store: st, balance, goal, nextRewardName: next?.name ?? null, appUrl, cardCode });

    // save: registra o cartão (o banco cria o card_code na primeira vez e o mantém depois)
    if (input.action === "save") {
      const { data: pass, error } = await admin.from("wallet_passes").upsert(
        { customer_id: customerId, restaurant_id: store.id, provider: "google", object_id: objectId(issuer, customerId, store.id) },
        { onConflict: "customer_id,restaurant_id,provider" }).select("card_code").single();
      if (error) throw error;
      const cls = buildLoyaltyClass({ issuer, store, appUrl });
      const jwt = await signRs256(saveJwtClaims(sa.client_email, appUrl, cls, objFor(store, pass.card_code), Math.floor(Date.now() / 1000)), sa.private_key);
      return json({ ok: true, url: `https://pay.google.com/gp/v/save/${jwt}` });
    }

    // sync: o saldo é da marca, então atualiza todos os cartões do cliente nela (um por unidade)
    const { data: passes, error: pErr } = await admin.from("wallet_passes")
      .select("card_code, restaurants!inner(id, slug, name, logo_url, brand_id)")
      .eq("customer_id", customerId).eq("provider", "google").eq("restaurants.brand_id", store.brand_id);
    if (pErr) throw pErr;
    if (!passes?.length) return json({ ok: true, synced: false });
    const token = await accessToken(sa);
    const done = await Promise.all(passes.map(async (p) => {
      const obj = objFor(p.restaurants as unknown as WalletStore, p.card_code as string);
      const r = await fetch(`${API}/loyaltyObject/${encodeURIComponent(obj.id)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ loyaltyPoints: obj.loyaltyPoints, textModulesData: obj.textModulesData, barcode: obj.barcode }),
      });
      await r.body?.cancel();
      return r.ok;
    }));
    // 404: o cliente ainda não confirmou no Google; não é erro para o app
    return json({ ok: true, synced: done.some(Boolean) });
  } catch (e) {
    console.error("wallet-google", e instanceof Error ? e.message : "erro");
    return json({ ok: false, message: "Não foi possível falar com o Google Wallet." }, 502);
  }
});
