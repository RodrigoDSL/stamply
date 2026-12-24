import { useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import StorePage from "@/pages/customer/StorePage";
import { FullScreenLoader, Segmented } from "@/components/ui";
import { PREVIEW_STAGES, type PreviewStage } from "@/lib/storePreview";

/** A página da loja como o cliente vê, com clientes de exemplo. Nada é gravado. */
export default function StorePreview() {
  const { restaurant } = useAuth();
  const [stage, setStage] = useState<PreviewStage>("new");
  if (!restaurant) return <FullScreenLoader />;
  return (
    <div className="app-cliente min-h-[100svh] bg-canvas text-fg">
      <main className="mx-auto w-full max-w-xl pb-32"><StorePage preview={{ slug: restaurant.slug, stage }} /></main>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 pt-3 backdrop-blur safe-b" role="region" aria-label="Visualização como cliente">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-2">
          <p className="text-sm text-muted">Visão do cliente. Nada aqui é gravado.</p>
          <Segmented value={stage} onChange={setStage} options={PREVIEW_STAGES} />
        </div>
      </div>
    </div>
  );
}
