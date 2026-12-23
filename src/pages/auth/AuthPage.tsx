import { useEffect, useState, type FormEvent } from "react";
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

  return (
    <div className={isRest ? "min-h-[100svh] bg-ink-800" : "min-h-[100svh] bg-ink-50"}>
      <div className="mx-auto grid min-h-[100svh] max-w-6xl lg:grid-cols-2">
        <div className={`hidden flex-col justify-between p-12 lg:flex ${isRest ? "text-white" : ""}`}>
          <Link to="/"><Logo light={isRest} /></Link>
          <div>
            <h2 className={`text-5xl font-extrabold leading-[1.05] ${isRest ? "text-white" : ""}`}>
              {isRest ? "Clientes que voltam, medidos de verdade." : "Seus selos, sempre no bolso."}
            </h2>
            <p className={`mt-4 max-w-md text-lg ${isRest ? "text-white/70" : "text-ink-500"}`}>
              {isRest
                ? "Gere QR de venda, valide resgates em segundos e acompanhe retorno, horários e campanhas."
                : "Escaneie o QR no caixa, acompanhe cada cartão e resgate prêmios sem papel."}
            </p>
          </div>
          <p className={isRest ? "text-white/40" : "text-ink-300"}>© Stamply</p>
        </div>

        <div className="flex items-center justify-center p-4 sm:p-8">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
            <div className="mb-6 flex items-center justify-between lg:hidden">
              <Link to="/"><Logo light={isRest} /></Link>
            </div>
            <div className="ticket-wrap">
              <div className="ticket bg-white p-6 sm:p-8" style={{ ["--notch-y" as string]: "112px" }}>
                <div className="flex h-[64px] items-start gap-3">
                  <div className={`grid h-12 w-12 place-items-center rounded-2xl ${isRest ? "bg-ink-800 text-white" : "bg-brand-50 text-brand-600"}`}>
                    {isRest ? <Store className="h-6 w-6" /> : <UserRound className="h-6 w-6" />}
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold">{isRest ? "Área do restaurante" : "Área do cliente"}</h1>
                    <p className="text-sm text-ink-400">{mode === "login" ? "Entre na sua conta" : "Crie sua conta em 1 minuto"}</p>
                  </div>
                </div>
                <div className="-mx-6 mb-6 mt-4 border-t-2 border-dashed border-ink-100 sm:-mx-8" />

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
                      <Button type="submit" size="lg" className="w-full" loading={busy} variant={isRest ? "dark" : "primary"}>
                        {mode === "login" ? "Entrar" : isRest ? "Criar restaurante" : "Criar conta"}
                      </Button>
                      {mode === "login" && (
                        <Link to={`/esqueci-senha?tipo=${kind}`} className="block text-center text-sm font-semibold text-brand-600 hover:underline">
                          Esqueci minha senha
                        </Link>
                      )}
                    </form>
                  </>
                )}
              </div>
            </div>
            <p className={`mt-6 text-center text-sm ${isRest ? "text-white/70" : "text-ink-500"}`}>
              {isRest ? (
                <>É cliente? <Link to="/login" className="font-semibold text-brand-400">Entre no app do cliente</Link></>
              ) : (
                <>Tem um restaurante? <Link to="/restaurant/login" className="font-semibold text-brand-600">Acesse o painel</Link></>
              )}
            </p>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
