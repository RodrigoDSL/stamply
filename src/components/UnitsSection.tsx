import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Building2, Plus } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { extraUnitsText, unitError, type Unit } from "@/lib/units";
import { Badge, Button, Field } from "@/components/ui";

/** Dono: lista as unidades da marca e cria novas. */
export function UnitsSection() {
  const { role, refresh } = useAuth();
  const units = useLoad(() => rpc<Unit[]>("my_units"), []);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  if (role !== "restaurant") return null;

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await rpc<{ ok: boolean; error?: string }>("create_unit", { p_name: name, p_city: city, p_address: address });
      if (!r.ok) return toast.error(unitError(r.error ?? ""));
      // atualiza o valor da assinatura (se já houver uma)
      await supabase.functions.invoke("billing-checkout", { body: { action: "sync" } }).catch(() => null);
      toast.success("Unidade criada. Troque para ela no seletor do topo.");
      setName(""); setCity(""); setAddress("");
      await units.reload(true);
      refresh();
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setBusy(false);
    }
  };

  const cost = extraUnitsText(units.data?.length ?? 1);
  return (
    <section className="card space-y-4 p-5 sm:p-6" aria-labelledby="units-title">
      <div>
        <h2 id="units-title" className="flex items-center gap-2 text-lg font-bold"><Building2 className="h-5 w-5 text-brand-500" /> Unidades</h2>
        <p className="text-sm text-ink-500">Todas as unidades usam o mesmo programa de selos e as mesmas recompensas. Cada uma tem seu QR, sua equipe e seus relatórios.</p>
      </div>
      <ul className="space-y-2">
        {(units.data ?? []).map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-ink-50 px-4 py-3">
            <span className="min-w-0 flex-1 truncate font-semibold">{u.name}{u.city ? <span className="font-normal text-ink-400"> · {u.city}</span> : null}</span>
            {u.is_primary && <Badge tone="brand">Principal</Badge>}
            {u.is_current && <Badge tone="ok">Aberta agora</Badge>}
          </li>
        ))}
      </ul>
      {cost && <p className="text-sm text-ink-600">{cost}</p>}
      <form onSubmit={create} className="grid gap-3 sm:grid-cols-3">
        <Field label="Nome da unidade" htmlFor="un-name"><input id="un-name" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Sabor Real Centro" /></Field>
        <Field label="Cidade" htmlFor="un-city"><input id="un-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="Endereço" htmlFor="un-addr"><input id="un-addr" className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
        <div><Button type="submit" loading={busy} icon={<Plus className="h-5 w-5" />}>Adicionar unidade</Button></div>
      </form>
    </section>
  );
}
