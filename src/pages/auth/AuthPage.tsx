import { useEffect, useState, type FormEvent } from "react";
import { readReferral } from "@/lib/referral";
import { safeNext } from "@/lib/safeNext";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { fetchRole, useAuth } from "@/auth/AuthProvider";
import { homeFor } from "@/auth/guards";
import { doorOf, loginOf, roleAt } from "@/lib/door";
import { APP_URL, CATEGORIES } from "@/lib/config";
import { techError } from "@/lib/errors";
import { signupProblem } from "@/lib/signup";
import { Button, Field, FullScreenLoader } from "@/components/ui";
import { CustomerShell, PartnerShell } from "@/components/auth/AuthShells";
import { cn } from "@/lib/format";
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
  const { user, role, roles, loading, signOut } = useAuth();

  // quem veio da outra porta já traz o e-mail digitado
  const [email, setEmail] = useState<string>((useLocation().state as { email?: string } | null)?.email ?? "");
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
  // a senha estava certa, mas a conta é da outra área
  const [wrongDoor, setWrongDoor] = useState(false);

  useEffect(() => setMode(initialMode), [initialMode]);

  if (loading) return <FullScreenLoader />;
  const mine = isRest ? "restaurant" : "customer";
  const other = isRest ? "customer" : "restaurant";
  // já existe uma conta aberta: a da área certa segue; a da outra área não passa por esta porta
  const openOther = !busy && !!user && !!role && !roleAt(roles ?? [role], mine);
  if (user && role && !busy && !openOther) return <Navigate to={next ?? homeFor(roleAt(roles ?? [role], mine))} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = signupProblem({ mode, store: isRest, storeName: restName, name, email, password });
    if (problem) return setErr(problem);
    setErr(null);
    setBusy(true);
    try {
      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        const r = await fetchRole(data.user.id, mine);
        if (!r) {
          await supabase.auth.signOut();
          throw new Error("Invalid login credentials");
        }
        // Cada porta só aceita a própria conta. O aviso só aparece depois da senha certa,
        // então não revela a estranhos que tipo de conta existe em um e-mail.
        if (doorOf(r) !== mine) {
          // só neste aparelho: a pessoa pode estar com a conta aberta em outro
          await supabase.auth.signOut({ scope: "local" });
          setPassword("");
          setWrongDoor(true);
          return;
        }
        nav(next ?? homeFor(r), { replace: true });
        return;
      } else {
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
        toast.success(isRest ? "Loja criada! Vamos deixar tudo pronto." : "Conta criada! Bem-vindo ao Stamply.");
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
                {openOther || wrongDoor ? (
                  <div role="alert" className="py-2">
                    <p className="font-display text-xl font-bold">{isRest ? "Esta conta é de cliente" : "Esta conta é de loja"}</p>
                    <p className="mt-2 text-ink-600">
                      {openOther
                        ? isRest ? "Há uma conta de cliente aberta neste navegador. Para entrar com a loja, saia dela primeiro." : "Há uma conta de loja aberta neste navegador. Para entrar como cliente, saia dela primeiro."
                        : isRest ? "O painel é só para donos e equipe da loja. Entre pelo app do cliente para ver seus selos." : "O app do cliente é só para quem junta selos. Entre pela página de parceiros para abrir o painel."}
                    </p>
                    {openOther ? (
                      <div className="mt-6 space-y-3">
                        <Button className="w-full" size="lg" onClick={() => signOut()}>{isRest ? "Sair e entrar com a loja" : "Sair e entrar como cliente"}</Button>
                        <Button className="w-full" variant="ghost" onClick={() => nav(homeFor(role), { replace: true })}>{isRest ? "Voltar para o app do cliente" : "Voltar para o painel da loja"}</Button>
                      </div>
                    ) : (
                      <div className="mt-6 space-y-3">
                        <Button className="w-full" size="lg" onClick={() => nav(loginOf(other), { state: { email: email.trim() } })}>{isRest ? "Ir para o login do cliente" : "Ir para o login da loja"}</Button>
                        <Button className="w-full" variant="ghost" onClick={() => { setWrongDoor(false); setEmail(""); }}>Usar outro e-mail</Button>
                      </div>
                    )}
                  </div>
                ) : sent ? (
                  <div className="py-4 text-center">
                    <p className="font-display text-xl font-bold">Confira seu e-mail</p>
                    <p className="mt-2 text-ink-500">Enviamos um link para <b>{email}</b>. Confirme e depois entre aqui.</p>
                    <Button className="mt-6 w-full" onClick={() => { setSent(false); setMode("login"); }}>Ir para o login</Button>
                  </div>
                ) : (
                  <>
                    <div className="mb-6">
                      <AuthTabs mode={mode} onChange={(m) => { setMode(m); setErr(null); }} />
                    </div>
                    <form onSubmit={submit} className="space-y-4" noValidate>
                      {mode === "signup" && (
                        <>
                          {isRest && (
                            <Field label="Nome da loja" htmlFor="rn">
                              <input id="rn" className="input" required maxLength={80} value={restName} onChange={(e) => setRestName(e.target.value)} placeholder="Ex.: Café Grão Fino" />
                            </Field>
                          )}
                          <Field label={isRest ? "Seu nome (responsável)" : "Seu nome"} htmlFor="nm">
                            <input id="nm" className="input" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                          </Field>
                          {isRest && (
                            <div className="grid gap-4 sm:grid-cols-2 sm:gap-3">
                              <Field label="Categoria" htmlFor="cat">
                                <select id="cat" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                                </select>
                              </Field>
                              <Field label="Cidade (opcional)" htmlFor="ct">
                                <input id="ct" className="input" value={city} onChange={(e) => setCity(e.target.value)} />
                              </Field>
                            </div>
                          )}
                          {referral && (
                            <p role="status" className="rounded-2xl bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
                              Você foi indicado por um amigo: ganhe selos extras na primeira compra nesta loja.
                            </p>
                          )}
                          <Field label="Celular (WhatsApp)" htmlFor="ph" hint="Opcional">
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
                          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-xl text-ink-500" aria-label={show ? "Ocultar senha" : "Mostrar senha"}>
                            {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                          </button>
                        </div>
                      </Field>
                      {mode === "signup" && !isRest && (
                        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-600">
                          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-brand-500" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
                          Aceito receber ofertas das lojas onde junto selos por aviso no celular, WhatsApp e e-mail.
                        </label>
                      )}
                      {err && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{err}</p>}
                      <Button type="submit" size="lg" className="w-full" loading={busy} variant="primary">
                        {mode === "login" ? "Entrar" : isRest ? "Criar loja" : "Criar conta"}
                      </Button>
                      {mode === "signup" && (
                        <p className="text-center text-xs text-ink-500">
                          Ao criar a conta você aceita os <Link to="/termos" className="underline">Termos de uso</Link> e a <Link to="/privacidade" className="underline">Política de privacidade</Link>.
                        </p>
                      )}
                      {mode === "login" && (
                        <Link to={`/esqueci-senha?tipo=${kind}`} className="block text-center text-sm font-semibold text-brand-700 hover:underline">
                          Esqueci minha senha
                        </Link>
                      )}
                    </form>
                  </>
                )}
    </>
  );

  const login = mode === "login";
  if (isRest) {
    return (
      <PartnerShell storeName={login ? undefined : restName}
        title={login ? "Entre no painel da loja" : "Cadastre sua loja"}
        subtitle={login ? "Para donos, gerentes e equipe do caixa." : "14 dias grátis para testar."}
        footer={<>É cliente? <Link to="/login" className="font-semibold text-brand-700 underline underline-offset-2">Entre no app do cliente</Link></>}>
        {formBody}
      </PartnerShell>
    );
  }
  return (
    <CustomerShell title={login ? "Entre para ver seus selos" : "Crie sua conta grátis"}
      subtitle={login ? undefined : "Um cartão para cada loja, sem papel."}>
      {formBody}
    </CustomerShell>
  );
}

function AuthTabs({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div role="tablist" className="grid grid-cols-2 border-b-2 border-ink-100">
      {([["login", "Entrar"], ["signup", "Criar conta"]] as const).map(([v, label]) => (
        <button key={v} type="button" role="tab" aria-selected={mode === v} onClick={() => onChange(v)}
          className={cn("-mb-0.5 min-h-[46px] border-b-[3px] font-semibold", mode === v ? "border-brand-600 text-navy" : "border-transparent text-ink-500 hover:text-navy")}>
          {label}
        </button>
      ))}
    </div>
  );
}
