import { reportError } from "../_shared/monitor.ts";
// Recomendações de campanha com IA.
// Usa os objetivos do restaurante + os números reais dos últimos 30 dias
// (get_restaurant_stats) e devolve 3 campanhas. Nenhum número pode ser
// inventado: o texto é conferido contra os números fornecidos e, se a IA
// citar algo fora deles, pedimos correção; persistindo, a projeção é removida.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { stripUnverified, violations } from "../_shared/numbers.ts";

const CHANNELS = ["push", "whatsapp", "email"] as const;
const AUDIENCES = ["all", "inactive_30", "near_reward", "new_30", "frequent"] as const;
const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

type Suggestion = {
  title: string;
  channel: (typeof CHANNELS)[number];
  audience: (typeof AUDIENCES)[number];
  message: string;
  how_it_works: string;
  duration_days: number;
  expected_impact: string;
  kpis: string[];
  rationale: string;
};

const TOOL = {
  type: "function",
  function: {
    name: "suggest_campaigns",
    description: "Devolve exatamente 3 campanhas de fidelidade para o restaurante.",
    parameters: {
      type: "object",
      properties: {
        campaigns: {
          type: "array",
          minItems: 3,
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              title: { type: "string", description: "Nome curto da campanha (até 60 caracteres)" },
              channel: { type: "string", enum: CHANNELS },
              audience: { type: "string", enum: AUDIENCES },
              message: { type: "string", description: "Texto pronto para o cliente, no tom da loja. Push até 200 caracteres." },
              how_it_works: { type: "string", description: "Mecânica em 1 ou 2 frases" },
              duration_days: { type: "integer", minimum: 1, maximum: 60 },
              expected_impact: { type: "string", description: "Impacto esperado ligado às metas, citando apenas números do bloco DADOS" },
              kpis: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4, description: "Indicadores a acompanhar no painel" },
              rationale: { type: "string", description: "Por que esta campanha, com base nos DADOS" }
            },
            required: ["title", "channel", "audience", "message", "how_it_works", "duration_days", "expected_impact", "kpis", "rationale"]
          }
        }
      },
      required: ["campaigns"]
    }
  }
};

function aiConfig() {
  const lovable = Deno.env.get("LOVABLE_API_KEY");
  if (lovable) return { url: "https://ai.gateway.lovable.dev/v1/chat/completions", key: lovable, model: Deno.env.get("AI_MODEL") ?? "google/gemini-2.5-flash" };
  const openai = Deno.env.get("OPENAI_API_KEY");
  if (openai) return { url: "https://api.openai.com/v1/chat/completions", key: openai, model: Deno.env.get("AI_MODEL") ?? "gpt-4o-mini" };
  return null;
}

async function callAi(cfg: { url: string; key: string; model: string }, messages: unknown[]) {
  const r = await fetch(cfg.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: cfg.model, messages, tools: [TOOL], tool_choice: { type: "function", function: { name: "suggest_campaigns" } } })
  });
  if (r.status === 429) throw Object.assign(new Error("Muitas solicitações à IA agora. Tente de novo em 1 minuto."), { code: 429 });
  if (r.status === 402) throw Object.assign(new Error("Os créditos de IA do projeto acabaram. Adicione créditos e tente de novo."), { code: 402 });
  if (!r.ok) throw new Error(`IA indisponível (${r.status}).`);
  const body = await r.json();
  const call = body?.choices?.[0]?.message?.tool_calls?.[0];
  if (!call) throw new Error("A IA não devolveu campanhas.");
  const args = JSON.parse(call.function.arguments);
  return (args.campaigns ?? []) as Suggestion[];
}

function clean(s: Suggestion): Suggestion {
  return {
    title: String(s.title ?? "").slice(0, 100),
    channel: CHANNELS.includes(s.channel) ? s.channel : "push",
    audience: AUDIENCES.includes(s.audience) ? s.audience : "all",
    message: String(s.message ?? "").slice(0, s.channel === "push" ? 240 : 700),
    how_it_works: String(s.how_it_works ?? ""),
    duration_days: Math.min(60, Math.max(1, Math.round(Number(s.duration_days) || 7))),
    expected_impact: String(s.expected_impact ?? ""),
    kpis: (Array.isArray(s.kpis) ? s.kpis : []).map(String).slice(0, 4),
    rationale: String(s.rationale ?? "")
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });

    const { data: rid } = await supabase.rpc("my_restaurant_id");
    if (!rid) return json({ ok: false, message: "Só contas de restaurante podem gerar recomendações." }, 403);
    const { data: pro } = await supabase.rpc("restaurant_can", { p_rid: rid, p_feature: "pro" });
    if (!pro) return json({ ok: false, message: "Recomendações de campanha fazem parte do plano Pro. Veja em Plano." });

    const cfg = aiConfig();
    if (!cfg) return json({ ok: false, message: "IA não configurada: defina LOVABLE_API_KEY ou OPENAI_API_KEY nas funções do Supabase." });

    const { goals: g } = await req.json().catch(() => ({ goals: {} }));
    const goals = {
      main_objective: String(g?.main_objective ?? "").slice(0, 200),
      target_audience: g?.target_audience ? String(g.target_audience).slice(0, 200) : null,
      monthly_active_goal: g?.monthly_active_goal ?? null,
      return_rate_goal: g?.return_rate_goal ?? null,
      avg_ticket: g?.avg_ticket ?? null,
      notes: g?.notes ? String(g.notes).slice(0, 600) : null
    };
    if (!goals.main_objective) return json({ ok: false, message: "Informe o objetivo principal." });

    const [{ data: stats, error: se }, { data: rest }, { data: rewards }] = await Promise.all([
      supabase.rpc("get_restaurant_stats", { p_days: 30 }),
      supabase.from("restaurants").select("name, category, city").eq("id", rid).single(),
      supabase.from("rewards").select("name, stamps_cost").eq("restaurant_id", rid).eq("is_active", true).order("stamps_cost")
    ]);
    if (se || !stats?.ok) throw se ?? new Error("Sem estatísticas.");

    const byHour: number[] = stats.by_hour ?? [];
    const byDay: number[] = stats.by_weekday ?? [];
    const peakHour = stats.visits > 0 ? byHour.indexOf(Math.max(...byHour)) : null;
    const quietDay = stats.visits > 0 ? byDay.indexOf(Math.min(...byDay)) : null;
    const busyDay = stats.visits > 0 ? byDay.indexOf(Math.max(...byDay)) : null;

    // somente estes números podem aparecer nas análises da IA
    const metrics = {
      period_days: 30,
      active_customers: stats.active_customers,
      active_customers_prev_30: stats.active_customers_prev,
      new_customers: stats.new_customers,
      returning_customers: stats.returning_customers,
      return_rate: stats.return_rate,
      visits: stats.visits,
      stamps_issued: stats.stamps_issued,
      stamps_redeemed: stats.stamps_redeemed,
      redemptions_confirmed: stats.redemptions_confirmed,
      avg_stamps_per_visit: stats.avg_stamps_per_visit,
      customers_total: stats.customers_total,
      inactive_customers: stats.inactive_customers,
      near_reward_customers: stats.near_reward_customers,
      peak_hour: peakHour,
      busiest_weekday: busyDay === null ? null : WEEKDAYS[busyDay],
      quietest_weekday: quietDay === null ? null : WEEKDAYS[quietDay],
      monthly_active_goal: goals.monthly_active_goal,
      gap_to_active_goal: goals.monthly_active_goal != null ? goals.monthly_active_goal - stats.active_customers : null,
      return_rate_goal: goals.return_rate_goal,
      gap_to_return_goal: goals.return_rate_goal != null && stats.return_rate != null ? Math.round((goals.return_rate_goal - stats.return_rate) * 10) / 10 : null,
      avg_ticket: goals.avg_ticket,
      rewards: (rewards ?? []).map((r) => ({ name: r.name, stamps_cost: r.stamps_cost }))
    };

    const allowed = [
      ...Object.values(metrics).filter((v): v is number => typeof v === "number"),
      ...(rewards ?? []).map((r) => r.stamps_cost as number)
    ];

    const system = `Você é estrategista de marketing de fidelidade para restaurantes e cafés no Brasil. Responda em português do Brasil.
Regras obrigatórias:
- Use SOMENTE os números do bloco DADOS. Nunca invente percentuais, projeções, valores em reais ou quantidades que não estejam lá.
- Em "expected_impact", descreva o efeito em relação às metas e aos números de DADOS (ex.: "aproximar os X clientes ativos da meta de Y"). Se faltar dado, diga isso em vez de estimar.
- Na mensagem ao cliente, números só para a mecânica (ex.: "1 selo extra", "das 14h às 17h").
- As 3 campanhas devem ser diferentes entre si (público, canal ou mecânica).
- A mecânica precisa funcionar com selos via QR Code e recompensas (X selos = prêmio Y).
- Públicos possíveis: all (todos), inactive_30 (sem visita há 30+ dias), near_reward (a até 2 selos de um prêmio), new_30 (primeira visita nos últimos 30 dias), frequent (4+ visitas em 30 dias).
- Canais: push (aviso no app, curto), whatsapp, email.`;

    const user = `LOJA: ${rest?.name} (${rest?.category}${rest?.city ? `, ${rest.city}` : ""})
OBJETIVO PRINCIPAL: ${goals.main_objective}
PÚBLICO DESEJADO: ${goals.target_audience ?? "não informado"}
OBSERVAÇÕES: ${goals.notes ?? "nenhuma"}
DADOS (últimos 30 dias, números reais):
${JSON.stringify(metrics, null, 2)}`;

    const messages: unknown[] = [{ role: "system", content: system }, { role: "user", content: user }];
    let out = (await callAi(cfg, messages)).slice(0, 3).map(clean);

    // conferência de números; uma rodada de correção se necessário
    const bad = out.map((s) => violations(s, allowed));
    if (bad.some((b) => b.length)) {
      messages.push({
        role: "user",
        content: `Corrija: estes números não estão em DADOS e não podem aparecer: ${[...new Set(bad.flat())].join(", ")}. Reescreva as 3 campanhas usando apenas números de DADOS.`
      });
      out = (await callAi(cfg, messages)).slice(0, 3).map(clean);
      out = out.map((s) => {
        if (violations(s, allowed).length === 0) return s;
        const ok = [...allowed, s.duration_days, 30];
        return {
          ...s,
          expected_impact: stripUnverified(s.expected_impact, ok) || "Sem projeção numérica: acompanhe os indicadores abaixo em relação às suas metas.",
          rationale: stripUnverified(s.rationale, ok),
          kpis: s.kpis.map((k) => stripUnverified(k, ok) || k.replace(/\d+(?:[.,]\d+)*\s*%?/g, "").replace(/\s{2,}/g, " ").trim()).filter(Boolean)
        };
      });
    }

    await supabase.from("campaign_recommendations").insert({ restaurant_id: rid, goals, metrics, suggestions: out, model: cfg.model });
    return json({ ok: true, suggestions: out, metrics, model: cfg.model });
  } catch (e) {
    const err = e as Error & { code?: number };
    console.error("campaign-recommendations", err);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "campaign-recommendations", err);
    return json({ ok: false, message: err.message ?? "Erro inesperado." }, err.code === 429 || err.code === 402 ? err.code : 200);
  }
});
