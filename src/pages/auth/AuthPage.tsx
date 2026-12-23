import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { usePartnerArea } from "@/lib/area";
import { readReferral } from "@/lib/referral";
import { safeNext } from "@/lib/safeNext";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Eye, EyeOff, Store, UserRound } from "lucide-react";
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
        // cada login só aceita o seu tipo de conta (funcionário entra pelo login de restaurantes)
        const fits = r === kind || (kind === "restaurant" && (r === "staff" || r === "manager"));
        if (!fits) {
          await supabase.auth.signOut();
          setErr(
            r === "restaurant" || r === "staff" || r === "manager"
              ? "Esta é uma conta de restaurante. Use o login de restaurantes."
              : "Esta é uma conta de cliente. Use o login de clientes."
          );
          return;
        }
        nav(next && r === kind ? next : homeFor(r), { replace: true });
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

/** App do cliente: cara de app de consumo, colorido, pensado para o celular. */
function CustomerShell({ mode, children }: { mode: Mode; children: ReactNode }) {
  return (
    <div className="min-h-[100svh] bg-white lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-600 to-rose-600 px-6 pb-16 pt-8 text-white lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div className="bg-dots-head absolute inset-0 opacity-60" aria-hidden />
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-rose-600/30" aria-hidden />
        <Link to="/" className="relative"><Logo light /></Link>
        <div className="relative mt-8 lg:mt-0">
          <h2 className="text-[34px] font-extrabold leading-[1.05] text-white lg:text-6xl">
            {mode === "login" ? "Que bom te ver de novo!" : "Ganhe prêmios nas lojas que você ama."}
          </h2>
          <p className="mt-3 max-w-md text-white/85 lg:text-lg">Junte selos no caixa, acompanhe seus cartões e resgate sem papel.</p>
          <ul className="mt-6 hidden gap-3 lg:flex">
            {[["☕", "Cafés"], ["🍕", "Pizzarias"], ["🍔", "Lanches"], ["🍦", "Doces"]].map(([e, t]) => (
              <li key={t} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/15 px-4 py-3 text-sm font-semibold backdrop-blur">
                <span className="text-2xl" aria-hidden>{e}</span>{t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative hidden text-white/60 lg:block">© Stamply</p>
      </div>

      <div className="relative -mt-8 rounded-t-[28px] bg-white px-5 pb-10 pt-7 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:rounded-none lg:p-12">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-md">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-brand-50 text-brand-600"><UserRound className="h-5 w-5" /></div>
            <div>
              <h1 className="text-2xl font-bold">Área do cliente</h1>
              <p className="text-sm text-ink-400">{mode === "login" ? "Entre na sua conta" : "Crie sua conta em 1 minuto"}</p>
            </div>
          </div>
          {children}
          <p className="mt-8 text-center text-sm text-ink-500">
            Tem um restaurante? <Link to="/restaurant/login" className="font-semibold text-brand-600">Acesse o Portal do Parceiro</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}

/** Portal do Parceiro: ferramenta de trabalho, sóbria, com o que o negócio ganha ao lado. */
function PartnerShell({ mode, children }: { mode: Mode; children: ReactNode }) {
  usePartnerArea();
  return (
    <div className="min-h-[100svh] bg-white lg:grid lg:grid-cols-[1fr_1.05fr]">
      <div className="flex min-h-[100svh] flex-col px-5 py-8 sm:px-10 lg:px-16">
        <Link to="/" className="inline-flex items-center gap-2.5">
          <img src="/icons/icon.svg" alt="" className="h-8 w-8" />
          <span className="font-display text-lg font-extrabold">Stamply</span>
          <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-brand-700">Parceiros</span>
        </Link>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-auto my-auto w-full max-w-[420px] py-10">
          <div className="mb-6 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-ink-900 text-white"><Store className="h-5 w-5" /></div>
            <div>
              <h1 className="text-2xl font-bold">Área do restaurante</h1>
              <p className="text-sm text-ink-400">{mode === "login" ? "Acesse o painel da sua loja" : "Cadastre sua loja e comece hoje"}</p>
            </div>
          </div>
          {children}
          <p className="mt-8 text-center text-sm text-ink-500">
            É cliente? <Link to="/login" className="font-semibold text-brand-600">Entre no app do cliente</Link>
          </p>
        </motion.div>
        <p className="text-xs text-ink-300">© Stamply · Portal do Parceiro</p>
      </div>

      <div className="relative hidden overflow-hidden bg-ink-950 p-14 text-white lg:flex lg:flex-col lg:justify-center">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" aria-hidden />
        <div className="absolute -bottom-40 left-0 h-96 w-96 rounded-full bg-brand-400/10 blur-3xl" aria-hidden />
        <div className="relative max-w-lg">
          <p className="text-sm font-bold uppercase tracking-[.18em] text-brand-300">Fidelidade que dá resultado</p>
          <h2 className="mt-3 text-5xl font-extrabold leading-[1.05] text-white">Clientes que voltam, medidos de verdade.</h2>
          <p className="mt-4 text-lg text-ink-300">Gere QR de venda, valide resgates em segundos e acompanhe retorno, horários e campanhas.</p>
          {/* vitrine ilustrativa do painel (não são dados reais) */}
          <div className="mt-10 rounded-xl border border-white/10 bg-white/5 p-5 backdrop-blur" aria-hidden>
            <div className="grid grid-cols-3 gap-3">
              {[["Selos hoje", "128"], ["Clientes ativos", "1.240"], ["Taxa de retorno", "38%"]].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-white/5 p-3">
                  <p className="text-[11px] text-ink-400">{l}</p>
                  <p className="mt-1 font-display text-2xl font-bold">{v}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex h-24 items-end gap-1.5">
              {[30, 45, 38, 60, 52, 75, 68, 90, 72, 84, 96, 80].map((h, n) => (
                <span key={n} className="flex-1 rounded-t bg-gradient-to-t from-brand-600 to-brand-400" style={{ height: `${h}%` }} />
              ))}
            </div>
            <p className="mt-2 text-[11px] text-ink-500">Exemplo de painel</p>
          </div>
        </div>
      </div>
    </div>
  );
}
