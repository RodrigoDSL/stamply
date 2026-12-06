import { useEffect, useState, type FormEvent } from "react";
import { Cake, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { techError } from "@/lib/errors";
import { automationProblem, REACTIVATION_DAYS, type AutomationSettings } from "@/lib/automations";
import { Button, Field, Switch } from "@/components/ui";

const DEFAULTS: AutomationSettings = {
  reactivation_enabled: false,
  reactivation_days: 30,
  reactivation_title: "Sentimos sua falta!",
  reactivation_message: "Faz tempo que você não aparece. Seus selos estão esperando por você.",
  reactivation_email: false,
  birthday_enabled: false,
  birthday_stamps: 1
};

/** Reativação de inativos e presente de aniversário: rodam sozinhos uma vez por dia. */
export function AutomationsSection() {
  const { restaurant, refresh } = useAuth();
  const [s, setS] = useState<AutomationSettings>(DEFAULTS);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    setS({
      reactivation_enabled: restaurant.reactivation_enabled ?? DEFAULTS.reactivation_enabled,
      reactivation_days: restaurant.reactivation_days ?? DEFAULTS.reactivation_days,
      reactivation_title: restaurant.reactivation_title ?? DEFAULTS.reactivation_title,
      reactivation_message: restaurant.reactivation_message ?? DEFAULTS.reactivation_message,
      reactivation_email: restaurant.reactivation_email ?? DEFAULTS.reactivation_email,
      birthday_enabled: restaurant.birthday_enabled ?? DEFAULTS.birthday_enabled,
      birthday_stamps: restaurant.birthday_stamps ?? DEFAULTS.birthday_stamps
    });
  }, [restaurant]);

  const set = <K extends keyof AutomationSettings>(k: K, v: AutomationSettings[K]) => setS((o) => ({ ...o, [k]: v }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const problem = automationProblem(s);
    if (problem) return toast.error(problem);
    setBusy(true);
    const { error } = await supabase.from("restaurants").update({
      ...s, reactivation_title: s.reactivation_title.trim(), reactivation_message: s.reactivation_message.trim()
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

      <fieldset className="space-y-3 rounded-2xl border border-ink-100 p-4">
        <legend className="flex items-center gap-2 px-1 font-semibold"><Cake className="h-4 w-4 text-brand-500" /> Presente de aniversário</legend>
        <Switch id="bd-on" checked={s.birthday_enabled} onChange={(v) => set("birthday_enabled", v)} label="Dar selos no aniversário do cliente" />
        <Field label="Selos de presente" htmlFor="bd-n" hint="Uma vez por ano, para clientes da sua loja que informaram a data de nascimento.">
          <select id="bd-n" className="input" value={s.birthday_stamps} onChange={(e) => set("birthday_stamps", Number(e.target.value))}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "selo" : "selos"}</option>)}
          </select>
        </Field>
      </fieldset>

      <Button type="submit" loading={busy} className="w-full sm:w-auto">Salvar automações</Button>
    </form>
  );
}
