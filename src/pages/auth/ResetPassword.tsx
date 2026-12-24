import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { techError } from "@/lib/errors";
import { Button, Field, Spinner } from "@/components/ui";
import { CustomerShell, PartnerShell } from "@/components/auth/AuthShells";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const isRest = params.get("tipo") === "restaurant";
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    // o link do e-mail abre uma sessão de recuperação
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") setReady(true);
    });
    supabase.auth.getSession().then(({ data: d }) => d.session && setReady(true));
    const t = setTimeout(() => setInvalid((v) => v || (!document.location.hash.includes("access_token") && !document.location.search.includes("code="))), 4000);
    return () => {
      data.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (pw.length < 8) return setErr("A senha precisa ter pelo menos 8 caracteres.");
    if (pw !== pw2) return setErr("As senhas não conferem.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(techError(error));
    toast.success("Senha alterada!");
    await supabase.auth.signOut();
    nav(isRest ? "/restaurant/login" : "/login", { replace: true });
  };

  const Shell = isRest ? PartnerShell : CustomerShell;
  return (
    <Shell title="Criar nova senha">
      {!ready ? (
        invalid ? (
          <p className="text-ink-600">Este link é inválido ou expirou. <Link className="font-semibold text-brand-700 underline underline-offset-2" to={`/esqueci-senha?tipo=${isRest ? "restaurant" : "customer"}`}>Pedir um novo</Link>.</p>
        ) : (
          <div className="flex justify-center py-6"><Spinner /></div>
        )
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nova senha" htmlFor="p1" hint="Mínimo de 8 caracteres">
            <input id="p1" type="password" className="input" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="Repita a senha" htmlFor="p2">
            <input id="p2" type="password" className="input" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </Field>
          {err && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{err}</p>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>Salvar senha</Button>
        </form>
      )}
    </Shell>
  );
}
