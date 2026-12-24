import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { Copy, Download, Gift, ImageDown, Printer } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthProvider";
import { loadProgram, loadRewards } from "@/lib/restaurantData";
import { useLoad } from "@/lib/useLoad";
import { APP_URL } from "@/lib/config";
import { KIT_FORMATS, kitReward, shareText, storeLink, wrapLines, type KitFormat } from "@/lib/counterKit";
import { Button, EmptyState, Page, PageHeader, Skeleton } from "@/components/ui";
import { Logo } from "@/components/Logo";

type Reward = { name: string; stamps: number };
const selos = (n: number) => `${n} ${n === 1 ? "selo" : "selos"}`;

export default function CounterKit() {
  const { restaurant } = useAuth();
  const nav = useNavigate();
  const [format, setFormat] = useState<KitFormat>("a4");
  const qrCanvas = useRef<HTMLCanvasElement>(null);
  const [post, setPost] = useState<string | null>(null);
  const data = useLoad(async () => {
    const p = await loadProgram(restaurant!.id);
    return kitReward(p ? await loadRewards(p.id) : []);
  }, [restaurant?.id]);

  const link = restaurant ? storeLink(APP_URL, restaurant.slug) : "";
  const color = restaurant?.brand_color || "#111827";
  const reward = data.data;

  // post para redes: desenha a imagem quando o formato é escolhido
  useEffect(() => {
    if (format !== "post" || !reward || !restaurant || !qrCanvas.current) return;
    setPost(drawPost(restaurant.name, reward, color, qrCanvas.current));
  }, [format, reward?.name, reward?.stamps, restaurant?.name, color]);

  if (!restaurant) return null;
  const fmt = KIT_FORMATS.find((f) => f.value === format)!;

  const downloadQr = () => {
    const c = qrCanvas.current;
    if (!c) return;
    save(c.toDataURL("image/png"), `qr-${restaurant.slug}.png`);
  };
  const copyText = async () => {
    if (!reward) return;
    try {
      await navigator.clipboard.writeText(shareText(restaurant.name, reward, link));
      toast.success("Texto copiado. Cole no WhatsApp, Instagram ou Google.");
    } catch {
      toast.error("Não deu para copiar. Selecione o texto e copie manualmente.");
    }
  };

  return (
    <Page>
      <style>{`@media print {
        @page { size: ${fmt.page ?? "A4 portrait"}; margin: 0; }
        body * { visibility: hidden !important; }
        .kit-print, .kit-print * { visibility: visible !important; }
        .kit-print { position: fixed; inset: 0; width: 100%; height: 100%; max-width: none !important; box-shadow: none !important; border-radius: 0 !important; }
      }`}</style>

      <PageHeader
        title="Kit de divulgação"
        subtitle="Material pronto com o QR da sua loja: imprima, cole e poste. É assim que o cliente descobre que você tem selos."
        actions={
          fmt.page ? (
            <Button icon={<Printer className="h-5 w-5" />} onClick={() => window.print()} disabled={!reward}>Imprimir / salvar PDF</Button>
          ) : (
            <Button icon={<ImageDown className="h-5 w-5" />} onClick={() => post && save(post, `post-${restaurant.slug}.png`)} disabled={!post}>Baixar imagem</Button>
          )
        }
      />

      <div className="mb-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Formato">
        {KIT_FORMATS.map((f) => (
          <button key={f.value} type="button" role="radio" aria-checked={format === f.value} onClick={() => setFormat(f.value)}
            className={`min-h-[40px] rounded-full border px-4 text-sm font-semibold ${format === f.value ? "border-ink-800 bg-ink-800 text-white" : "border-ink-200 text-ink-500 hover:bg-ink-50"}`}>
            {f.label}
          </button>
        ))}
      </div>
      <p className="mb-4 text-sm text-ink-400">{fmt.hint}</p>

      <div className="mb-6 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" icon={<Download className="h-4 w-4" />} onClick={downloadQr}>Baixar só o QR (PNG)</Button>
        <Button variant="outline" size="sm" icon={<Copy className="h-4 w-4" />} onClick={copyText} disabled={!reward}>Copiar texto de divulgação</Button>
      </div>

      {/* QR em alta resolução, usado no download e no post */}
      <QRCodeCanvas ref={qrCanvas} value={link} size={720} level="M" marginSize={2} className="hidden" aria-hidden />

      {data.loading && !data.data ? (
        <Skeleton className="mx-auto aspect-[1/1.414] w-full max-w-md" />
      ) : !reward ? (
        <EmptyState icon={<Gift />} title="Crie uma recompensa primeiro" text="O material mostra o prêmio que o cliente ganha. Sem ele, não há o que anunciar."
          action={<Button onClick={() => nav("/restaurant/recompensas")}>Criar recompensa</Button>} />
      ) : format === "a4" || format === "a5" ? (
        <Poster name={restaurant.name} reward={reward} link={link} color={color} big={format === "a4"} />
      ) : format === "tent" ? (
        <div className="kit-print mx-auto flex aspect-[1/1.414] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-lg">
          <div className="flex-1 rotate-180"><Half name={restaurant.name} reward={reward} link={link} color={color} /></div>
          <div className="border-t-2 border-dashed border-ink-200 text-center text-[10px] text-ink-300">dobre aqui</div>
          <div className="flex-1"><Half name={restaurant.name} reward={reward} link={link} color={color} /></div>
        </div>
      ) : format === "stickers" ? (
        <div className="kit-print mx-auto grid aspect-[1/1.414] w-full max-w-md grid-cols-2 grid-rows-4 gap-0 overflow-hidden rounded-3xl bg-white shadow-lg">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex items-center gap-2 border border-dashed border-ink-100 p-2">
              <QRCodeSVG value={link} size={72} level="M" className="shrink-0" />
              <div className="min-w-0 text-left">
                <p className="truncate text-xs font-bold">{restaurant.name}</p>
                <p className="text-[10px] leading-tight text-ink-500">Junte selos e ganhe</p>
                <p className="text-[11px] font-bold leading-tight" style={{ color }}>{reward.name}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="mx-auto w-full max-w-sm">
          {post ? <img src={post} alt={`Post de divulgação de ${restaurant.name}`} className="w-full rounded-3xl shadow-lg" /> : <Skeleton className="aspect-[4/5] w-full" />}
        </div>
      )}
    </Page>
  );
}

function Poster({ name, reward, link, color, big }: { name: string; reward: Reward; link: string; color: string; big: boolean }) {
  return (
    <div className={`kit-print mx-auto flex aspect-[1/1.414] w-full flex-col items-center justify-between overflow-hidden rounded-3xl bg-white text-center shadow-lg ${big ? "max-w-md p-10" : "max-w-sm p-8"}`}>
      <div className="w-full">
        <div className="mx-auto h-2 w-24 rounded-full" style={{ background: color }} />
        <p className={`mt-6 font-display font-bold leading-tight ${big ? "text-4xl" : "text-3xl"}`}>{name}</p>
      </div>
      <div>
        <p className={`font-semibold text-ink-500 ${big ? "text-xl" : "text-lg"}`}>Junte selos e ganhe</p>
        <p className={`mt-1 font-display font-bold leading-tight ${big ? "text-4xl" : "text-3xl"}`} style={{ color }}>{reward.name}</p>
        <p className="mt-2 text-ink-500">a cada {selos(reward.stamps)}</p>
      </div>
      <div className="rounded-3xl border-4 p-4" style={{ borderColor: color }}>
        <QRCodeSVG value={link} size={big ? 200 : 160} level="M" />
      </div>
      <div>
        <p className={`font-bold ${big ? "text-2xl" : "text-xl"}`}>Aponte a câmera e entre no programa</p>
        <p className="mt-1 text-ink-500">Depois, peça seu selo no caixa a cada compra.</p>
      </div>
      <Logo className="mt-2" />
    </div>
  );
}

function Half({ name, reward, link, color }: { name: string; reward: Reward; link: string; color: string }) {
  return (
    <div className="flex h-full items-center justify-center gap-5 p-6 text-left">
      <div className="rounded-2xl border-4 p-2" style={{ borderColor: color }}><QRCodeSVG value={link} size={120} level="M" /></div>
      <div className="min-w-0">
        <p className="font-display text-xl font-bold leading-tight">{name}</p>
        <p className="mt-2 text-sm text-ink-500">Junte selos e ganhe</p>
        <p className="font-display text-lg font-bold leading-tight" style={{ color }}>{reward.name}</p>
        <p className="mt-2 text-xs text-ink-500">Aponte a câmera e entre no programa</p>
      </div>
    </div>
  );
}

function save(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

/** Desenha o post 1080×1350 e devolve como PNG (data URL). */
function drawPost(name: string, reward: Reward, color: string, qr: HTMLCanvasElement): string | null {
  const c = document.createElement("canvas");
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = color;
  g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = "#ffffff";
  roundRect(g, 60, 60, 960, 1230, 56);
  g.fill();
  g.textAlign = "center";
  g.fillStyle = "#111827";
  g.font = "bold 64px Inter, system-ui, sans-serif";
  wrapLines(name, 24).slice(0, 2).forEach((l, i) => g.fillText(l, 540, 190 + i * 74));
  g.fillStyle = "#6B7280";
  g.font = "600 40px Inter, system-ui, sans-serif";
  g.fillText("Junte selos e ganhe", 540, 360);
  g.fillStyle = color;
  g.font = "bold 60px Inter, system-ui, sans-serif";
  wrapLines(reward.name, 26).slice(0, 2).forEach((l, i) => g.fillText(l, 540, 440 + i * 70));
  g.fillStyle = "#6B7280";
  g.font = "36px Inter, system-ui, sans-serif";
  g.fillText(`a cada ${selos(reward.stamps)}`, 540, 590);
  g.drawImage(qr, 315, 640, 450, 450);
  g.fillStyle = "#111827";
  g.font = "bold 40px Inter, system-ui, sans-serif";
  g.fillText("Aponte a câmera e entre no programa", 540, 1170);
  g.fillStyle = "#9CA3AF";
  g.font = "30px Inter, system-ui, sans-serif";
  g.fillText("Cartão fidelidade digital · Stamply", 540, 1230);
  return c.toDataURL("image/png");
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
