import { useState, type FormEvent } from "react";
import { UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { Badge, Button } from "@/components/ui";

type StaffRow = { id: string; email: string; user_id: string | null; accepted_at: string | null; created_at: string };

/** Configurações → Equipe: o dono convida funcionários do caixa e remove o acesso. */
export function StaffSection() {
  const { restaurant } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useLoad(async () => {
    const { data, error } = await supabase.from("restaurant_staff").select("id, email, user_id, accepted_at, created_at")
      .eq("restaurant_id", restaurant!.id).is("revoked_at", null).order("created_at");
    if (error) throw error;
    return (data ?? []) as StaffRow[];
  }, [restaurant?.id]);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("invite-staff", { body: { email: email.trim() } });
      if (error) throw error;
      if (!data?.ok) return toast.error(data?.message ?? "Não foi possível convidar.");
      toast.success(data.existing_account
        ? "Pronto! Essa pessoa já tem conta: é só entrar pelo login de restaurantes."
        : "Convite enviado! A pessoa recebe um e-mail para criar a senha.");
      setEmail("");
      list.reload(true);
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: StaffRow) => {
    if (!window.confirm(`Remover o acesso de ${row.email}? A pessoa deixa de gerar QR e validar resgates na hora.`)) return;
    const { error } = await supabase.from("restaurant_staff").update({ revoked_at: new Date().toISOString() }).eq("id", row.id);
    if (error) return toast.error(techError(error));
    toast.success("Acesso removido.");
    list.reload(true);
  };

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Equipe do caixa</h2>
        <p className="mt-1 text-sm text-ink-400">Funcionários só geram QR de venda e validam resgates. Não veem clientes, campanhas, números nem configurações.</p>
      </div>
      <form onSubmit={invite} className="flex flex-col gap-2 sm:flex-row">
        <input type="email" className="input flex-1" placeholder="email@dofuncionario.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail do funcionário" maxLength={254} />
        <Button type="submit" loading={busy} icon={<UserPlus className="h-5 w-5" />}>Convidar</Button>
      </form>
      {list.data && list.data.length > 0 ? (
        <ul className="divide-y divide-ink-100">
          {list.data.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span className="min-w-0 flex-1 truncate">{s.email}</span>
              {s.user_id ? <Badge tone="ok">Ativo</Badge> : <Badge tone="warn">Convite pendente</Badge>}
              <button type="button" onClick={() => remove(s)} className="grid h-10 w-10 place-items-center rounded-xl text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${s.email}`}>
                <UserMinus className="h-5 w-5" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !list.loading && <p className="text-sm text-ink-400">Ninguém na equipe ainda.</p>
      )}
    </section>
  );
}
