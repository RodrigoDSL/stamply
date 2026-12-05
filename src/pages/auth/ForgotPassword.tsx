import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { APP_URL } from "@/lib/config";
import { techError } from "@/lib/errors";
import { Button, Field, Page } from "@/components/ui";
import { Logo } from "@/components/Logo";

export default function ForgotPassword() {
  const [params] = useSearchParams();
  const isRest = params.get("tipo") === "restaurant";
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${APP_URL}/redefinir-senha?tipo=${isRest ? "restaurant" : "customer"}`
    });
    setBusy(false);
    // por segurança, mostramos a mesma mensagem exista ou não a conta
    if (error && !/not found/i.test(error.message)) setErr(techError(error));
    else setSent(true);
  };

  return (
    <div className="grid min-h-[100svh] place-items-center bg-ink-50 p-4">
      <Page className="w-full max-w-md">
        <Link to="/" className="mb-6 inline-block"><Logo /></Link>
        <div className="card p-6 sm:p-8">
          {sent ? (
            <div className="text-center">
              <MailCheck className="mx-auto h-12 w-12 text-brand-500" />
              <h1 className="mt-3 text-2xl font-bold">Verifique seu e-mail</h1>
              <p className="mt-2 text-ink-500">Se existir uma conta com <b>{email}</b>, você vai receber um link para criar uma nova senha.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <h1 className="text-2xl font-bold">Esqueci minha senha</h1>
              <p className="text-ink-500">Informe o e-mail da sua conta {isRest ? "de restaurante" : "de cliente"} e enviaremos um link para redefinir.</p>
              <Field label="E-mail" htmlFor="em">
                <input id="em" type="email" required className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              {err && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}
              <Button type="submit" className="w-full" size="lg" loading={busy}>Enviar link</Button>
            </form>
          )}
          <Link to={isRest ? "/restaurant/login" : "/login"} className="mt-6 block text-center text-sm font-semibold text-brand-600">Voltar ao login</Link>
        </div>
      </Page>
    </div>
  );
}
