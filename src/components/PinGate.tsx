import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Delete, Lock, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { CARGO_LABEL, isAdmin } from "@/lib/access";
import { rpc, supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { cn, plural } from "@/lib/format";
import { counterSession, IDLE_MS, onCounterChange, pinStore, rawSession, setCounterSession, setPinStore, type CounterPerson, type CounterSession } from "@/lib/counter";
import { Button, EmptyState, Field, LoadError, Sheet, Skeleton } from "@/components/ui";

type LoginResult = { ok: boolean; error?: string; left?: number; locked_until?: string } & Partial<CounterSession>;

export function useCounter() {
  const { restaurant } = useAuth();
  const store = useSyncExternalStore(onCounterChange, pinStore);
  const raw = useSyncExternalStore(onCounterChange, rawSession);
  const on = !!restaurant && store === restaurant.id;
  const s = on ? counterSession(raw) : null;
  return { on, person: s?.store === restaurant?.id ? s : null };
}

/** Troca de pessoa: a tela volta aos nomes já; o banco encerra a identificação em seguida. */
function leave(token?: string) {
  setCounterSession(null);
  if (token) rpc("counter_logout", { p_token: token }).catch(() => undefined);
}

/** Com alguém identificado: volta aos nomes quando o aparelho fica parado ou o PIN ou o cargo muda. */
export function CounterWatch() {
  const token = useCounter().person?.token;
  // parado: volta aos nomes. Com um QR na tela esperando o cliente, espera ele terminar.
  useEffect(() => {
    if (!token) return;
    let last = Date.now();
    const touch = () => { last = Date.now(); };
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => {
      if (document.querySelector("[data-counter-busy]")) return touch();
      if (Date.now() - last >= IDLE_MS || !counterSession()) leave(token);
    }, 5_000);
    return () => { clearInterval(t); evs.forEach((e) => removeEventListener(e, touch)); };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    // o banco recusa quem foi removido ou trocou de cargo, e o rpc() volta aos nomes
    const t = setInterval(() => { rpc("counter_check").catch(() => undefined); }, 60_000);
    return () => clearInterval(t);
  }, [token]);
  return null;
}

/** Aparelho do balcão com PIN ligado: nada abre antes de a pessoa se identificar. */
export function PinGate({ children }: { children: ReactNode }) {
  const { on, person } = useCounter();
  if (!on) return <>{children}</>;
  if (!person) return <PinPad />;
  return (
    <>
      <CounterWatch />
      <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-ink-900 px-4 py-3 text-white">
        <p className="min-w-0 leading-tight"><span className="block truncate"><span className="text-white/70">Atendendo: </span><b>{person.name}</b></span><span className="block text-sm text-white/70">{CARGO_LABEL[person.role ?? "cashier"]}</span></p>
        <button type="button" onClick={() => leave(person.token)} className="min-h-[40px] shrink-0 rounded-xl bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">Trocar pessoa</button>
      </div>
      {children}
    </>
  );
}

function PinPad() {
  const { restaurant } = useAuth();
  const people = useLoad(() => rpc<CounterPerson[]>("counter_people_list"), [restaurant?.id]);
  const [who, setWho] = useState<CounterPerson | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const pick = (p: CounterPerson | null) => { setWho(p); setPin(""); setMsg(null); };
  const submit = async (p: CounterPerson, code: string) => {
    setBusy(true);
    try {
      const r = await rpc<LoginResult>("counter_login", { p_person: p.id, p_pin: code });
      if (r.ok) return setCounterSession({ id: r.id!, name: r.name!, token: r.token!, expires_at: r.expires_at!, store: restaurant!.id, role: r.role });
      if (r.error === "wrong_pin") setMsg(`PIN errado. ${r.left === 1 ? "Resta" : "Restam"} ${plural(r.left ?? 0, "tentativa", "tentativas")}.`);
      else if (r.error === "pin_locked") setMsg("Muitas tentativas. Espere 15 minutos ou peça ao dono um PIN novo.");
      else { pick(null); people.reload(true); }
    } catch (e) {
      setMsg(techError(e));
    } finally {
      setPin("");
      setBusy(false);
    }
  };
  const press = (d: string) => {
    if (!who || busy || pin.length >= 4) return;
    const next = pin + d;
    setMsg(null);
    setPin(next);
    if (next.length === 4) void submit(who, next);
  };

  // teclado do computador
  useEffect(() => {
    if (!who || busy) return;
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") setPin((v) => v.slice(0, -1));
      else if (e.key === "Escape") pick(null);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who, busy, pin]);

  if (who)
    return (
      <div className="mx-auto max-w-xs text-center">
        <button type="button" onClick={() => pick(null)} className="mb-4 inline-flex min-h-[44px] items-center gap-2 font-semibold text-muted"><ArrowLeft className="h-5 w-5" /> Outra pessoa</button>
        <h1>{who.name}</h1>
        <p className="mt-1 text-muted">Digite o seu PIN</p>
        <div className="mt-6 flex justify-center gap-4" role="img" aria-label={`${pin.length} de 4 números digitados`}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={cn("h-4 w-4 rounded-full", i < pin.length ? "bg-brand-500" : "bg-line")} />)}
        </div>
        <p className="mt-4 min-h-[48px] text-sm font-semibold text-bad" role="alert">{msg}</p>
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "x"].map((d, i) =>
            d === "" ? <span key={i} /> : (
              <button key={i} type="button" disabled={busy} aria-label={d === "x" ? "Apagar" : d}
                onClick={() => (d === "x" ? setPin((v) => v.slice(0, -1)) : press(d))}
                className="grid h-16 place-items-center rounded-2xl border border-line bg-surface font-display text-2xl font-bold active:bg-subtle disabled:opacity-50">
                {d === "x" ? <Delete className="h-6 w-6" /> : d}
              </button>
            )
          )}
        </div>
      </div>
    );

  return (
    <div>
      <h1>Quem está no caixa?</h1>
      <p className="mt-1 text-muted">Toque no seu nome e digite o PIN. Os selos e resgates ficam registrados no seu nome.</p>
      <div className="mt-6">
        {people.loading && !people.data ? <Skeleton className="h-32" /> : people.error && !people.data ? <LoadError onRetry={() => people.reload()} /> : !people.data?.length ? (
          <EmptyState icon={<UserRound />} title="Ninguém cadastrado no balcão" text="O dono cadastra o nome e o PIN de cada pessoa em Equipe." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {people.data.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => pick(p)} className="flex min-h-[84px] w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 text-left text-xl font-bold hover:border-brand-500">
                  <span className="min-w-0"><span className="block truncate">{p.name}</span><span className="block text-sm font-medium text-muted">{CARGO_LABEL[p.role ?? "cashier"]}</span></span>
                  {p.locked && <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-bad"><Lock className="h-4 w-4" /> Bloqueado</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <PinOff />
    </div>
  );
}

/** Desligar o PIN abre a conta do aparelho inteira: pede a senha dela. */
function PinOff() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const close = () => { setOpen(false); setPw(""); setMsg(null); };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: user?.email ?? "", password: pw });
      if (error) return setMsg(/invalid login/i.test(error.message) ? "Senha incorreta." : techError(error));
      setPinStore(null);
    } catch (err) {
      setMsg(techError(err));
    } finally {
      setPw("");
      setBusy(false);
    }
  };
  return (
    <>
      <Button className="mt-8" variant="ghost" onClick={() => setOpen(true)}>Parar de pedir PIN neste aparelho</Button>
      <Sheet open={open} onClose={close} title="Parar de pedir PIN">
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-muted">Sem o PIN, este aparelho abre tudo o que a conta da loja permite. Digite a senha da conta aberta nele.</p>
          <Field label="Senha da conta" htmlFor="pinoff"><input id="pinoff" type="password" autoComplete="off" required className="input" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          {msg && <p role="alert" className="text-sm font-semibold text-bad">{msg}</p>}
          <Button type="submit" className="w-full" loading={busy}>Parar de pedir PIN</Button>
        </form>
      </Sheet>
    </>
  );
}

/** No Modo Caixa: liga o PIN neste aparelho. Só aparece se houver gente cadastrada (ou para quem pode cadastrar). */
export function PinSetup() {
  const { restaurant, role } = useAuth();
  const nav = useNavigate();
  const { on } = useCounter();
  const people = useLoad(() => rpc<CounterPerson[]>("counter_people_list").catch(() => null), [restaurant?.id]);
  if (on || !Array.isArray(people.data) || (!people.data.length && role !== "restaurant")) return null;
  const has = people.data.length > 0;
  return (
    <section className="card mt-5 flex flex-wrap items-center justify-between gap-4 p-6">
      <div className="min-w-[220px] flex-1">
        <h2 className="text-lg font-bold">Várias pessoas neste aparelho?</h2>
        <p className="mt-1 text-sm text-muted">
          {has ? "Peça o PIN antes de atender: cada selo e resgate fica no nome de quem fez." : "Cadastre o nome e um PIN para cada pessoa. Assim, cada selo e resgate fica no nome de quem fez."}
          {isAdmin(role) && has ? " O atendente vê só o balcão; o gerente vê o painel. Para desligar, será preciso a senha da sua conta." : ""}
        </p>
      </div>
      {has
        ? <Button onClick={() => { setPinStore(restaurant!.id); toast.success("Este aparelho agora pede o PIN."); }}>Pedir PIN neste aparelho</Button>
        : <Button variant="soft" onClick={() => nav("/restaurant/equipe")}>Cadastrar pessoas</Button>}
    </section>
  );
}

