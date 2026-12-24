import { reportError } from "../_shared/monitor.ts";
// Envia um push (Web Push) para um cliente e registra o aviso em `notifications` (aba Avisos).
//
// POST { customer_id, restaurant_id, title?, body?, url? }  →  { sent, removed, skipped? }
//
// POST { action: "key" }  →  { public_key }: chave pública de push, para qualquer conta logada.
//
// Quem pode chamar:
//  - o próprio cliente, só para avisar a si mesmo de prêmio liberado: o servidor confere
//    o saldo e monta título, texto e link (o que vier do app é ignorado);
//  - o restaurante (ou outra unidade da mesma marca), para clientes que já têm saldo na marca.
// Limite: 1 push por cliente por restaurante por dia (no fuso da loja).
// Segredos: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (supabase secrets set).
// SUPABASE_SERVICE_ROLE_KEY é fornecida pelo próprio Supabase às funções; nunca vai para o app.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { deliverAll, sendPush, type VapidKeys } from "../_shared/webpush.ts";
import { alreadySentToday, canRestaurantMessage, clean, publicPushKey, safePath } from "../_shared/pushRules.ts";

type Body = { action?: string; customer_id?: string; restaurant_id?: string; title?: string; body?: string; url?: string };


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, message: "Use POST." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: auth } = await asUser.auth.getUser();
    const caller = auth?.user?.id;
    if (!caller) return json({ ok: false, message: "Faça login." }, 401);

    const b = (await req.json()) as Body;
    // o app pede a chave pública aqui: assim ela sempre combina com a privada dos secrets
    if (b.action === "key") return json({ ok: true, public_key: publicPushKey(Deno.env.get("VAPID_PUBLIC_KEY")) });
    const customerId = clean(b.customer_id, 64);
    const restaurantId = clean(b.restaurant_id, 64);
    if (!customerId || !restaurantId) return json({ ok: false, message: "Informe customer_id e restaurant_id." }, 400);

    const { data: rest } = await admin.from("restaurants").select("id, name, slug, brand_id, timezone, is_active").eq("id", restaurantId).maybeSingle();
    if (!rest || !rest.is_active) return json({ ok: false, message: "Loja não encontrada." }, 404);

    // programa da marca e saldo do cliente nele
    const { data: prog } = await admin.from("loyalty_programs").select("id").eq("brand_id", rest.brand_id).eq("is_default", true).maybeSingle();
    const { data: bal } = prog
      ? await admin.from("stamp_balances").select("balance").eq("customer_id", customerId).eq("program_id", prog.id).maybeSingle()
      : { data: null };

    let title: string;
    let text: string;
    let link: string;

    if (caller === customerId) {
      // cliente: só aviso de prêmio liberado, conferido aqui
      if (!prog || !bal) return json({ ok: false, message: "Sem selos nesta loja." }, 403);
      const { data: rw } = await admin.from("rewards").select("name, stamps_cost, stock")
        .eq("program_id", prog.id).eq("is_active", true).lte("stamps_cost", bal.balance).order("stamps_cost", { ascending: false });
      const ready = (rw ?? []).filter((r) => r.stock === null || r.stock > 0);
      if (ready.length === 0) return json({ ok: false, message: "Nenhum prêmio disponível." }, 403);
      title = `Prêmio liberado em ${rest.name}!`;
      text = ready.length === 1 ? `Você já pode resgatar: ${ready[0].name}.` : `Você já pode resgatar ${ready.length} prêmios.`;
      link = `/app/loja/${rest.slug}`;
    } else {
      // restaurante: precisa ser da mesma marca e o cliente precisa ter saldo na marca
      const { data: myRid } = await asUser.rpc("my_restaurant_id");
      if (!myRid) return json({ ok: false, message: "Sem permissão." }, 403);
      const { data: mine } = await admin.from("restaurants").select("brand_id").eq("id", myRid).maybeSingle();
      if (!mine || mine.brand_id !== rest.brand_id) return json({ ok: false, message: "Sem permissão." }, 403);
      // push escrito pela loja é recurso do plano Pro (ou do teste grátis)
      const { data: pro } = await admin.rpc("restaurant_can", { p_rid: myRid, p_feature: "pro" });
      if (!pro) return json({ ok: false, message: "Push para clientes faz parte do plano Pro. Veja em Plano." }, 402);
      if (!bal) return json({ ok: false, message: "Este cliente não participa do seu programa." }, 403);
      const { data: prof } = await admin.from("profiles").select("marketing_opt_in").eq("id", customerId).maybeSingle();
      if (!canRestaurantMessage({ optIn: prof?.marketing_opt_in, hasBalance: true })) {
        return json({ ok: false, message: "Este cliente não aceitou receber mensagens." }, 403);
      }
      title = clean(b.title, 80);
      text = clean(b.body, 240);
      if (title.length < 2 || text.length < 2) return json({ ok: false, message: "Informe título e mensagem." }, 400);
      link = safePath(b.url);
    }

    // limite diário (no fuso da loja): olha os avisos das últimas 48 h
    const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const { data: recent } = await admin.from("notifications").select("created_at")
      .eq("customer_id", customerId).eq("restaurant_id", restaurantId).gte("created_at", since);
    if (alreadySentToday((recent ?? []).map((n) => n.created_at), new Date(), rest.timezone || "America/Sao_Paulo")) {
      return json({ ok: true, sent: 0, removed: 0, skipped: "daily_limit" });
    }

    // o aviso no app sai sempre; o push depende das chaves VAPID e de o cliente ter aceitado
    const { error: nErr } = await admin.from("notifications").insert({ customer_id: customerId, restaurant_id: restaurantId, title, body: text });
    if (nErr) throw nErr;

    const keys: VapidKeys = { publicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "", privateKey: Deno.env.get("VAPID_PRIVATE_KEY") ?? "" };
    const subject = Deno.env.get("VAPID_SUBJECT") ?? "";
    if (!keys.publicKey || !keys.privateKey || !subject) {
      return json({ ok: true, sent: 0, removed: 0, skipped: "vapid_not_configured" });
    }

    const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("customer_id", customerId);
    const payload = { title, body: text, url: link, tag: `stamply-${restaurantId}` };
    const res = await deliverAll(subs ?? [], (s) => sendPush(s, payload, keys, subject));

    if (res.removed.length) await admin.from("push_subscriptions").delete().in("id", res.removed);
    if (res.sentIds.length) await admin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).in("id", res.sentIds);

    return json({ ok: true, sent: res.sent, removed: res.removed.length, failed: res.failed });
  } catch (e) {
    console.error("send-push", e);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "send-push", e);
    return json({ ok: false, message: "Não foi possível enviar o aviso agora." }, 500);
  }
});
