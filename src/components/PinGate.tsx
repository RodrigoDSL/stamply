import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Delete, Lock, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { isAdmin } from "@/lib/access";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { techError } from "@/lib/errors";
import { cn, plural } from "@/lib/format";
import { counterSession, IDLE_MS, onCounterChange, pinStore, rawSession, setCounterSession, setPinStore, type CounterPerson, type CounterSession } from "@/lib/counter";
import { Button, EmptyState, LoadError, Skeleton } from "@/components/ui";

const COUNTER_PATHS = ["/restaurant/caixa", "/restaurant/qr-venda", "/restaurant/validar"];
type LoginResult = { ok: boolean; error?: string; left?: number; locked_until?: string } & Partial<CounterSession>;

function useCounter() {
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

/** Aparelho do balcão com PIN ligado: as telas do caixa só abrem depois de a pessoa se identificar. */
export function PinGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { on, person } = useCounter();
  const token = person?.token;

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

  if (!on || !COUNTER_PATHS.includes(pathname.replace(/\/+$/, ""))) return <>{children}</>;
  if (!person) return <PinPad />;
  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-3 rounded-2xl bg-ink-900 px-4 py-3 text-white">
        <p className="min-w-0 truncate"><span className="text-white/70">Atendendo: </span><b>{person.name}</b></p>
        <button type="button" onClick={() => leave(token)} className="min-h-[40px] shrink-0 rounded-xl bg-white/10 px-4 text-sm font-semibold hover:bg-white/20">Trocar pessoa</button>
      </div>
      {children}
    </>
  );
}

function PinPad() {
  const { restaurant, role } = useAuth();
  const nav = useNavigate();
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
      if (r.ok) return setCounterSession({ id: r.id!, name: r.name!, token: r.token!, expires_at: r.expires_at!, store: restaurant!.id });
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
                  <span className="min-w-0 truncate">{p.name}</span>
                  {p.locked && <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-bad"><Lock className="h-4 w-4" /> Bloqueado</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {isAdmin(role) && (
        <div className="mt-8 flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => setPinStore(null)}>Parar de pedir PIN neste aparelho</Button>
          <Button variant="ghost" onClick={() => nav("/restaurant/equipe")}>Abrir Equipe</Button>
        </div>
      )}
    </div>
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
          {isAdmin(role) && has ? " Neste aparelho você está com a sua conta, que abre o painel inteiro. No tablet da loja, prefira entrar com um login de Caixa." : ""}
        </p>
      </div>
      {has
        ? <Button onClick={() => { setPinStore(restaurant!.id); toast.success("Este aparelho agora pede o PIN."); }}>Pedir PIN neste aparelho</Button>
        : <Button variant="soft" onClick={() => nav("/restaurant/equipe")}>Cadastrar pessoas</Button>}
    </section>
  );
}

