import { useEffect, useState, type FormEvent } from "react";
import { BellRing, Cake, Medal, RotateCcw, UserPlus } from "lucide-react";
import { tierProblem, type TierSettings } from "@/lib/tiers";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { automationProblem, REACTIVATION_DAYS, type AutomationSettings } from "@/lib/automations";
import { Button, Field, Switch } from "@/components/ui";

type Settings = AutomationSettings & TierSettings;

const DEFAULTS: Settings = {
  reactivation_enabled: false,
  reactivation_days: 30,
  reactivation_title: "Sentimos sua falta!",
  reactivation_message: "Faz tempo que você não aparece. Seus selos estão esperando por você.",
  reactivation_email: false,
  birthday_enabled: false,
  birthday_stamps: 1,
  referral_enabled: false,
  referral_referrer_stamps: 2,
  referral_friend_stamps: 1,
  tiers_enabled: false,
  tier_silver_visits: 5,
  tier_gold_visits: 15,
  tier_silver_bonus: 0,
  tier_gold_bonus: 1,
  tier_diamond_visits: null,
  tier_diamond_bonus: 2
};

const STAMP_OPTIONS = Array.from({ length: 10 }, (_, i) => i + 1);

/** Reativação de inativos e presente de aniversário: rodam sozinhos uma vez por dia. */
export function AutomationsSection() {
  const { restaurant, refresh } = useAuth();
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [busy, setBusy] = useState(false);
  // só aparece (e só é salvo) quando o banco já tem a coluna: assim as outras automações nunca deixam de salvar
  const hasReminders = typeof restaurant?.reminders_enabled === "boolean";
  const [reminders, setReminders] = useState(false);
  const referred = useLoad(
    () => rpc<number>("referral_stats", { p_from: new Date(Date.now() - 30 * 86_400_000).toISOString(), p_to: new Date().toISOString() }).catch(() => null),
    [restaurant?.id]
  );

  useEffect(() => {
    if (!restaurant) return;
    setReminders(restaurant.reminders_enabled ?? false);
    setS({
      reactivation_enabled: restaurant.reactivation_enabled ?? DEFAULTS.reactivation_enabled,
      reactivation_days: restaurant.reactivation_days ?? DEFAULTS.reactivation_days,
      reactivation_title: restaurant.reactivation_title ?? DEFAULTS.reactivation_title,
      reactivation_message: restaurant.reactivation_message ?? DEFAULTS.reactivation_message,
      reactivation_email: restaurant.reactivation_email ?? DEFAULTS.reactivation_email,
      birthday_enabled: restaurant.birthday_enabled ?? DEFAULTS.birthday_enabled,
      birthday_stamps: restaurant.birthday_stamps ?? DEFAULTS.birthday_stamps,
      referral_enabled: restaurant.referral_enabled ?? DEFAULTS.referral_enabled,
      referral_referrer_stamps: restaurant.referral_referrer_stamps ?? DEFAULTS.referral_referrer_stamps,
      referral_friend_stamps: restaurant.referral_friend_stamps ?? DEFAULTS.referral_friend_stamps,
      tiers_enabled: restaurant.tiers_enabled ?? DEFAULTS.tiers_enabled,
      tier_silver_visits: restaurant.tier_silver_visits ?? DEFAULTS.tier_silver_visits,
      tier_gold_visits: restaurant.tier_gold_visits ?? DEFAULTS.tier_gold_visits,
      tier_silver_bonus: restaurant.tier_silver_bonus ?? DEFAULTS.tier_silver_bonus,
      tier_gold_bonus: restaurant.tier_gold_bonus ?? DEFAULTS.tier_gold_bonus,
      tier_diamond_visits: restaurant.tier_diamond_visits ?? null,
      tier_diamond_bonus: restaurant.tier_diamond_bonus ?? DEFAULTS.tier_diamond_bonus
    });
  }, [restaurant]);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((o) => ({ ...o, [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = automationProblem(s) ?? tierProblem(s);
    if (problem) return toast.error(problem);
    setBusy(true);
    const { error } = await supabase.from("restaurants").update({
      ...s, ...(hasReminders ? { reminders_enabled: reminders } : {}), reactivation_title: s.reactivation_title.trim(), reactivation_message: s.reactivation_message.trim()
    }).eq("id", restaurant!.id);
    setBusy(false);
    if (error) return toast.error(techError(error));
    toast.success("Automações salvas.");
    refresh();
  };

  return (
    <form onSubmit={save} className="card mt-6 space-y-5 p-5 sm:p-6" aria-labelledby="auto-title">
      <div>
        <h2 id="auto-title" className="text-lg font-bold">Automações</h2>
        <p className="text-sm text-ink-500">Rodam sozinhas uma vez por dia. O aviso aparece no app para todos; push e e-mail só para quem aceitou receber ofertas.</p>
      </div>

      <fieldset className="space-y-3 rounded-2xl border border-ink-100 p-4">
        <legend className="flex items-center gap-2 px-1 font-semibold"><RotateCcw className="h-4 w-4 text-brand-500" /> Trazer de volta quem sumiu</legend>
        <Switch id="re-on" checked={s.reactivation_enabled} onChange={(v) => set("reactivation_enabled", v)} label="Ligar reativação automática" />
        <Field label="Dias sem visita" htmlFor="re-days" hint="Cada cliente recebe no máximo 1 aviso de reativação a cada 30 dias.">
          <select id="re-days" className="input" value={s.reactivation_days} onChange={(e) => set("reactivation_days", Number(e.target.value))}>
            {REACTIVATION_DAYS.map((d) => <option key={d} value={d}>{d} dias</option>)}
          </select>
        </Field>
        <Field label="Título" htmlFor="re-title"><input id="re-title" className="input" maxLength={80} value={s.reactivation_title} onChange={(e) => set("reactivation_title", e.target.value)} /></Field>
        <Field label="Mensagem" htmlFor="re-msg" hint={`${s.reactivation_message.length}/240`}>
          <textarea id="re-msg" className="input min-h-[88px]" maxLength={240} value={s.reactivation_message} onChange={(e) => set("reactivation_message", e.target.value)} />
        </Field>
        <Switch id="re-mail" checked={s.reactivation_email} onChange={(v) => set("reactivation_email", v)} label="Mandar também por e-mail" />
      </fieldset>

      {hasReminders && (
        <fieldset className="space-y-3 rounded-2xl border border-ink-100 p-4">
          <legend className="flex items-center gap-2 px-1 font-semibold"><BellRing className="h-4 w-4 text-brand-500" /> Lembretes na hora certa</legend>
          <Switch id="rm-on" checked={reminders} onChange={setReminders} label="Lembrar quem está perto de ganhar" />
          <p className="text-sm text-ink-500">O Stamply escolhe quem recebe. Cada cliente recebe no máximo 1 lembrete por dia e 1 da sua loja por semana. O cliente vê assim:</p>
          <ul className="space-y-2">
            {[
              { t: "falta 1 selo", b: "Com mais 1 selo você ganha: Café grátis.", w: "Para quem está a 1 selo do prêmio e não vem há 3 dias ou mais." },
              { t: "o desafio acaba amanhã", b: "Falta 1 visita para ganhar +5 selos em \"Semana do café\".", w: "Para quem já começou um desafio que termina em até 2 dias e ainda dá tempo." }
            ].map((x) => (
              <li key={x.t} className="rounded-xl bg-ink-50 p-3 text-sm">
                <p className="font-semibold">{restaurant?.name}: {x.t}</p>
                <p>{x.b}</p>
                <p className="mt-1 text-ink-500">{x.w}</p>
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <fieldset className="space-y-3 rounded-2xl border border-ink-100 p-4">
        <legend className="flex items-center gap-2 px-1 font-semibold"><Cake className="h-4 w-4 text-brand-500" /> Presente de aniversário</legend>
        <Switch id="bd-on" checked={s.birthday_enabled} onChange={(v) => set("birthday_enabled", v)} label="Dar selos no aniversário do cliente" />
        <Field label="Selos de presente" htmlFor="bd-n" hint="Uma vez por ano, para clientes da sua loja que informaram a data de nascimento.">
          <select id="bd-n" className="input" value={s.birthday_stamps} onChange={(e) => set("birthday_stamps", Number(e.target.value))}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "selo" : "selos"}</option>)}
          </select>
        </Field>
      </fieldset>

      <fieldset className="space-y-3 rounded-2xl border border-ink-100 p-4">
        <legend className="flex items-center gap-2 px-1 font-semibold"><UserPlus className="h-4 w-4 text-brand-500" /> Indique um amigo</legend>
        <Switch id="rf-on" checked={s.referral_enabled} onChange={(v) => set("referral_enabled", v)} label="Ligar indicação de amigos" />
        <p className="text-sm text-ink-500">O cliente compartilha um link. Quando o amigo ganha o primeiro selo no caixa, os dois ganham o bônus. Máximo de 10 bônus por cliente por mês.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Selos para quem indica" htmlFor="rf-a">
            <select id="rf-a" className="input" value={s.referral_referrer_stamps} onChange={(e) => set("referral_referrer_stamps", Number(e.target.value))}>
              {STAMP_OPTIONS.map((n) => <option key={n} value={n}>{n} {n === 1 ? "selo" : "selos"}</option>)}
            </select>
          </Field>
          <Field label="Selos para o amigo" htmlFor="rf-b">
            <select id="rf-b" className="input" value={s.referral_friend_stamps} onChange={(e) => set("referral_friend_stamps", Number(e.target.value))}>
              {STAMP_OPTIONS.map((n) => <option key={n} value={n}>{n} {n === 1 ? "selo" : "selos"}</option>)}
            </select>
          </Field>
        </div>
        {typeof referred.data === "number" && (
          <p className="text-sm font-medium text-ink-700">{referred.data} {referred.data === 1 ? "cliente trazido" : "clientes trazidos"} por indicação nos últimos 30 dias.</p>
        )}
      </fieldset>

      <fieldset className="space-y-3 rounded-2xl border border-ink-100 p-4">
        <legend className="flex items-center gap-2 px-1 font-semibold"><Medal className="h-4 w-4 text-brand-500" /> Níveis de cliente</legend>
        <Switch id="tr-on" checked={s.tiers_enabled} onChange={(v) => set("tiers_enabled", v)} label="Ligar Bronze, Prata e Ouro" />
        <p className="text-sm text-ink-500">O nível conta as visitas dos últimos 12 meses, 1 por dia. Prata e Ouro ganham selos extras em cada compra.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Visitas para Prata" htmlFor="tr-sv">
            <input id="tr-sv" type="number" min={1} max={199} className="input" value={s.tier_silver_visits} onChange={(e) => set("tier_silver_visits", Number(e.target.value))} />
          </Field>
          <Field label="Visitas para Ouro" htmlFor="tr-gv">
            <input id="tr-gv" type="number" min={2} max={200} className="input" value={s.tier_gold_visits} onChange={(e) => set("tier_gold_visits", Number(e.target.value))} />
          </Field>
          <Field label="Selos extras Prata" htmlFor="tr-sb">
            <select id="tr-sb" className="input" value={s.tier_silver_bonus} onChange={(e) => set("tier_silver_bonus", Number(e.target.value))}>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? "Nenhum" : `+${n} por compra`}</option>)}
            </select>
          </Field>
          <Field label="Selos extras Ouro" htmlFor="tr-gb">
            <select id="tr-gb" className="input" value={s.tier_gold_bonus} onChange={(e) => set("tier_gold_bonus", Number(e.target.value))}>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? "Nenhum" : `+${n} por compra`}</option>)}
            </select>
          </Field>
        </div>
        <Switch id="tr-dm" checked={s.tier_diamond_visits !== null}
          onChange={(v) => set("tier_diamond_visits", v ? Math.max(s.tier_gold_visits * 2, s.tier_gold_visits + 1) : null)}
          label="Ligar Diamante (opcional, acima do Ouro)" />
        {s.tier_diamond_visits !== null && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Visitas para Diamante" htmlFor="tr-dv">
              <input id="tr-dv" type="number" min={s.tier_gold_visits + 1} max={500} className="input" value={s.tier_diamond_visits} onChange={(e) => set("tier_diamond_visits", Number(e.target.value))} />
            </Field>
            <Field label="Selos extras Diamante" htmlFor="tr-db">
              <select id="tr-db" className="input" value={s.tier_diamond_bonus} onChange={(e) => set("tier_diamond_bonus", Number(e.target.value))}>
                {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? "Nenhum" : `+${n} por compra`}</option>)}
              </select>
            </Field>
          </div>
        )}
      </fieldset>

      <Button type="submit" loading={busy} className="w-full sm:w-auto">Salvar automações</Button>
    </form>
  );
}
