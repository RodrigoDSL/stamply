import { useState, type FormEvent } from "react";
import { UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { functionError } from "@/lib/functions";
import { Badge, Button } from "@/components/ui";

type StaffRole = "cashier" | "manager";
type StaffRow = { id: string; email: string; name: string | null; role: StaffRole; user_id: string | null; accepted_at: string | null; created_at: string };
const ROLE_LABEL: Record<StaffRole, string> = { cashier: "Atendente", manager: "Gerente" };

/** Equipe → login próprio (só o dono): convida caixa ou gerente, troca o papel e remove o acesso. */
export function StaffSection() {
  const { restaurant } = useAuth();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [newRole, setNewRole] = useState<StaffRole>("cashier");
  const [busy, setBusy] = useState(false);
  const list = useLoad(async () => {
    const { data, error } = await supabase.from("restaurant_staff").select("id, email, name, role, user_id, accepted_at, created_at")
      .eq("restaurant_id", restaurant!.id).is("revoked_at", null).order("created_at");
    if (error) throw error;
    return (data ?? []) as StaffRow[];
  }, [restaurant?.id]);

  const invite = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("invite-staff", { body: { email: email.trim(), role: newRole } });
      if (error) throw await functionError(error);
      if (!data?.ok) return toast.error(data?.message ?? "Não foi possível convidar.");
      toast.success(data.existing_account
        ? "Pronto! Essa pessoa já tem conta: é só entrar pela página de parceiros com a mesma senha."
        : "Convite enviado! A pessoa recebe um e-mail para criar a senha.");
      // o nome é complemento: se falhar, o convite já foi e dá para escrever depois na lista
      if (name.trim()) await supabase.from("restaurant_staff").update({ name: name.trim() })
        .eq("restaurant_id", restaurant!.id).eq("email", email.trim().toLowerCase()).is("revoked_at", null);
      setEmail("");
      setName("");
      list.reload(true);
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setBusy(false);
    }
  };

  const changeRole = async (row: StaffRow, role: StaffRole) => {
    const { error } = await supabase.from("restaurant_staff").update({ role }).eq("id", row.id);
    if (error) return toast.error(techError(error));
    toast.success(`${row.email} agora é ${ROLE_LABEL[role].toLowerCase()}.`);
    list.reload(true);
  };

  const rename = async (row: StaffRow, value: string) => {
    const v = value.trim() || null;
    if (v === row.name) return;
    const { error } = await supabase.from("restaurant_staff").update({ name: v }).eq("id", row.id);
    if (error) return toast.error(techError(error));
    toast.success("Nome salvo.");
    list.reload(true);
  };

  const remove = async (row: StaffRow) => {
    if (!window.confirm(`Remover o acesso de ${row.email}? A pessoa perde o acesso à loja na hora.`)) return;
    const { error } = await supabase.from("restaurant_staff").update({ revoked_at: new Date().toISOString() }).eq("id", row.id);
    if (error) return toast.error(techError(error));
    toast.success("Acesso removido.");
    list.reload(true);
  };

  return (
    <section className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-bold">Com login próprio</h2>
        <p className="mt-1 text-sm text-ink-400">Cada pessoa entra com o próprio e-mail e senha. <b>Atendente</b> só gera QR de venda e valida resgates. <b>Gerente</b> também cuida de clientes, recompensas, cardápio, campanhas, relatórios e dados da loja, mas não mexe na equipe nem desativa a loja. Quem trabalha em mais de uma unidade: convide o mesmo e-mail em cada uma.</p>
      </div>
      <form onSubmit={invite} className="grid gap-2 sm:grid-cols-2">
        <input className="input" placeholder="Nome" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do funcionário" maxLength={60} />
        <input type="email" className="input" placeholder="email@dofuncionario.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="E-mail do funcionário" maxLength={254} />
        <select className="input" value={newRole} onChange={(e) => setNewRole(e.target.value as StaffRole)} aria-label="Papel do convidado">
          <option value="cashier">Atendente</option>
          <option value="manager">Gerente</option>
        </select>
        <Button type="submit" loading={busy} icon={<UserPlus className="h-5 w-5" />}>Convidar</Button>
      </form>
      {list.data && list.data.length > 0 ? (
        <ul className="divide-y divide-ink-100">
          {list.data.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="w-full min-w-0">
                <input className="w-full rounded-lg bg-transparent font-semibold outline-none ring-brand-500 focus:ring-2" defaultValue={s.name ?? ""} placeholder="Escreva o nome" maxLength={60}
                  aria-label={`Nome de ${s.email}`} onBlur={(e) => rename(s, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
                <p className="truncate text-sm text-ink-500">{s.email}</p>
              </div>
              <select className="input w-auto py-1 text-sm" value={s.role} onChange={(e) => changeRole(s, e.target.value as StaffRole)} aria-label={`Papel de ${s.email}`}>
                <option value="cashier">Atendente</option>
                <option value="manager">Gerente</option>
              </select>
              {s.user_id ? <Badge tone="ok">Ativo</Badge> : <Badge tone="warn">Convite pendente</Badge>}
              <button type="button" onClick={() => remove(s)} className="ml-auto grid h-10 w-10 place-items-center rounded-xl text-ink-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remover ${s.email}`}>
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
