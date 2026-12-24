import { useState } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { APP_URL } from "@/lib/config";
import { referralLink } from "@/lib/referral";
import { plural } from "@/lib/format";
import { Button } from "@/components/ui";

/** "Indicar um amigo": compartilha o link de cadastro com o código do cliente e a loja. */
export function ReferFriend({ slug, storeName, referrerStamps, friendStamps, onShare }: { slug: string; storeName: string; referrerStamps: number; friendStamps: number; onShare?: () => void }) {
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      const code = await rpc<string>("my_referral_code");
      const url = referralLink(APP_URL, code, slug);
      const text = `Vem pro ${storeName} comigo! Cadastre-se no Stamply por este link e ganhe ${plural(friendStamps, "selo extra", "selos extras")} na primeira compra:`;
      if (navigator.share) {
        await navigator.share({ title: storeName, text, url }).catch(() => undefined);
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        toast.success("Link copiado. Cole no WhatsApp para o seu amigo.");
      }
    } catch {
      toast.error("Não foi possível gerar o seu link agora.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card flex flex-wrap items-center gap-4 p-5">
      <UserPlus className="h-8 w-8 shrink-0 text-brand-500" />
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">Indique um amigo</h2>
        <p className="text-sm text-muted">Quando a pessoa fizer a primeira compra, você ganha {plural(referrerStamps, "selo", "selos")} e a pessoa ganha {plural(friendStamps, "selo", "selos")}.</p>
      </div>
      <Button variant="soft" loading={busy} onClick={onShare ?? share}>Indicar um amigo</Button>
    </section>
  );
}
