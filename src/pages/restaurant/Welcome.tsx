import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BellRing, Gift, QrCode, ScanLine, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { loadProgram, loadRewards } from "@/lib/restaurantData";
import { techError } from "@/lib/errors";
import { WIZARD_SKIP_KEY } from "@/lib/onboarding";
import { NICHES, nicheById, nicheRewardRows, suggestNiche, type Niche } from "@/lib/niches";
import type { Program } from "@/lib/types";
import { Button, Field, FullScreenLoader } from "@/components/ui";
import { Logo } from "@/components/Logo";
import { StampGrid } from "@/components/StampGrid";
import { TicketCard } from "@/components/Ticket";

type Step = 1 | 2 | 3;

const GAINS = [
  { icon: <Wallet className="h-5 w-5" />, text: "Seu cliente vê quanto falta para o prêmio." },
  { icon: <Users className="h-5 w-5" />, text: "Você vê quem parou de voltar." },
  { icon: <BellRing className="h-5 w-5" />, text: "Você chama de volta com uma campanha por e-mail." }
];

const HOW = [
  { icon: <Wallet className="h-5 w-5" />, text: "O cliente pagou." },
  { icon: <QrCode className="h-5 w-5" />, text: "Gere o QR de venda." },
  { icon: <ScanLine className="h-5 w-5" />, text: "Ele escaneia e ganha o selo." }
];

export default function Welcome() {
  const { restaurant } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState<Step>(1);
  const [program, setProgram] = useState<Program | null>(null);
  const [hasReward, setHasReward] = useState(false);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [stamps, setStamps] = useState(10);
  const [saving, setSaving] = useState(false);
  const [niche, setNiche] = useState<Niche["id"] | "custom">("custom");
  const model = niche === "custom" ? undefined : nicheById(niche);

  useEffect(() => {
    if (!restaurant) return;
    let alive = true;
    (async () => {
      try {
        const p = await loadProgram(restaurant.id);
        const rw = p ? await loadRewards(p.id) : [];
        if (!alive) return;
        setProgram(p);
        if (p) setStamps(Math.min(30, Math.max(1, p.stamps_required)));
        const sug = suggestNiche(restaurant.category);
        if (sug) setNiche(sug);
        setHasReward(rw.some((r) => r.is_active));
      } catch (e) {
        toast.error(techError(e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [restaurant?.id]);

  if (!restaurant || loading) return <FullScreenLoader />;

  const skip = () => {
    localStorage.setItem(WIZARD_SKIP_KEY(restaurant.id), "1");
    nav("/restaurant", { replace: true });
  };

  const next = () => setStep((s) => (s === 1 && hasReward ? 3 : ((s + 1) as Step)));

  const saveReward = async (e: FormEvent) => {
    e.preventDefault();
    if (!program) return toast.error("Programa da loja não encontrado. Tente recarregar a página.");
    if (model) return applyModel(model);
    if (name.trim().length < 2) return toast.error("Dê um nome ao prêmio.");
    if (!Number.isInteger(stamps) || stamps < 1 || stamps > 30) return toast.error("Escolha de 1 a 30 selos.");
    setSaving(true);
    try {
      if (program.stamps_required !== stamps) {
        const { error } = await supabase.from("loyalty_programs").update({ stamps_required: stamps }).eq("id", program.id);
        if (error) throw error;
      }
      const { error } = await supabase.from("rewards").insert({
        name: name.trim(), stamps_cost: stamps, is_active: true, restaurant_id: restaurant.id, program_id: program.id, sort_order: 1
      });
      if (error) throw error;
      setHasReward(true);
      toast.success("Recompensa criada. Sua loja já aparece para os clientes.");
      setStep(3);
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setSaving(false);
    }
  };

  const applyModel = async (n: Niche) => {
    if (!program) return;
    setSaving(true);
    try {
      if (program.stamps_required !== n.stamps_required) {
        const { error } = await supabase.from("loyalty_programs").update({ stamps_required: n.stamps_required }).eq("id", program.id);
        if (error) throw error;
      }
      if (suggestNiche(restaurant.category) !== n.id) {
        const { error } = await supabase.from("restaurants").update({ category: n.category }).eq("id", restaurant.id);
        if (error) throw error;
      }
      const { error } = await supabase.from("rewards").insert(nicheRewardRows(n, restaurant.id, program.id));
      if (error) throw error;
      setHasReward(true);
      toast.success(`Modelo ${n.label} aplicado. Ajuste quando quiser em Recompensas.`);
      setStep(3);
    } catch (err) {
      toast.error(techError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh bg-ink-50">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-4 py-5">
        <Logo />
        <button type="button" onClick={skip} className="text-sm font-semibold text-ink-400 hover:text-ink-700">Pular por agora</button>
      </header>

      <main className="mx-auto max-w-2xl px-4 pb-12">
        <div className="mb-6 flex gap-2" aria-label={`Passo ${step} de 3`}>
          {[1, 2, 3].map((n) => (
            <div key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-brand-500" : "bg-ink-200"}`} />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.section key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}
            className="rounded-3xl bg-white p-6 shadow-sm sm:p-8">
            {step === 1 && (
              <>
                <p className="text-sm font-semibold text-brand-600">Bem-vindo, {restaurant.name}</p>
                <h1 className="mt-1 text-[28px] font-bold leading-tight">Com o Stamply:</h1>
                <ul className="mt-6 space-y-4">
                  {GAINS.map((g) => (
                    <li key={g.text} className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">{g.icon}</span>
                      <span className="text-lg">{g.text}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-6 text-ink-400">Sem cartão de papel e sem adivinhação. Leva 2 minutos para começar.</p>
                <Button className="mt-8 w-full" size="lg" onClick={next} icon={<ArrowRight className="h-5 w-5" />}>Começar</Button>
              </>
            )}

            {step === 2 && (
              <form onSubmit={saveReward} noValidate>
                <h1 className="text-[28px] font-bold leading-tight">Sua primeira recompensa</h1>
                <p className="mt-1 text-ink-400">Comece com um modelo pronto para o seu tipo de negócio, ou crie a sua.</p>
                <div className="mt-5 flex flex-wrap gap-2" role="radiogroup" aria-label="Modelo pronto">
                  {[...NICHES.map((n) => ({ id: n.id, label: `${n.emoji} ${n.label}` })), { id: "custom" as const, label: "✏️ Criar a minha" }].map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={niche === o.id} onClick={() => setNiche(o.id)}
                      className={`min-h-[40px] rounded-full border px-4 text-sm font-semibold ${niche === o.id ? "border-brand-500 bg-brand-50 text-brand-700" : "border-ink-200 text-ink-500 hover:bg-ink-50"}`}>
                      {o.label}
                    </button>
                  ))}
                </div>
                {model ? (
                  <div className="mt-6 rounded-2xl bg-ink-50 p-5">
                    <p className="text-sm text-ink-500">Cartão de <b>{model.stamps_required} selos</b> · {model.stampRule}</p>
                    <ul className="mt-3 space-y-2">
                      {model.rewards.map((rw) => (
                        <li key={rw.name} className="flex items-center gap-3">
                          <Gift className="h-4 w-4 shrink-0 text-brand-500" />
                          <span className="flex-1 font-semibold">{rw.name}</span>
                          <span className="text-sm text-ink-400">
                            {rw.stamps_cost} selos{rw.customer_daily_limit ? " · 1 por cliente/dia" : ""}{rw.daily_limit ? ` · até ${rw.daily_limit}/dia` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-ink-400">Tudo pode ser mudado depois em Recompensas.</p>
                  </div>
                ) : (
                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                  <div className="space-y-4">
                    <Field label="Nome do prêmio" htmlFor="wn">
                      <input id="wn" className="input" maxLength={60} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: 1 café grátis" />
                    </Field>
                    <Field label="Selos necessários" htmlFor="ws" hint="Uma compra = um selo. Entre 1 e 30.">
                      <input id="ws" type="number" min={1} max={30} className="input" value={stamps} onChange={(e) => setStamps(Math.round(Number(e.target.value) || 0))} />
                    </Field>
                  </div>
                  <div>
                    <TicketCard tone="ink" header={<div><p className="text-sm text-white/60">Assim o cliente vê seu cartão</p><p className="font-display text-xl font-bold text-white">{restaurant.name}</p></div>}>
                      <StampGrid total={Math.min(30, Math.max(1, stamps))} filled={Math.min(3, Math.max(1, stamps))} color={restaurant.brand_color} dark size="sm" />
                      <p className="mt-4 flex items-center gap-2 text-white"><Gift className="h-4 w-4 text-brand-300" />{name.trim() || "Seu prêmio"}</p>
                      <p className="text-sm text-white/60">Faltam {Math.max(0, stamps - 3)} selos</p>
                    </TicketCard>
                  </div>
                </div>
                )}
                <div className="mt-8 flex gap-3">
                  <Button type="button" variant="ghost" onClick={() => setStep(1)}>Voltar</Button>
                  <Button type="submit" className="flex-1" size="lg" loading={saving}>{model ? "Usar este modelo" : "Criar recompensa"}</Button>
                </div>
              </form>
            )}

            {step === 3 && (
              <>
                <h1 className="text-[28px] font-bold leading-tight">Como usar no caixa</h1>
                <p className="mt-1 text-ink-400">Isso é tudo que muda na sua rotina.{model ? ` Regra sugerida: ${model.stampRule}` : ""}</p>
                <ol className="mt-6 space-y-4">
                  {HOW.map((h, i) => (
                    <li key={h.text} className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-ink-800 font-bold text-white">{i + 1}</span>
                      <span className="text-lg">{h.text}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  <Button className="w-full" size="lg" icon={<QrCode className="h-5 w-5" />} onClick={() => nav("/restaurant/qr-venda")}>Testar agora</Button>
                  <Button className="w-full" size="lg" variant="outline" onClick={() => nav("/restaurant")}>Ir para o painel</Button>
                </div>
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </main>
    </div>
  );
}
