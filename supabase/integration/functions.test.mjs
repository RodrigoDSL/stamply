// Testes de integração das Edge Functions contra um Supabase local de verdade.
// Precisa de: supabase start && supabase functions serve (rodando em outro terminal).
// Rodar: npm run test:integration   (lê API_URL, ANON_KEY e SERVICE_ROLE_KEY do ambiente;
//        no CI vêm de `supabase status -o env`).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const API = process.env.API_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.ANON_KEY;
const SERVICE = process.env.SERVICE_ROLE_KEY;
if (!ANON || !SERVICE) throw new Error("Defina ANON_KEY e SERVICE_ROLE_KEY (supabase status -o env).");

const admin = createClient(API, SERVICE, { auth: { persistSession: false } });
const run = Date.now().toString(36);
const PASS = "senha-de-teste-123";

/** Cria a conta (pelo gatilho handle_new_user, como no cadastro real) e devolve um cliente logado. */
async function account(name, meta) {
  const email = `${name}-${run}@teste.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASS, email_confirm: true, user_metadata: meta });
  if (error) throw error;
  const c = createClient(API, ANON, { auth: { persistSession: false } });
  const { data: s, error: e2 } = await c.auth.signInWithPassword({ email, password: PASS });
  if (e2) throw e2;
  return { id: data.user.id, email, client: c, token: s.session.access_token };
}

async function call(fn, body, token) {
  const r = await fetch(`${API}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: ANON, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body)
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

async function rpcOk(c, fn, args) {
  const { data, error } = await c.rpc(fn, args);
  if (error) throw error;
  assert.equal(data.ok, true, `${fn}: ${JSON.stringify(data)}`);
  return data;
}

let dono, outroDono, cliOptIn, cliSemOptIn, estranho, restId, outroRestId;

before(async () => {
  dono = await account("dono", { account_type: "restaurant", restaurant_name: "Café Teste" });
  outroDono = await account("outro", { account_type: "restaurant", restaurant_name: "Outra Loja" });
  cliOptIn = await account("bia", { full_name: "Bia", marketing_opt_in: true });
  cliSemOptIn = await account("caio", { full_name: "Caio" });
  estranho = await account("ze", { full_name: "Zé" });
  restId = (await admin.from("restaurants").select("id").eq("owner_id", dono.id).single()).data.id;
  outroRestId = (await admin.from("restaurants").select("id").eq("owner_id", outroDono.id).single()).data.id;

  // os dois clientes ganham selos no Café Teste pelo caminho real (QR de venda)
  for (const c of [cliOptIn, cliSemOptIn]) {
    const qr = await rpcOk(dono.client, "create_sale_qr", { p_stamps: 2, p_ttl_minutes: 5, p_note: null, p_amount: null });
    await rpcOk(c.client, "claim_sale_qr", { p_code: qr.token });
  }
});

// ---------- send-push ----------

test("send-push: sem login é recusado", async () => {
  const r = await call("send-push", { customer_id: cliOptIn.id, restaurant_id: restId });
  assert.equal(r.status, 401);
});

test("send-push: loja de outra marca não manda aviso para cliente que não é dela", async () => {
  const r = await call("send-push", { customer_id: cliOptIn.id, restaurant_id: restId, title: "Oi", body: "Promo" }, outroDono.token);
  assert.equal(r.status, 403);
});

test("send-push: cliente sem opt-in não recebe mensagem do restaurante", async () => {
  const r = await call("send-push", { customer_id: cliSemOptIn.id, restaurant_id: restId, title: "Oi", body: "Promo" }, dono.token);
  assert.equal(r.status, 403);
  const { count } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("customer_id", cliSemOptIn.id);
  assert.equal(count, 0);
});

test("send-push: cliente fora do programa é recusado", async () => {
  const r = await call("send-push", { customer_id: estranho.id, restaurant_id: restId, title: "Oi", body: "Promo" }, dono.token);
  assert.equal(r.status, 403);
});

test("send-push: cliente não pede prêmio que ainda não tem", async () => {
  const r = await call("send-push", { customer_id: cliOptIn.id, restaurant_id: restId }, cliOptIn.token);
  assert.equal(r.status, 403);
});

test("send-push: cliente com opt-in recebe 1 aviso por dia; o 2º é barrado", async () => {
  const a = await call("send-push", { customer_id: cliOptIn.id, restaurant_id: restId, title: "Oi", body: "Promo", url: "https://mal.com" }, dono.token);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.ok, true);
  const b = await call("send-push", { customer_id: cliOptIn.id, restaurant_id: restId, title: "De novo", body: "Promo" }, dono.token);
  assert.equal(b.body.skipped, "daily_limit");
  const { data } = await admin.from("notifications").select("title").eq("customer_id", cliOptIn.id);
  assert.deepEqual(data.map((n) => n.title), ["Oi"]);
});

test("send-push: a chave pública de push vem da função, só para quem está logado", async () => {
  assert.equal((await call("send-push", { action: "key" })).status, 401);
  const r = await call("send-push", { action: "key" }, cliOptIn.token);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.public_key, process.env.VAPID_PUBLIC_KEY ?? null);
});

// ---------- invite-staff ----------

test("invite-staff: cliente não convida", async () => {
  const r = await call("invite-staff", { email: `x-${run}@teste.local` }, cliOptIn.token);
  assert.equal(r.status, 403);
});

test("invite-staff: e-mail inválido e o próprio e-mail são recusados", async () => {
  assert.equal((await call("invite-staff", { email: "nao-e-email" }, dono.token)).status, 400);
  assert.equal((await call("invite-staff", { email: dono.email.toUpperCase() }, dono.token)).status, 400);
});

test("invite-staff: convite novo cria vínculo; repetir dá 409", async () => {
  const email = `caixa-${run}@teste.local`;
  const a = await call("invite-staff", { email: `  ${email.toUpperCase()} ` }, dono.token);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.existing_account, false);
  const { data } = await admin.from("restaurant_staff").select("email, restaurant_id").eq("email", email);
  assert.deepEqual(data, [{ email, restaurant_id: restId }]);
  assert.equal((await call("invite-staff", { email }, dono.token)).status, 409);
});

test("invite-staff: quem já tem conta entra como existing_account", async () => {
  const r = await call("invite-staff", { email: estranho.email }, outroDono.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.existing_account, true);
  const { data } = await admin.from("restaurant_staff").select("restaurant_id").eq("email", estranho.email);
  assert.deepEqual(data, [{ restaurant_id: outroRestId }]);
});

test("invite-staff: convida gerente; papel inválido dá 400", async () => {
  const email = `gerente-${run}@teste.local`;
  assert.equal((await call("invite-staff", { email, role: "owner" }, dono.token)).status, 400);
  const r = await call("invite-staff", { email, role: "manager" }, dono.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const { data } = await admin.from("restaurant_staff").select("role").eq("email", email);
  assert.deepEqual(data, [{ role: "manager" }]);
});

test("invite-staff: gerente não convida ninguém (403)", async () => {
  const ger = await account("ger", { account_type: "staff" });
  await admin.from("restaurant_staff").insert({ restaurant_id: restId, email: ger.email, role: "manager", created_by: dono.id });
  await ger.client.rpc("accept_staff_invite");
  const { data: rid } = await ger.client.rpc("my_restaurant_id");
  assert.equal(rid, restId, "gerente devia administrar a loja");
  const r = await call("invite-staff", { email: `x2-${run}@teste.local` }, ger.token);
  assert.equal(r.status, 403, JSON.stringify(r.body));
});

// ---------- send-campaign ----------

test("send-campaign: sem chaves do Resend avisa em vez de quebrar", async () => {
  const { data: c, error } = await dono.client.from("campaigns")
    .insert({ restaurant_id: restId, title: "Promo", message: "Venha", channel: "email", audience: "all" }).select("id").single();
  if (error) throw error;
  const r = await call("send-campaign", { campaign_id: c.id }, dono.token);
  assert.equal(r.body.ok, false);
  assert.match(r.body.message, /RESEND_API_KEY/);
});

test("send-campaign: outra loja não acha a campanha (RLS)", async () => {
  const { data: c } = await admin.from("campaigns").select("id").eq("restaurant_id", restId).limit(1).single();
  const r = await call("send-campaign", { campaign_id: c.id }, outroDono.token);
  assert.equal(r.status, 404);
});

test("send-campaign: campanha push sai no app uma vez só, mesmo com aparelho que falha", async () => {
  const { error: sErr } = await admin.from("push_subscriptions").insert({ customer_id: cliOptIn.id, endpoint: `https://127.0.0.1:9/${run}`, p256dh: "x", auth: "x" });
  if (sErr) throw sErr;
  const { data: c, error } = await dono.client.from("campaigns")
    .insert({ restaurant_id: restId, title: "Promo push", message: "Venha hoje", channel: "push", audience: "all" }).select("id").single();
  if (error) throw error;
  const a = await call("send-campaign", { campaign_id: c.id }, dono.token);
  assert.equal(a.body.ok, true, JSON.stringify(a.body));
  assert.ok(a.body.in_app >= 1);
  assert.equal(a.body.pushed, 0);
  const b = await call("send-campaign", { campaign_id: c.id }, dono.token);
  assert.equal(b.body.ok, false);
  const { count } = await admin.from("notifications").select("id", { count: "exact", head: true }).eq("campaign_id", c.id);
  assert.equal(count, a.body.in_app);
  await admin.from("push_subscriptions").delete().eq("customer_id", cliOptIn.id);
});

// ---------- daily-jobs (rodada diária) ----------

const CRON = process.env.CRON_SECRET;

async function cron(body, secret = CRON) {
  const r = await fetch(`${API}/functions/v1/daily-jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(secret ? { "x-cron-secret": secret } : {}) },
    body: JSON.stringify(body)
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

test("daily-jobs: sem o segredo do cron é recusado", async () => {
  assert.equal((await cron({}, "errado")).status, 401);
  assert.equal((await cron({}, null)).status, 401);
});

test("daily-jobs: aniversário dá os selos uma vez e só para quem informou a data", { skip: !CRON && "sem CRON_SECRET" }, async () => {
  // a loja liga o benefício pela própria conta (RLS + grant por coluna)
  const { error: e1 } = await dono.client.from("restaurants").update({ birthday_enabled: true, birthday_stamps: 3 }).eq("id", restId);
  if (e1) throw e1;
  const { error: e2 } = await cliOptIn.client.from("profiles")
    .update({ birth_date: "1990-03-10", birth_date_consent_at: new Date().toISOString() }).eq("id", cliOptIn.id);
  if (e2) throw e2;
  const saldo = async (id) => (await admin.from("stamp_balances").select("balance").eq("customer_id", id).single()).data.balance;
  const antes = await saldo(cliOptIn.id);
  const outro = await saldo(cliSemOptIn.id);

  const a = await cron({ date: "2027-03-10" });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.equal(a.body.birthdays, 1);
  assert.equal(await saldo(cliOptIn.id), antes + 3);
  assert.equal(await saldo(cliSemOptIn.id), outro);

  const b = await cron({ date: "2027-03-10" });
  assert.equal(b.body.birthdays, 0);
  assert.equal(await saldo(cliOptIn.id), antes + 3);
});

// ---------- resend-webhook ----------
const WH = process.env.RESEND_WEBHOOK_SECRET;

async function hook(payload, secret = WH) {
  const { svixSign } = await import("../functions/_shared/webhookRules.ts");
  const body = JSON.stringify(payload);
  const id = `msg_${Math.random().toString(36).slice(2)}`;
  const ts = String(Math.floor(Date.now() / 1000));
  const r = await fetch(`${API}/functions/v1/resend-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "svix-id": id, "svix-timestamp": ts, "svix-signature": `v1,${await svixSign(secret, id, ts, body)}` },
    body
  });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}

test("resend-webhook: sem assinatura é recusado", async () => {
  const r = await fetch(`${API}/functions/v1/resend-webhook`, { method: "POST", body: "{}" });
  assert.equal(r.status, 401);
  await r.text();
});

test("resend-webhook: assinatura de outro segredo é recusada", { skip: !WH && "sem RESEND_WEBHOOK_SECRET" }, async () => {
  const other = "whsec_" + Buffer.from("outro").toString("base64");
  assert.equal((await hook({ type: "email.delivered", data: { email_id: "x" } }, other)).status, 401);
});

test("resend-webhook: evento assinado atualiza a entrega e bloqueia quem devolveu", { skip: !WH && "sem RESEND_WEBHOOK_SECRET" }, async () => {
  const { data: camp } = await admin.from("campaigns")
    .insert({ restaurant_id: restId, title: "Webhook", message: "Teste", channel: "email" }).select("id").single();
  const pid = `em_${run}`;
  await admin.from("campaign_deliveries").insert({ campaign_id: camp.id, customer_id: cliOptIn.id, channel: "email", status: "sent", provider_id: pid });

  const a = await hook({ type: "email.delivered", data: { email_id: pid, to: [cliOptIn.email] } });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  const b = await hook({ type: "email.bounced", data: { email_id: pid, to: [cliOptIn.email], bounce: { type: "Permanent" } } });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal((await hook({ type: "email.clicked", data: { email_id: pid } })).body.ignored, true);

  const { data: d } = await admin.from("campaign_deliveries").select("status, delivered_at").eq("provider_id", pid).single();
  assert.equal(d.status, "bounced");
  assert.ok(d.delivered_at);
  const { data: c } = await admin.from("campaigns").select("email_delivered, email_bounced").eq("id", camp.id).single();
  assert.deepEqual(c, { email_delivered: 1, email_bounced: 1 });
  const { data: s } = await admin.from("email_suppressions").select("reason").eq("email", cliOptIn.email);
  assert.deepEqual(s, [{ reason: "bounced" }]);
  await admin.from("email_suppressions").delete().eq("email", cliOptIn.email);
});

// ---------- asaas-webhook ----------
test("asaas-webhook: sem token ou com token errado é recusado", async () => {
  for (const headers of [{}, { "asaas-access-token": "errado" }]) {
    const r = await fetch(`${API}/functions/v1/asaas-webhook`, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ id: "evt_x", event: "PAYMENT_RECEIVED", payment: { subscription: "sub_x", dueDate: "2026-12-10" } })
    });
    assert.equal(r.status, 401);
    await r.text();
  }
});
