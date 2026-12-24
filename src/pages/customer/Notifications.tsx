import { useEffect } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Bell, Megaphone } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { when } from "@/lib/format";
import type { Notification } from "@/lib/types";
import { EmptyState, Page, Skeleton } from "@/components/ui";
import { PushPrompt } from "@/components/PushPrompt";
import type { CustomerOutlet } from "@/layouts/CustomerLayout";

export default function Notifications() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { setUnread } = useOutletContext<CustomerOutlet>();
  const { data, loading } = useLoad(async () => {
    const { data, error } = await supabase.from("notifications").select("*").eq("customer_id", user!.id).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return (data ?? []) as Notification[];
  }, [user?.id]);

  // abrir a tela marca tudo como lido
  useEffect(() => {
    if (!data?.some((n) => !n.read_at)) return;
    supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("customer_id", user!.id).is("read_at", null)
      .then(() => setUnread(0));
  }, [data, user, setUnread]);

  return (
    <Page className="px-5 pt-3 safe-t">
      <button onClick={() => nav(-1)} className="flex min-h-[44px] items-center gap-2 rounded-xl px-1 font-medium text-muted"><ArrowLeft className="h-5 w-5" /> Voltar</button>
      <h1 className="mt-2 text-[28px] font-bold">Avisos</h1>
      {/* quem ganha selo pelo cartão no caixa não passa pela tela de escanear: o convite também fica aqui */}
      {user && <PushPrompt customerId={user.id} />}
      <div className="mt-5 space-y-3">
        {loading && !data ? (
          [0, 1].map((i) => <Skeleton key={i} className="h-24" />)
        ) : !data?.length ? (
          <EmptyState icon={<Bell />} title="Nenhum aviso" text="Promoções e novidades das lojas onde você junta selos aparecem aqui." />
        ) : (
          data.map((n, i) => (
            <motion.div key={n.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="card flex gap-3 p-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-500/10 text-accent"><Megaphone className="h-5 w-5" /></div>
              <div className="min-w-0">
                <p className="font-semibold">{n.title}{!n.read_at && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-brand-500 align-middle" />}</p>
                <p className="mt-0.5 whitespace-pre-line text-muted">{n.body}</p>
                <p className="mt-1 text-xs text-muted">{when(n.created_at)}</p>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </Page>
  );
}
