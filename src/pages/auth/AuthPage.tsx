import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { usePartnerArea } from "@/lib/area";
import { readReferral } from "@/lib/referral";
import { safeNext } from "@/lib/safeNext";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, Eye, EyeOff, Store, UserRound } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { fetchRole, useAuth } from "@/auth/AuthProvider";
import { homeFor } from "@/auth/guards";
import { APP_URL, CATEGORIES } from "@/lib/config";
import { techError } from "@/lib/errors";
import { Button, Field, FullScreenLoader, Segmented } from "@/components/ui";
import { Logo } from "@/components/Logo";
import type { Role } from "@/lib/types";

type Mode = "login" | "signup";

export default function AuthPage({ kind, initialMode = "login" }: { kind: Role; initialMode?: Mode }) {
  const isRest = kind === "restaurant";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  // indicação: ?ref=CODIGO&loja=slug (só no cadastro de cliente)
  const referral = isRest ? null : readReferral(params.toString());
  const nav = useNavigate();
  const { user, role, loading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [restName, setRestName] = useState("");
  const [category, setCategory] = useState(isRest ? "Restaurantes" : "");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => setMode(initialMode), [initialMode]);

  if (loading) return <FullScreenLoader />;
  if (user && role && !busy) return <Navigate to={role === kind && next ? next : homeFor(role)} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        const r = await fetchRole(data.user.id);
        if (!r) {
          await supabase.auth.signOut();
          throw new Error("Invalid login credentials");
        }
        // Cada conta vai sempre para a própria área, seja qual for a porta de entrada.
        // Não mostramos o tipo da conta em mensagem: quem entrou pelo login "errado" só é levado ao lugar certo.
        // O "next" só vale quando a conta é do tipo desta tela (evita abrir rota de outra área).
        const fits = r === kind || (kind === "restaurant" && (r === "staff" || r === "manager"));
        nav(fits && next ? next : homeFor(r), { replace: true });
        return;
      } else {
        if (password.length < 8) throw new Error("Password should be at least 8 characters");
        const meta: Record<string, unknown> = isRest
          ? { account_type: "restaurant", full_name: name.trim(), restaurant_name: restName.trim(), category, city: city.trim(), phone: phone.trim() }
          : { account_type: "customer", full_name: name.trim(), phone: phone.trim(), marketing_opt_in: optIn,
              ...(referral ? { ref_code: referral.ref, ref_store: referral.loja } : {}) };
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: meta, emailRedirectTo: `${APP_URL}${isRest ? "/restaurant/login" : "/login"}` }
        });
        if (error) throw error;
        if (!data.session) {
          setSent(true);
          return;
        }
        toast.success(isRest ? "Restaurante criado! Vamos preparar sua loja." : "Conta criada! Bem-vindo ao Stamply.");
        nav(isRest ? "/restaurant" : next ?? "/app", { replace: true });
      }
    } catch (e2) {
      setErr(techError(e2));
    } finally {
      setBusy(false);
    }
  };

  const formBody = (
    <>
                {sent ? (
                  <div className="py-4 text-center">
                    <p className="font-display text-xl font-bold">Confira seu e-mail</p>
                    <p className="mt-2 text-ink-500">Enviamos um link para <b>{email}</b>. Confirme e depois entre aqui.</p>
                    <Button className="mt-6 w-full" onClick={() => { setSent(false); setMode("login"); }}>Ir para o login</Button>
                  </div>
                ) : (
                  <>
                    <div className="mb-5">
                      <Segmented value={mode} onChange={(m) => { setMode(m); setErr(null); }} options={[{ value: "login", label: "Entrar" }, { value: "signup", label: "Criar conta" }]} />
                    </div>
                    <form onSubmit={submit} className="space-y-4" noValidate>
                      {mode === "signup" && (
                        <>
                          {isRest && (
                            <Field label="Nome do restaurante" htmlFor="rn">
                              <input id="rn" className="input" required maxLength={80} value={restName} onChange={(e) => setRestName(e.target.value)} placeholder="Ex.: Café Grão Fino" />
                            </Field>
                          )}
                          <Field label={isRest ? "Seu nome (responsável)" : "Seu nome"} htmlFor="nm">
                            <input id="nm" className="input" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                          </Field>
                          {isRest && (
                            <div className="grid grid-cols-2 gap-3">
                              <Field label="Categoria" htmlFor="cat">
                                <select id="cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                                </select>
                              </Field>
                              <Field label="Cidade" htmlFor="ct">
                                <input id="ct" className="input" value={city} onChange={(e) => setCity(e.target.value)} />
                              </Field>
                            </div>
                          )}
                          {referral && (
                            <p role="status" className="rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
                              Você foi indicado por um amigo: ganhe selos extras na primeira compra nesta loja.
                            </p>
                          )}
                          <Field label="Celular (WhatsApp)" htmlFor="ph" hint={isRest ? undefined : "Opcional"}>
                            <input id="ph" className="input" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 99999-0000" />
                          </Field>
                        </>
                      )}
                      <Field label="E-mail" htmlFor="em">
                        <input id="em" className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                      </Field>
                      <Field label="Senha" htmlFor="pw" hint={mode === "signup" ? "Mínimo de 8 caracteres" : undefined}>
                        <div className="relative">
                          <input id="pw" className="input pr-12" type={show ? "text" : "password"} required minLength={8}
                            autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
                          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-xl text-ink-400" aria-label={show ? "Ocultar senha" : "Mostrar senha"}>
                            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                      </Field>
                      {mode === "signup" && !isRest && (
                        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-600">
                          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-500" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
                          Aceito receber ofertas das lojas onde junto selos por WhatsApp e e-mail.
                        </label>
                      )}
                      {err && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{err}</p>}
                      <Button type="submit" size="lg" className="w-full" loading={busy} variant="primary">
                        {mode === "login" ? "Entrar" : isRest ? "Criar restaurante" : "Criar conta"}
                      </Button>
                      {mode === "signup" && (
                        <p className="text-center text-xs text-ink-400">
                          Ao criar a conta você aceita os <Link to="/termos" className="underline">Termos de uso</Link> e a <Link to="/privacidade" className="underline">Política de privacidade</Link>.
                        </p>
                      )}
                      {mode === "login" && (
                        <Link to={`/esqueci-senha?tipo=${kind}`} className="block text-center text-sm font-semibold text-brand-600 hover:underline">
                          Esqueci minha senha
                        </Link>
                      )}
                    </form>
                  </>
                )}
    </>
  );

  if (isRest) return <PartnerShell mode={mode}>{formBody}</PartnerShell>;
  return <CustomerShell mode={mode}>{formBody}</CustomerShell>;
}

/** App do cliente: a própria tela é uma cartela de selos, no laranja da marca. */
function CustomerShell({ mode, children }: { mode: Mode; children: ReactNode }) {
  return (
    <div className="relative min-h-[100svh] overflow-hidden bg-brand-500 text-navy">
      <div className="bg-dots-head absolute inset-0 opacity-70" aria-hidden />
      <div className="relative mx-auto grid min-h-[100svh] max-w-6xl items-center gap-10 px-5 py-8 lg:grid-cols-[1fr_440px] lg:gap-16">
        <div className="flex flex-col gap-8 lg:h-full lg:justify-between lg:py-6">
          <Link to="/" aria-label="Stamply, início"><Logo light /></Link>
          <div>
            <h2 className="max-w-[12ch] font-display text-[40px] font-extrabold leading-[.98] tracking-[-.03em] text-navy lg:text-[68px]">
              {mode === "login" ? "Seus selos estão te esperando." : "Ganhe prêmios nas lojas que você ama."}
            </h2>
            <p className="mt-4 max-w-[36ch] text-lg text-navy/80">Leia o QR no caixa, acompanhe cada cartela e resgate sem papel.</p>
            {/* cartela decorativa: 7 de 10 */}
            <div className="mt-8 hidden max-w-[300px] grid-cols-5 gap-2.5 lg:grid" aria-hidden>
              {Array.from({ length: 10 }).map((_, i) => (
                <span key={i} className={i < 7 ? "grid aspect-square place-items-center rounded-full bg-navy text-brand-400" : "aspect-square rounded-full border-2 border-dashed border-navy/30"}
                  style={{ transform: `rotate(${((i * 37) % 17) - 8}deg)` }}>
                  {i < 7 && <Check className="h-1/2 w-1/2" strokeWidth={3.5} />}
                </span>
              ))}
            </div>
          </div>
          <p className="hidden text-sm text-navy/60 lg:block">Grátis para clientes, sempre.</p>
        </div>

        <motion.div initial={{ opacity: 0, y: 16, rotate: -1 }} animate={{ opacity: 1, y: 0, rotate: 0 }} className="ticket-wrap w-full">
          <div className="ticket bg-white px-6 pb-8 pt-7 sm:px-8" style={{ ["--notch-y" as string]: "92px" }}>
            <div className="mb-6 flex h-[50px] items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-500 text-navy"><UserRound className="h-6 w-6" /></div>
              <div>
                <h1 className="text-2xl font-bold">Área do cliente</h1>
                <p className="text-sm text-ink-400">{mode === "login" ? "Entre para ver seus selos" : "Crie sua conta em 1 minuto"}</p>
              </div>
            </div>
            <div className="mb-6 border-t-2 border-dashed border-ink-100" />
            {children}
          </div>
          <p className="mt-6 text-center text-sm text-navy/80">
            Tem um restaurante? <Link to="/restaurant/login" className="font-semibold text-navy underline">Acesse o Portal do Parceiro</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}

/** Portal do Parceiro: painel escuro de trabalho, com os números que importam ao lado. */
function PartnerShell({ mode, children }: { mode: Mode; children: ReactNode }) {
  usePartnerArea();
  return (
    <div className="dark min-h-[100svh] bg-[#0B1020] text-white lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(420px,1fr)]">
      <div className="relative hidden overflow-hidden border-r border-white/10 p-14 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-[.35] [background-image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] [background-size:40px_40px]" aria-hidden />
        <Link to="/" className="relative inline-flex items-center gap-2.5">
          <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg font-extrabold">Stamply</span>
          <span className="rounded-md bg-[#6366F1]/20 px-2 py-0.5 text-xs font-semibold text-[#A5B4FC]">Parceiros</span>
        </Link>
        <div className="relative max-w-xl">
          <h2 className="text-5xl font-bold leading-[1.05] text-white">Clientes que voltam, medidos de verdade.</h2>
          <p className="mt-4 max-w-[44ch] text-lg text-ink-300">QR de venda, Modo Caixa, campanhas, clientes em risco, NPS e segurança dos selos num só painel.</p>
          <dl className="mt-10 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10" aria-label="Exemplo de painel">
            {[["Selos hoje", "128"], ["Taxa de retorno", "38%"], ["NPS", "62"]].map(([l, v]) => (
              <div key={l} className="bg-[#0F172A] p-5">
                <dt className="text-xs text-ink-400">{l}</dt>
                <dd className="mt-1 text-3xl font-bold tabular-nums text-white">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-px flex h-28 items-end gap-1 rounded-b-xl border border-t-0 border-white/10 bg-[#0F172A] px-5 pb-4 pt-3" aria-hidden>
            {[30, 45, 38, 60, 52, 75, 68, 90, 72, 84, 96, 80, 88, 70, 92].map((h, n) => (
              <span key={n} className="flex-1 rounded-t-sm bg-[#818CF8]" style={{ height: `${h}%`, opacity: 0.4 + n / 25 }} />
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-500">Dados de exemplo</p>
        </div>
        <p className="relative text-xs text-ink-500">© Stamply · Portal do Parceiro</p>
      </div>

      <div className="flex min-h-[100svh] flex-col px-5 py-8 sm:px-10">
        <Link to="/" className="inline-flex items-center gap-2.5 lg:hidden">
          <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg font-extrabold">Stamply</span>
          <span className="rounded-md bg-[#6366F1]/20 px-2 py-0.5 text-xs font-semibold text-[#A5B4FC]">Parceiros</span>
        </Link>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto my-auto w-full max-w-[400px] py-10">
          <div className="mb-7 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-[#6366F1] text-white"><Store className="h-5 w-5" /></div>
            <div>
              <h1 className="text-2xl font-bold text-white">Área do restaurante</h1>
              <p className="text-sm text-ink-400">{mode === "login" ? "Acesse o painel da sua loja" : "Cadastre sua loja: 14 dias grátis"}</p>
            </div>
          </div>
          <div className="partner-form">{children}</div>
          <p className="mt-8 text-center text-sm text-ink-400">
            É cliente? <Link to="/login" className="font-semibold text-[#A5B4FC] hover:underline">Entre no app do cliente</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
