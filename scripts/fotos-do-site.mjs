/**
 * Fotos das telas reais do app para o site de vendas, com dados de exemplo.
 * Sobe uma API falsa e o app local; não toca no Supabase de verdade.
 * Uso: node scripts/fotos-do-site.mjs   (precisa do Google Chrome; CHROME_PATH muda o caminho)
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createServer as vite } from "vite";

const API = 9977, WEB = 5199, CDP = 9333;
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const day = (n) => ago(n * 24).slice(0, 10);

const store = (id, name, category, brand_color) => ({
  id, brand_id: `b-${id}`, owner_id: "dono", name, slug: id, category, brand_color, city: "São Paulo", address: "Rua das Flores, 120", latitude: -23.5, longitude: -46.6,
  cover_url: "/icons/icon-512.png", logo_url: null, opening_schedule: {}, timezone: "America/Sao_Paulo", is_active: true, monthly_stamp_goal: 1400, created_at: ago(9000)
});
const stores = [store("cafe", "Café Grão Fino", "Cafés", "#1F2A44"), store("forno", "Forno da Praça", "Pizzarias", "#B85600"), store("acai", "Açaí da Orla", "Açaí", "#FF7A00")];
const reward = (s, name, cost) => ({ id: `r-${s}`, restaurant_id: s, program_id: `p-${s}`, name, description: null, stamps_cost: cost, stock: null, is_active: true, sort_order: 0, image_url: null });
const people = ["Ana Souza", "Bruno Lima", "Carla Dias", "Diego Alves", "Elisa Rocha", "Fábio Nunes"];
const bal = (s, balance, h) => ({ id: `s-${s}`, customer_id: "cliente", restaurant_id: s, program_id: `p-${s}`, balance, lifetime_earned: balance, lifetime_spent: 0, visits: balance, first_visit_at: ago(2000), last_visit_at: ago(h) });
const move = (i, customer_id, delta, kind, h) => ({ id: `m${i}`, customer_id, restaurant_id: "cafe", program_id: "p-cafe", kind, delta, balance_after: 7, sale_qr_id: null, redemption_id: null, note: null, created_at: ago(h) });

const tables = {
  plans: [{ id: "essencial", name: "Essencial", price_cents: 7900 }, { id: "pro", name: "Pro", price_cents: 14900 }],
  restaurants: stores,
  loyalty_programs: stores.map((s) => ({ id: `p-${s.id}`, restaurant_id: s.id, brand_id: s.brand_id, name: "Fidelidade", stamps_required: 10, stamp_label: "selo", is_default: true, is_active: true })),
  rewards: [reward("cafe", "Café grátis", 10), reward("forno", "Pizza broto", 10), reward("acai", "Açaí 300 ml", 10)],
  stamp_balances: [bal("cafe", 7, 3), bal("forno", 10, 30), bal("acai", 4, 80)],
  profiles: [{ id: "dono", full_name: "Marina", created_at: ago(9000) }, { id: "cliente", full_name: "Ana Souza", created_at: ago(2000) }, ...people.map((full_name, i) => ({ id: `c${i}`, full_name }))],
  user_roles: [{ user_id: "dono", role: "restaurant" }, { user_id: "cliente", role: "customer" }, { user_id: "caixa", role: "staff" }],
  stamp_movements: [
    ...people.map((_, i) => move(i, `c${i}`, i === 2 ? -10 : 1 + (i % 2), i === 2 ? "redeem" : "earn", 0.1 + i * 0.35)),
    ...[2, 50, 120, 200, 330, 480].map((h, i) => move(20 + i, "cliente", i === 3 ? -10 : 2, i === 3 ? "redeem" : "earn", h))
  ]
};
const daily = Array.from({ length: 30 }, (_, i) => { const v = 26 + ((i * 7) % 11) + ((i + 2) % 7 > 4 ? 16 : 0); return { date: day(29 - i), visits: v, stamps: Math.round(v * 1.4) }; });
const total = (k) => daily.reduce((t, d) => t + d[k], 0);
const rpcs = {
  my_owned_restaurant_id: "cafe", my_staff_role: "cashier", my_staff_restaurant_id: "cafe", my_month_stamps: 1483, my_units: [], my_tiers: [], my_pending_nps: [], my_reviewable_redemptions: [], store_notices_list: [], counter_people_list: [],
  my_subscription: { plan: "pro", plan_name: "Pro", price_cents: 14900, state: "active", trial_ends_at: null, paid_until: ago(-500), has_subscription: true, is_owner: true },
  get_restaurant_stats: {
    ok: true, period_days: 30, timezone: "America/Sao_Paulo", customers_total: 612, active_customers: 418, active_customers_prev: 371, new_customers: 64, returning_customers: 243, return_rate: 58.1, return_rate_prev: 52.4,
    visits: total("visits"), visits_prev: 1010, stamps_issued: total("stamps"), stamps_issued_prev: 1390, stamps_redeemed: 870, avg_stamps_per_visit: 1.4, redemptions_confirmed: 87, redemptions_pending: 0, sale_qr_created: 0, sale_qr_used: 0,
    inactive_customers: 74, near_reward_customers: 39, by_hour: Array.from({ length: 24 }, (_, h) => (h < 7 || h > 20 ? 0 : [22, 64, 88, 61, 40, 72, 95, 58, 44, 66, 81, 52, 30, 14][h - 7])), by_weekday: [98, 140, 152, 149, 171, 214, 190], daily,
    top_rewards: [{ name: "Café grátis", count: 52 }, { name: "Pão de queijo", count: 23 }, { name: "Fatia de bolo", count: 12 }]
  }
};

const api = createServer((req, res) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*", "access-control-expose-headers": "content-range" };
  const send = (body, extra = {}) => { res.writeHead(200, { "content-type": "application/json", ...cors, ...extra }); res.end(req.method === "HEAD" ? undefined : JSON.stringify(body)); };
  const u = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") return send({});
  const fn = u.pathname.match(/\/rpc\/(\w+)/)?.[1];
  if (fn) return send(rpcs[fn] ?? null);
  const table = u.pathname.match(/\/rest\/v1\/(\w+)/)?.[1];
  if (!table) return send({});
  let rows = tables[table] ?? [];
  for (const [col, raw] of u.searchParams) {
    if (!rows.some((r) => col in r)) continue;
    if (raw.startsWith("eq.")) rows = rows.filter((r) => String(r[col]) === raw.slice(3));
    if (raw.startsWith("gt.")) rows = rows.filter((r) => r[col] > (isNaN(raw.slice(3)) ? raw.slice(3) : +raw.slice(3)));
    if (raw.startsWith("gte.")) rows = rows.filter((r) => r[col] >= raw.slice(4));
    if (raw.startsWith("in.")) { const ids = raw.slice(4, -1).split(",").map((x) => x.replaceAll('"', "")); rows = rows.filter((r) => ids.includes(String(r[col]))); }
  }
  const limit = Number(u.searchParams.get("limit") ?? 1000), from = Number(u.searchParams.get("offset") ?? 0);
  const count = rows.length;
  rows = rows.slice(from, from + limit);
  send(String(req.headers.accept).includes("pgrst.object") ? rows[0] ?? null : rows, { "content-range": `0-${rows.length}/${count}` });
}).listen(API);

process.env.VITE_SUPABASE_URL = `http://localhost:${API}`;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "exemplo";
const web = await (await vite({ server: { port: WEB, strictPort: true }, logLevel: "error" })).listen();

const profile = mkdtempSync(path.join(tmpdir(), "stamply-fotos-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let queue = Promise.resolve();
async function shot({ url, user, w, h, scale = 2, out, format = "webp" }) {
  const tab = await (await fetch(`http://127.0.0.1:${CDP}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let n = 0; const wait = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m.result); };
  const cmd = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd("Page.enable");
  await cmd("Emulation.setFocusEmulationEnabled", { enabled: true });
  await cmd("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile: w < 500 });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 86400;
  const session = user && { access_token: `${b64({ alg: "HS256" })}.${b64({ sub: user, exp })}.x`, refresh_token: "x", token_type: "bearer", expires_in: 86400, expires_at: exp, user: { id: user, email: "exemplo@exemplo.com", aud: "authenticated" } };
  await cmd("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.clear();${session ? `localStorage.setItem("sb-localhost-auth-token", ${JSON.stringify(JSON.stringify(session))});` : ""}localStorage.setItem("stamply-theme","light");localStorage.setItem("stamply-intro-visto","1");` });
  await cmd("Page.navigate", { url: `http://${user ?? "visita"}.localhost:${WEB}${url}` });
  // pronta quando o texto da tela aparece e para de mudar (máximo 25 s)
  let last = "", same = 0;
  for (let i = 0; i < 50 && same < 4; i++) {
    await sleep(500);
    const text = (await cmd("Runtime.evaluate", { expression: "document.body?.innerText ?? ''" })).result?.value ?? "";
    same = text.length > 150 && text === last ? same + 1 : 0;
    last = text;
  }
  if (same < 4) throw new Error(`A tela ${url} não ficou pronta: ${last.slice(0, 200)}`);
  // uma foto por vez, com a aba na frente, para as animações terminarem
  const { data } = await (queue = queue.then(async () => {
    await cmd("Page.bringToFront");
    await sleep(2000);
    return cmd("Page.captureScreenshot", { format, quality: 82 });
  }));
  writeFileSync(out, Buffer.from(data, "base64"));
  console.log(out);
  ws.close();
}

try {
  for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${CDP}/json/version`); break; } catch { await sleep(250); } }
  const all = [
    { url: "/restaurant", user: "dono", w: 1280, h: 940, scale: 1.25, out: "public/site/painel.webp" },
    { url: "/restaurant/caixa", user: "caixa", w: 1024, h: 620, scale: 1.25, out: "public/site/caixa.webp" },
    { url: "/app/selos", user: "cliente", w: 390, h: 844, out: "public/site/cliente.webp" }
  ];
  // outras páginas: node scripts/fotos-do-site.mjs /caminho largura altura arquivo.png [repete os 4]
  const args = process.argv.slice(2), extra = [];
  while (args.length) { const [url, w, h, out] = args.splice(0, 4); extra.push({ url, w: +w, h: +h, scale: 1, out, format: out.endsWith("jpg") ? "jpeg" : "png" }); }
  await Promise.all((extra.length ? extra : all).map(shot));
} finally {
  chrome.kill();
  await web.close();
  api.close(); api.closeAllConnections();
  await sleep(800);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* o Chrome ainda pode segurar a pasta */ }
}
process.exit(0);
