import { useState, type FormEvent } from "react";
import { Pencil, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { errorText, techError } from "@/lib/errors";
import type { CounterPerson } from "@/lib/counter";
import { CARGO_LABEL, type Cargo } from "@/lib/access";
import { Badge, Button, Field, LoadError, Sheet } from "@/components/ui";

type Draft = { id: string | null; name: string; pin: string; role: Cargo };

/** Equipe → balcão (só o dono): pessoas com nome e PIN, sem e-mail. */
export function CounterPeopleSection() {
  const { restaurant } = useAuth();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gone, setGone] = useState<CounterPerson | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useLoad(() => rpc<CounterPerson[]>("counter_people_list"), [restaurant?.id]);

  const run = async (fn: string, args: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; error?: string }>(fn, args);
      if (!r.ok) return toast.error(errorText(r.error ?? ""));
      toast.success(done);
      setDraft(null);
      setGone(null);
      list.reload(true);
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    run("save_counter_person", { p_id: draft.id, p_name: draft.name, p_pin: draft.pin || null, p_role: draft.role }, draft.id ? "Dados salvos." : `${draft.name.trim()} já pode usar o balcão.`);
  };

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Balcão com PIN</h2>
        <p className="mt-1 text-sm text-ink-500">Para quem divide o tablet: nome e 4 números, sem e-mail. Não conta no limite de funcionários do plano. Ligue o PIN no aparelho em Modo Caixa.</p>
      </div>
      {list.error && !list.data ? <LoadError onRetry={() => list.reload()} /> : list.data?.length ? (
        <ul className="divide-y divide-ink-100">
          {list.data.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block text-sm text-ink-500">{CARGO_LABEL[p.role ?? "cashier"]}</span></span>
              {p.locked && <Badge tone="error">Bloqueado</Badge>}
              <button type="button" onClick={() => setDraft({ id: p.id, name: p.name, pin: "", role: p.role ?? "cashier" })} className="grid h-11 w-11 place-items-center rounded-xl text-ink-500 hover:bg-ink-50" aria-label={`Editar ${p.name}`}><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => setGone(p)} className="grid h-11 w-11 place-items-center rounded-xl text-ink-500 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${p.name}`}><UserMinus className="h-5 w-5" /></button>
            </li>
          ))}
        </ul>
      ) : !list.loading && <p className="text-sm text-ink-500">Ninguém no balcão ainda.</p>}
      <Button variant="soft" icon={<UserPlus className="h-5 w-5" />} onClick={() => setDraft({ id: null, name: "", pin: "", role: "cashier" })}>Adicionar pessoa</Button>

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "Editar pessoa" : "Nova pessoa no balcão"}>
        {draft && (
          <form onSubmit={save} className="space-y-4">
            <Field label="Nome" htmlFor="cpn"><input id="cpn" className="input" maxLength={40} required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
            <Field label={draft.id ? "PIN novo (opcional)" : "PIN"} htmlFor="cpp" hint={draft.id ? "Vazio = continua o mesmo. Um PIN novo também tira o bloqueio." : "4 números. Peça para a pessoa escolher e não contar a ninguém."}>
              <input id="cpp" className="input tracking-[.4em]" inputMode="numeric" autoComplete="off" pattern="\d{4}" title="4 números" maxLength={4} required={!draft.id} value={draft.pin}
                onChange={(e) => setDraft({ ...draft, pin: e.target.value.replace(/\D/g, "") })} />
            </Field>
            <Field label="Cargo" htmlFor="cpr" hint={draft.role === "manager" ? "Abre o painel. Só funciona se o aparelho estiver com a conta do dono ou de um gerente." : "Só dá selos e valida resgates."}>
              <select id="cpr" className="input" value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Cargo })}>
                <option value="cashier">Atendente</option><option value="manager">Gerente</option>
              </select>
            </Field>
            <Button type="submit" className="w-full" loading={busy}>Salvar</Button>
          </form>
        )}
      </Sheet>
      <Sheet open={!!gone} onClose={() => setGone(null)} title="Remover do balcão">
        {gone && (
          <div>
            <p className="text-ink-500"><b className="text-fg">{gone.name}</b> perde o acesso ao balcão na hora. O histórico de selos e resgates continua com o nome.</p>
            <Button variant="danger" className="mt-5 w-full" loading={busy} onClick={() => run("remove_counter_person", { p_id: gone.id }, "Acesso removido.")}>Remover {gone.name}</Button>
          </div>
        )}
      </Sheet>
    </section>
  );
}
