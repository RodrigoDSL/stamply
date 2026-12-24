import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { APP_URL } from "@/lib/config";
import { techError } from "@/lib/errors";
import { Button, Field } from "@/components/ui";
import { CustomerShell, PartnerShell } from "@/components/auth/AuthShells";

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

  const Shell = isRest ? PartnerShell : CustomerShell;
  return (
    <Shell title={sent ? "Verifique seu e-mail" : "Esqueci minha senha"}
      subtitle={sent ? undefined : `Informe o e-mail da sua conta ${isRest ? "de restaurante" : "de cliente"} e enviaremos um link para redefinir.`}
      footer={<Link to={isRest ? "/restaurant/login" : "/login"} className="font-semibold text-brand-700 underline underline-offset-2">Voltar ao login</Link>}>
      {sent ? (
        <p className="flex items-start gap-3 text-ink-600">
          <MailCheck className="h-7 w-7 shrink-0 text-brand-600" aria-hidden />
          <span>Se existir uma conta com <b>{email}</b>, você vai receber um link para criar uma nova senha.</span>
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="E-mail" htmlFor="em">
            <input id="em" type="email" required className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {err && <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{err}</p>}
          <Button type="submit" className="w-full" size="lg" loading={busy}>Enviar link</Button>
        </form>
      )}
    </Shell>
  );
}
