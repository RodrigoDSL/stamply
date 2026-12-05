import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { Gift, Printer } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { loadProgram, loadRewards } from "@/lib/restaurantData";
import { useLoad } from "@/lib/useLoad";
import { APP_URL } from "@/lib/config";
import { kitReward, storeLink } from "@/lib/counterKit";
import { Button, EmptyState, Page, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { Logo } from "@/components/Logo";

type Size = "a4" | "a5";

export default function CounterKit() {
  const { restaurant } = useAuth();
  const nav = useNavigate();
  const [size, setSize] = useState<Size>("a4");
  const data = useLoad(async () => {
    const p = await loadProgram(restaurant!.id);
    return kitReward(p ? await loadRewards(p.id) : []);
  }, [restaurant?.id]);

  if (!restaurant) return null;
  const link = storeLink(APP_URL, restaurant.slug);
  const color = restaurant.brand_color || "#111827";
  const big = size === "a4";

  return (
    <Page>
      <style>{`@media print {
        @page { size: ${big ? "A4" : "A5"} portrait; margin: 0; }
        body * { visibility: hidden !important; }
        .kit-print, .kit-print * { visibility: visible !important; }
        .kit-print { position: fixed; inset: 0; width: 100%; height: 100%; box-shadow: none !important; border-radius: 0 !important; }
      }`}</style>

      <PageHeader
        title="Kit de balcão"
        subtitle="Imprima e deixe no caixa: é assim que o cliente descobre que sua loja tem selos."
        actions={
          <>
            <Segmented value={size} onChange={setSize} options={[{ value: "a4", label: "Cartaz A4" }, { value: "a5", label: "Mesa A5" }]} />
            <Button icon={<Printer className="h-5 w-5" />} onClick={() => window.print()} disabled={!data.data}>Imprimir / salvar PDF</Button>
          </>
        }
      />

      {data.loading && !data.data ? (
        <Skeleton className="mx-auto aspect-[1/1.414] w-full max-w-md" />
      ) : !data.data ? (
        <EmptyState icon={<Gift />} title="Crie uma recompensa primeiro" text="O cartaz mostra o prêmio que o cliente ganha. Sem ele, não há o que anunciar."
          action={<Button onClick={() => nav("/restaurant/recompensas")}>Criar recompensa</Button>} />
      ) : (
        <div className={`kit-print mx-auto flex aspect-[1/1.414] w-full flex-col items-center justify-between overflow-hidden rounded-3xl bg-white text-center shadow-lg ${big ? "max-w-md p-10" : "max-w-sm p-8"}`}>
          <div className="w-full">
            <div className="mx-auto h-2 w-24 rounded-full" style={{ background: color }} />
            <p className={`mt-6 font-display font-bold leading-tight ${big ? "text-4xl" : "text-3xl"}`}>{restaurant.name}</p>
          </div>
          <div>
            <p className={`font-semibold text-ink-500 ${big ? "text-xl" : "text-lg"}`}>Junte selos e ganhe</p>
            <p className={`mt-1 font-display font-bold leading-tight ${big ? "text-4xl" : "text-3xl"}`} style={{ color }}>{data.data.name}</p>
            <p className="mt-2 text-ink-500">a cada {data.data.stamps} {data.data.stamps === 1 ? "selo" : "selos"}</p>
          </div>
          <div className="rounded-3xl border-4 p-4" style={{ borderColor: color }}>
            <QRCodeSVG value={link} size={big ? 200 : 160} level="M" />
          </div>
          <div>
            <p className={`font-bold ${big ? "text-2xl" : "text-xl"}`}>Aponte a câmera e entre no programa</p>
            <p className="mt-1 text-ink-500">Depois, peça seu selo no caixa a cada compra.</p>
          </div>
          <Logo className="h-6" />
        </div>
      )}
    </Page>
  );
}
