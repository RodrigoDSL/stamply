import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Flag, Plus } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { challengeError, endsText, type OwnerChallenge } from "@/lib/challenges";
import { shortDate } from "@/lib/format";
import { Badge, Button, Field } from "@/components/ui";

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Dono: cria e encerra desafios ("N visitas no prazo valem K selos"). */
export function ChallengesSection() {
  const list = useLoad(() => rpc<OwnerChallenge[]>("restaurant_challenges"), []);
  const [form, setForm] = useState({ title: "", visits: 3, start: today(), end: inDays(30), bonus: 5 });
  const [busy, setBusy] = useState(false);
  const active = (list.data ?? []).filter((c) => !c.archived_at && new Date(c.ends_at) > new Date());
  const past = (list.data ?? []).filter((c) => !active.includes(c));

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const start = form.start === today() ? new Date() : new Date(`${form.start}T00:00:00`);
      const r = await rpc<{ ok: boolean; error?: string }>("create_challenge", {
        p_title: form.title, p_visits: form.visits, p_starts_at: start.toISOString(),
        p_ends_at: new Date(`${form.end}T23:59:59`).toISOString(), p_bonus: form.bonus
      });
      if (!r.ok) return toast.error(challengeError(r.error ?? ""));
      toast.success("Desafio criado. Seus clientes já veem na página da loja.");
      setForm((f) => ({ ...f, title: "" }));
      list.reload(true);
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setBusy(false);
    }
  };

  const archive = async (id: string) => {
    if (!confirm("Encerrar este desafio agora? Quem já completou mantém o bônus.")) return;
    const r = await rpc<{ ok: boolean }>("archive_challenge", { p_id: id }).catch(() => ({ ok: false }));
    if (!r.ok) return toast.error("Não foi possível encerrar.");
    list.reload(true);
  };

  return (
    <section className="card mt-6 space-y-5 p-5 sm:p-6" aria-labelledby="ch-title">
      <div>
        <h2 id="ch-title" className="flex items-center gap-2 text-lg font-bold"><Flag className="h-5 w-5 text-brand-500" /> Desafios</h2>
        <p className="text-sm text-ink-500">Ex.: "3 visitas em janeiro valem 5 selos". Até 3 ativos ao mesmo tempo; cada cliente completa uma vez.</p>
      </div>

      {active.length > 0 && (
        <ul className="space-y-2">
          {active.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-ink-50 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.title}</p>
                <p className="text-xs text-ink-500">{c.visits_needed} visitas · +{c.bonus_stamps} selos · {endsText(c.ends_at)} · {c.completed_count} completaram</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => archive(c.id)}>Encerrar</Button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome do desafio" htmlFor="ch-name">
          <input id="ch-name" className="input" maxLength={80} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Maratona de janeiro" />
        </Field>
        <Field label="Visitas necessárias" htmlFor="ch-visits">
          <input id="ch-visits" type="number" min={2} max={30} className="input" value={form.visits} onChange={(e) => setForm({ ...form, visits: Number(e.target.value) })} />
        </Field>
        <Field label="Começa em" htmlFor="ch-start">
          <input id="ch-start" type="date" className="input" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} />
        </Field>
        <Field label="Termina em" htmlFor="ch-end" hint="No máximo 90 dias.">
          <input id="ch-end" type="date" className="input" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} />
        </Field>
        <Field label="Selos de bônus" htmlFor="ch-bonus">
          <input id="ch-bonus" type="number" min={1} max={20} className="input" value={form.bonus} onChange={(e) => setForm({ ...form, bonus: Number(e.target.value) })} />
        </Field>
        <div className="flex items-end">
          <Button type="submit" loading={busy} icon={<Plus className="h-5 w-5" />} disabled={active.length >= 3}>Criar desafio</Button>
        </div>
      </form>

      {past.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-ink-600">Desafios encerrados ({past.length})</summary>
          <ul className="mt-2 space-y-1 text-ink-500">
            {past.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2">
                {c.title} · {shortDate(c.starts_at)} a {shortDate(c.ends_at)} <Badge>{c.completed_count} completaram</Badge>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
