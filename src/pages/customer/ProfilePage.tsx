import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Cake, ChevronRight, KeyRound, LogOut, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { techError } from "@/lib/errors";
import { initials, shortDate } from "@/lib/format";
import { birthDateProblem, birthdayLabel } from "@/lib/automations";
import { Button, Field, Page, Sheet, Switch } from "@/components/ui";
import { InstallApp } from "@/components/InstallApp";
import { Appearance } from "@/components/Appearance";

export default function ProfilePage() {
  const { user, profile, refresh, signOut } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [birth, setBirth] = useState("");
  const [consent, setConsent] = useState(false);
  const [birthBusy, setBirthBusy] = useState(false);

  useEffect(() => {
    setName(profile?.full_name ?? "");
    setPhone(profile?.phone ?? "");
    setOptIn(profile?.marketing_opt_in ?? false);
    setBirth(profile?.birth_date ?? "");
    setConsent(!!profile?.birth_date_consent_at);
  }, [profile]);

  const saveBirth = async (e: FormEvent) => {
    e.preventDefault();
    const problem = birthDateProblem(birth);
    if (problem) return toast.error(problem);
    if (!consent) return toast.error("Marque a autorização para guardarmos a data.");
    setBirthBusy(true);
    const { error } = await supabase.from("profiles")
      .update({ birth_date: birth, birth_date_consent_at: profile?.birth_date_consent_at ?? new Date().toISOString() }).eq("id", user!.id);
    setBirthBusy(false);
    if (error) return toast.error(techError(error));
    toast.success("Aniversário salvo.");
    refresh();
  };

  const removeBirth = async () => {
    setBirthBusy(true);
    const { error } = await supabase.from("profiles").update({ birth_date: null, birth_date_consent_at: null }).eq("id", user!.id);
    setBirthBusy(false);
    if (error) return toast.error(techError(error));
    setBirth("");
    setConsent(false);
    toast.success("Data de nascimento apagada.");
    refresh();
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Informe seu nome.");
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ full_name: name.trim(), phone: phone.trim() || null, marketing_opt_in: optIn }).eq("id", user!.id);
    setSaving(false);
    if (error) return toast.error(techError(error));
    toast.success("Dados salvos.");
    refresh();
  };

  const changePw = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 8) return toast.error("A senha precisa ter pelo menos 8 caracteres.");
    setPwBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setPwBusy(false);
    if (error) return toast.error(techError(error));
    toast.success("Senha alterada.");
    setPw("");
    setPwOpen(false);
  };

  const out = async () => {
    await signOut();
    nav("/login", { replace: true });
  };

  return (
    <Page className="px-5 pt-8 safe-t">
      <div className="ticket-wrap">
        <div className="ticket flex items-center gap-4 bg-head p-5 text-white" style={{ ["--notch" as string]: "11px" }}>
          <div className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-500 font-display text-2xl font-bold">{initials(profile?.full_name ?? "")}</div>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold text-white">{profile?.full_name || "Meu perfil"}</h1>
            <p className="truncate text-sm text-white/70">{user?.email}</p>
            <p className="text-xs text-white/50">Cliente desde {shortDate(profile?.created_at)}</p>
          </div>
        </div>
      </div>

      <div className="mt-6"><Appearance /></div>

      <form onSubmit={save} className="card mt-6 space-y-4 p-5">
        <h2 className="text-lg font-bold">Dados da conta</h2>
        <Field label="Nome" htmlFor="pn"><input id="pn" className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Celular (WhatsApp)" htmlFor="pp"><input id="pp" className="input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="E-mail" htmlFor="pe" hint="Para trocar o e-mail, fale com o suporte.">
          <input id="pe" className="input opacity-70" value={user?.email ?? ""} readOnly />
        </Field>
        <Switch id="opt" checked={optIn} onChange={setOptIn} label="Receber ofertas das lojas por WhatsApp e e-mail" />
        <Button type="submit" loading={saving} className="w-full">Salvar</Button>
      </form>

      <form onSubmit={saveBirth} className="card mt-4 space-y-4 p-5" aria-labelledby="bday-title">
        <div className="flex items-center gap-2">
          <Cake className="h-5 w-5 text-brand-500" />
          <h2 id="bday-title" className="text-lg font-bold">Aniversário</h2>
        </div>
        <p className="text-sm text-muted">
          {profile?.birth_date
            ? `Seu aniversário: ${birthdayLabel(profile.birth_date)}. As lojas que oferecem presente vão te dar selos nesse dia.`
            : "Opcional. Nas lojas que oferecem, você ganha selos de presente no dia do seu aniversário."}
        </p>
        <Field label="Data de nascimento" htmlFor="pb"><input id="pb" type="date" className="input" value={birth} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setBirth(e.target.value)} /></Field>
        <label htmlFor="pbc" className="flex cursor-pointer items-start gap-3 text-sm text-muted">
          <input id="pbc" type="checkbox" className="mt-1 h-4 w-4 accent-brand-500" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>Autorizo o Stamply a guardar minha data de nascimento para eu receber presentes de aniversário. Posso apagar quando quiser.</span>
        </label>
        <div className="flex gap-3">
          <Button type="submit" loading={birthBusy} className="flex-1">Salvar aniversário</Button>
          {profile?.birth_date && <Button type="button" variant="ghost" onClick={removeBirth} disabled={birthBusy}>Apagar</Button>}
        </div>
      </form>

      <div className="card mt-4 divide-y divide-line overflow-hidden">
        <Link to="/app/avisos" className="flex min-h-[56px] items-center gap-3 px-5 font-medium"><Bell className="h-5 w-5 text-brand-500" /> <span className="flex-1">Avisos das lojas</span><ChevronRight className="h-5 w-5 text-muted/70" /></Link>
        <button onClick={() => setPwOpen(true)} className="flex min-h-[56px] w-full items-center gap-3 px-5 text-left font-medium"><KeyRound className="h-5 w-5 text-brand-500" /> <span className="flex-1">Alterar senha</span><ChevronRight className="h-5 w-5 text-muted/70" /></button>
        <a href="mailto:suporte@stamply.app" className="flex min-h-[56px] items-center gap-3 px-5 font-medium"><Mail className="h-5 w-5 text-brand-500" /> <span className="flex-1">Ajuda e privacidade</span><ChevronRight className="h-5 w-5 text-muted/70" /></a>
      </div>

      <div className="mt-4 space-y-3">
        <InstallApp />
        <Button variant="ghost" className="w-full text-bad hover:bg-bad/10" icon={<LogOut className="h-5 w-5" />} onClick={out}>Sair da conta</Button>
      </div>

      <Sheet open={pwOpen} onClose={() => setPwOpen(false)} title="Alterar senha">
        <form onSubmit={changePw} className="space-y-4">
          <Field label="Nova senha" htmlFor="np" hint="Mínimo de 8 caracteres"><input id="np" type="password" autoComplete="new-password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Button type="submit" className="w-full" loading={pwBusy}>Salvar nova senha</Button>
        </form>
      </Sheet>
    </Page>
  );
}
