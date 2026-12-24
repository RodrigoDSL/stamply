import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Maximize2, Minimize2, ScanLine, Zap } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { fetchAll } from "@/lib/fetchAll";
import { dayIn, storeMidnight } from "@/lib/storeTime";
import { Page } from "@/components/ui";
import { PinSetup } from "@/components/PinGate";
import { WaitingRedemptions } from "@/components/StoreNotices";

/** Modo Caixa: tela simples para o tablet do balcão, com os dois gestos do dia a dia em botões grandes. */
export default function CashierMode() {
  const { restaurant } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [today, setToday] = useState<number | null>(null);
  const [full, setFull] = useState(false);
  const nav = useNavigate();

  // atalhos do balcão: S = dar selos, V = validar (ignorados enquanto digita)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "s") nav("/restaurant/qr-venda");
      else if (k === "v") nav("/restaurant/validar");
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [nav]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => { clearInterval(t); document.removeEventListener("fullscreenchange", onFs); };
  }, []);

  // muda à meia-noite da loja: a contagem recomeça sozinha
  const tz = restaurant?.timezone || "America/Sao_Paulo";
  const day = dayIn(now, tz);

  // selos dados hoje nesta unidade, ao vivo
  useEffect(() => {
    if (!restaurant) return;
    const load = async () => {
      const start = storeMidnight(day, tz).toISOString();
      const rows = await fetchAll<{ delta: number }>((a, b) => supabase.from("stamp_movements").select("delta")
        .eq("restaurant_id", restaurant.id).neq("kind", "adjust").gt("delta", 0).gte("created_at", start).order("created_at").order("id").range(a, b));
      setToday(rows.reduce((t, r) => t + r.delta, 0));
    };
    load().catch(() => undefined);
    const ch = supabase.channel("caixa-" + restaurant.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "stamp_movements", filter: `restaurant_id=eq.${restaurant.id}` }, () => { load().catch(() => undefined); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurant?.id, day, tz]);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-muted">{restaurant?.name}</p>
          <h1>Modo Caixa</h1>
          <p className="mt-1 max-w-md text-sm text-muted">Deixe esta tela aberta no balcão. Quem está no caixa dá selos e entrega prêmios sem passar pelo resto do painel.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="font-display text-3xl font-bold tabular-nums">{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: tz })}</p>
            <p className="text-xs text-muted">{now.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: tz })}</p>
          </div>
          <button onClick={toggleFull} className="grid h-12 w-12 place-items-center rounded-xl border border-line bg-surface" aria-label={full ? "Sair da tela cheia" : "Tela cheia"}>
            {full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <WaitingRedemptions />

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <Link to="/restaurant/qr-venda" className="group flex min-h-[260px] flex-col justify-between rounded-3xl bg-brand-500 p-8 text-navy">
          <Zap className="h-14 w-14" />
          <div>
            <p className="font-display text-4xl font-extrabold text-navy">Dar selos</p>
            <p className="mt-2 text-lg text-navy">Gera o QR da venda para o cliente ler · tecla S</p>
          </div>
        </Link>
        <Link to="/restaurant/validar" className="flex min-h-[260px] flex-col justify-between rounded-3xl bg-ink-900 p-8 text-white">
          <ScanLine className="h-14 w-14" />
          <div>
            <p className="font-display text-4xl font-extrabold text-white">Validar resgate</p>
            <p className="mt-2 text-lg text-white/75">Lê o QR do prêmio ou o cartão da carteira · tecla V</p>
          </div>
        </Link>
      </div>

      <PinSetup />

      <div className="card mt-5 flex items-center justify-between p-6">
        <p className="text-lg font-semibold">Selos dados hoje</p>
        <p className="font-display text-4xl font-bold tabular-nums">{today ?? "—"}</p>
      </div>
    </Page>
  );
}
