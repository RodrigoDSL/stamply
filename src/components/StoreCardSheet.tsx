import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/supabase";
import { errorText, techError } from "@/lib/errors";
import { useLoad } from "@/lib/useLoad";
import { refreshWallet } from "@/lib/wallet";
import { Button, LoadError, Sheet, Spinner } from "@/components/ui";
import { GoogleWalletButton } from "@/components/GoogleWalletButton";

type CardRes = { ok: true; token: string; short_code: string } | { ok: false; error: string };

/** Cartão do cliente nesta loja: o QR leva só um código aleatório, que o caixa lê em "Validar resgate". */
export function StoreCardSheet({ open, onClose, restaurantId, storeName }: { open: boolean; onClose: () => void; restaurantId: string; storeName: string }) {
  return (
    <Sheet open={open} onClose={onClose} title="Meu cartão">
      {open && <CardBody restaurantId={restaurantId} storeName={storeName} />}
    </Sheet>
  );
}

function CardBody({ restaurantId, storeName }: { restaurantId: string; storeName: string }) {
  const load = useLoad(async () => {
    const r = await rpc<CardRes>("my_store_card", { p_restaurant: restaurantId });
    if (!r.ok) throw new Error(errorText(r.error));
    return r;
  }, [restaurantId]);
  const [fresh, setFresh] = useState<{ token: string; short_code: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = fresh ?? load.data;

  const rotate = async () => {
    setBusy(true);
    try {
      const r = await rpc<CardRes>("rotate_my_card", { p_restaurant: restaurantId });
      if (!r.ok) return void toast.error(errorText(r.error));
      setFresh(r);
      setAsking(false);
      toast.success("Código novo pronto. O antigo não vale mais.");
      if (!(await refreshWallet(restaurantId))) {
        toast.warning("O cartão na carteira do celular ainda mostra o código antigo. Toque em \"Adicionar ao Google Wallet\" para atualizar.");
      }
    } catch (e) {
      toast.error(techError(e));
    } finally {
      setBusy(false);
    }
  };

  if (load.error && !card) return <LoadError onRetry={() => load.reload()} />;
  if (!card) return <div className="grid h-64 place-items-center"><Spinner /></div>;

  return (
    <div className="text-center">
      <p className="text-muted">Mostre no caixa de <b className="text-fg">{storeName}</b> para ganhar selos ou trocar por prêmios.</p>
      <div className="mx-auto mt-4 w-fit rounded-3xl bg-white p-3 ring-4 ring-brand-500/20">
        <QRCodeSVG value={card.token} size={220} level="M" fgColor="#1F2A44" marginSize={1} title="QR do cartão" />
      </div>
      <p className="mt-4 text-sm text-muted">ou informe o código</p>
      <p className="font-display text-3xl font-extrabold tracking-[0.2em] text-fg" data-testid="card-code">{card.short_code}</p>
      <div className="mt-5 flex justify-center"><GoogleWalletButton restaurantId={restaurantId} /></div>

      <div className="mt-6 border-t border-line pt-4 text-left">
        {asking ? (
          <>
            <p className="font-semibold">Gerar um novo código?</p>
            <p className="mt-1 text-sm text-muted">O QR e o código atuais param de valer na hora. Seus selos continuam os mesmos.</p>
            <div className="mt-3 flex gap-2">
              <Button loading={busy} onClick={rotate}>Gerar novo código</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setAsking(false)}>Cancelar</Button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">Alguém viu ou copiou seu QR?</p>
            <Button size="sm" variant="soft" icon={<RefreshCw className="h-4 w-4" />} onClick={() => setAsking(true)}>Trocar código</Button>
          </div>
        )}
      </div>
    </div>
  );
}
