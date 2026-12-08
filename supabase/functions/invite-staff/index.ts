import { reportError } from "../_shared/monitor.ts";
// Convida um funcionário (caixa ou gerente) por e-mail. Só o DONO da loja pode chamar (gerente não).
// A chave de serviço (SUPABASE_SERVICE_ROLE_KEY) é fornecida pelo Supabase às funções; nunca vai para o app.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { corsHeaders, json } from "../_shared/cors.ts";
import { isExistingAccountError, normalizeEmail, staffRole } from "../_shared/staffRules.ts";

const MAX_ACTIVE_STAFF = 20;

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
    const caller = auth?.user;
    if (!caller) return json({ ok: false, message: "Faça login." }, 401);

    const { data: rid } = await asUser.rpc("my_owned_restaurant_id");
    if (!rid) return json({ ok: false, message: "Só o dono da loja pode convidar." }, 403);

    const body = await req.json().catch(() => ({}));
    const email = normalizeEmail((body as { email?: unknown }).email);
    const role = staffRole((body as { role?: unknown }).role);
    if (!role) return json({ ok: false, message: "Papel inválido." }, 400);
    if (!email) return json({ ok: false, message: "Informe um e-mail válido." }, 400);
    if (email === caller.email?.toLowerCase()) return json({ ok: false, message: "Este é o seu próprio e-mail." }, 400);

    const { count } = await admin.from("restaurant_staff").select("id", { count: "exact", head: true })
      .eq("restaurant_id", rid).is("revoked_at", null);
    if ((count ?? 0) >= MAX_ACTIVE_STAFF) return json({ ok: false, message: `Limite de ${MAX_ACTIVE_STAFF} funcionários.` }, 400);

    const { error: insErr } = await admin.from("restaurant_staff").insert({ restaurant_id: rid, email, role, created_by: caller.id });
    if (insErr) {
      if (insErr.code === "23505") return json({ ok: false, message: "Esta pessoa já está na equipe." }, 409);
      if (insErr.message?.includes("staff_limit")) return json({ ok: false, message: "O plano Essencial permite até 2 funcionários. Mude para o Pro em Plano." }, 402);
      if (insErr.message?.includes("subscription_blocked")) return json({ ok: false, message: "Painel bloqueado: regularize o plano para convidar funcionários." }, 402);
      throw insErr;
    }

    const appUrl = (Deno.env.get("PUBLIC_APP_URL") ?? "").replace(/\/+$/, "");
    const { error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { account_type: "staff" },
      redirectTo: appUrl ? `${appUrl}/redefinir-senha?tipo=restaurant` : undefined
    });
    // quem já tem conta não recebe convite do Supabase: entra com a conta atual e o vínculo é feito no login
    const existing = isExistingAccountError(invErr);
    if (invErr && !existing) {
      await admin.from("restaurant_staff").delete().eq("restaurant_id", rid).eq("email", email).is("user_id", null);
      throw invErr;
    }
    return json({ ok: true, existing_account: existing });
  } catch (e) {
    console.error("invite-staff", e);
    await reportError(createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), "invite-staff", e);
    return json({ ok: false, message: "Não foi possível enviar o convite agora." }, 500);
  }
});
