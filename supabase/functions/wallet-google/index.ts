// Cartão de fidelidade no Google Wallet.
//
// POST { action: "save", restaurant_id }  →  { ok, url }   (link "Adicionar ao Google Wallet")
// POST { action: "sync", restaurant_id }  →  { ok, synced } (cliente: atualiza os cartões já salvos na marca)
// POST { action: "sync_card", restaurant_id, card } →  { ok, synced } (caixa: atualiza o cliente do cartão lido)
// POST { action: "resync_all", apply? }  →  { ok, passes, … } (administrador da plataforma: troca o QR dos passes já emitidos;
//                                            sem apply: true só conta)
//
// Segredos (supabase secrets set, nunca no app): GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SA_JSON.
// Sem eles a função responde 503 e o app esconde o botão.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { accessToken, signRs256 } from "../_shared/googleJwt.ts";
import { buildLoyaltyClass, buildLoyaltyObject, objectId, parseWalletInput, saveJwtClaims, walletGoal, type WalletStore } from "../_shared/walletRules.ts";
import { patchAll, summary, type PatchResult } from "../_shared/walletSync.ts";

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

    const appUrl = Deno.env.get("PUBLIC_APP_URL") ?? "https://stamply.app";
    const sa = JSON.parse(saRaw) as { client_email: string; private_key: string };

    // cartela, saldo e próximo prêmio do cliente na marca → objeto do passe
    type Card = { token: string; short_code: string };
    const objectsFor = async (customerId: string, brandId: string) => {
      const { data: prog, error } = await admin.from("loyalty_programs").select("id, stamps_required")
        .eq("brand_id", brandId).eq("is_default", true).maybeSingle();
      if (error) throw error;
      const [bal, rw] = prog
        ? await Promise.all([
          admin.from("stamp_balances").select("balance").eq("customer_id", customerId).eq("program_id", prog.id).maybeSingle(),
          admin.from("rewards").select("name, stamps_cost, stock").eq("program_id", prog.id).eq("is_active", true),
        ])
        : [{ data: null, error: null }, { data: [], error: null }];
      if (bal.error || rw.error) throw bal.error ?? rw.error;
      const rewards = (rw.data ?? []).filter((r) => r.stock === null || r.stock > 0).sort((a, b) => a.stamps_cost - b.stamps_cost);
      const balance = bal.data?.balance ?? 0;
      const next = rewards.find((r) => r.stamps_cost > balance) ?? rewards[rewards.length - 1];
      return (store: WalletStore, card: Card) => buildLoyaltyObject({
        issuer, customerId, store, balance, goal: walletGoal(prog?.stamps_required), nextRewardName: next?.name ?? null, card,
      });
    };
    // o banco cria o código na primeira vez e devolve sempre o que vale hoje
    const cardOf = async (customerId: string, storeId: string): Promise<Card> => {
      const { data, error } = await admin.rpc("ensure_customer_card", { p_customer: customerId, p_restaurant: storeId }).single();
      if (error) throw error;
      return data as Card;
    };
    // o saldo é da marca, então o cliente pode ter um passe por unidade
    const objectsOf = async (customerId: string, brandId: string) => {
      const { data: passes, error } = await admin.from("wallet_passes")
        .select("restaurants!inner(id, slug, name, logo_url, brand_id)")
        .eq("customer_id", customerId).eq("provider", "google").eq("restaurants.brand_id", brandId);
      if (error) throw error;
      if (!passes?.length) return [];
      const objFor = await objectsFor(customerId, brandId);
      return Promise.all(passes.map(async (p) => {
        const st = p.restaurants as unknown as WalletStore;
        return objFor(st, await cardOf(customerId, st.id));
      }));
    };

    // administrador da plataforma: troca o QR de todos os passes já emitidos (sem apply, só conta)
    if (input.action === "resync_all") {
      const { data: isAdmin } = await asUser.rpc("is_platform_admin");
      if (isAdmin !== true) return json({ ok: false, message: "Sem permissão." }, 403);
      const pairs = new Map<string, [string, string]>();
      let total = 0;
      for (let from = 0; ; from += 1000) {
        const { data, error } = await admin.from("wallet_passes").select("customer_id, restaurants!inner(brand_id)")
          .eq("provider", "google").order("customer_id").order("restaurant_id").range(from, from + 999);
        if (error) throw error;
        for (const p of data ?? []) {
          const brand = (p.restaurants as unknown as { brand_id: string }).brand_id;
          pairs.set(`${p.customer_id}:${brand}`, [p.customer_id as string, brand]);
          total++;
        }
        if ((data?.length ?? 0) < 1000) break;
      }
      if (!input.apply) return json({ ok: true, applied: false, passes: total });
      const token = await accessToken(sa);
      const results: PatchResult[] = [];
      for (const [customerId, brand] of pairs.values()) results.push(...await patchAll(fetch, token, await objectsOf(customerId, brand)));
      return json({ ok: true, applied: true, passes: total, ...summary(results), failures: results.filter((r) => r.result === "failed") });
    }

    const { data: store } = await admin.from("restaurants")
      .select("id, slug, name, logo_url, brand_id, is_active").eq("id", input.restaurantId).maybeSingle();
    if (!store || !store.is_active) return json({ ok: false, message: "Loja não encontrada." }, 404);

    let customerId = callerId;
    if (input.action === "sync_card") {
      // o banco confere se quem chama é o caixa e se o cartão é da marca dele
      const { data: look } = await asUser.rpc("lookup_wallet_card", { p_text: input.cardCode });
      if (!look?.ok) return json({ ok: false, message: "Sem permissão." }, 403);
      const { data: owner } = await admin.rpc("find_customer_card", { p_text: input.cardCode }).maybeSingle();
      if (!owner) return json({ ok: false, message: "Cartão não encontrado." }, 404);
      const { data: from } = await admin.from("restaurants").select("brand_id").eq("id", (owner as { restaurant_id: string }).restaurant_id).maybeSingle();
      if (from?.brand_id !== store.brand_id) return json({ ok: false, message: "Cartão não encontrado." }, 404);
      customerId = (owner as { customer_id: string }).customer_id;
    }

    // save: registra o cartão e devolve o link do Google
    if (input.action === "save") {
      const { error } = await admin.from("wallet_passes").upsert(
        { customer_id: customerId, restaurant_id: store.id, provider: "google", object_id: objectId(issuer, customerId, store.id) },
        { onConflict: "customer_id,restaurant_id,provider" });
      if (error) throw error;
      const obj = (await objectsFor(customerId, store.brand_id))(store, await cardOf(customerId, store.id));
      const cls = buildLoyaltyClass({ issuer, store, appUrl });
      const jwt = await signRs256(saveJwtClaims(sa.client_email, appUrl, cls, obj, Math.floor(Date.now() / 1000)), sa.private_key);
      return json({ ok: true, url: `https://pay.google.com/gp/v/save/${jwt}` });
    }

    const objs = await objectsOf(customerId, store.brand_id);
    if (!objs.length) return json({ ok: true, synced: false, failed: 0 });
    const results = await patchAll(fetch, await accessToken(sa), objs);
    const s = summary(results);
    if (s.failed) console.error("wallet-google patch", results.filter((r) => r.result === "failed").map((r) => r.status).join(","));
    // missing (404): o cliente ainda não confirmou no Google; não é erro para o app
    return json({ ok: true, synced: s.updated > 0, failed: s.failed });
  } catch (e) {
    console.error("wallet-google", e instanceof Error ? e.message : "erro");
    return json({ ok: false, message: "Não foi possível falar com o Google Wallet." }, 502);
  }
});
