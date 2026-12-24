import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Bell, ChevronRight, Frown, PackageX, Star } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { when } from "@/lib/format";
import { NOTICES_SEEN, type StoreNotice } from "@/components/StoreNotices";
import { Badge, EmptyState, LoadError, Page, PageHeader, Skeleton } from "@/components/ui";

const ICON: Record<string, typeof Bell> = { low_rating: Star, low_nps: Frown, low_stock: PackageX, out_of_stock: PackageX };

/** Avisos do dono e do gerente. Abrir a tela marca todos como vistos (cada pessoa tem a sua marca). */
export default function StoreNoticesPage() {
  const { restaurant } = useAuth();
  const { data, loading, error, reload } = useLoad(() => rpc<StoreNotice[]>("store_notices_list"), [restaurant?.id]);
  useEffect(() => {
    if (!data?.some((n) => n.unread)) return;
    rpc("mark_store_notices_seen").then(() => dispatchEvent(new Event(NOTICES_SEEN))).catch(() => undefined);
  }, [data]);
  return (
    <Page>
      <PageHeader title="Avisos" subtitle="Avaliação baixa, cliente insatisfeito e prêmio acabando. Ficam aqui por 90 dias." />
      {loading && !data ? <Skeleton className="h-40" /> : error && !data ? <LoadError onRetry={() => reload()} /> : !data?.length ? (
        <EmptyState icon={<Bell />} title="Nenhum aviso" text="Quando algo precisar da sua atenção, aparece aqui." />
      ) : (
        <ul className="card divide-y divide-ink-100">
          {data.map((n) => {
            const Icon = ICON[n.kind] ?? Bell;
            return (
              <li key={n.id}>
                <Link to={n.url} className="flex items-center gap-4 p-4 hover:bg-subtle sm:px-6">
                  <Icon className="h-6 w-6 shrink-0 text-brand-500" />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold">{n.title} {n.unread && <Badge tone="brand">Novo</Badge>}</span>
                    <span className="block text-sm text-ink-500">{n.body}</span>
                    <time className="block text-xs text-ink-500" dateTime={n.created_at}>{when(n.created_at)}</time>
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink-400" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
