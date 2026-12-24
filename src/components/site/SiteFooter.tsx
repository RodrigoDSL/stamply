import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { SITES, type Audience } from "@/lib/site";

/** Rodapé dos sites públicos. É o único lugar em que um site aponta para o outro. */
export function SiteFooter({ audience }: { audience: Audience }) {
  const partner = audience === "partner";
  const other = SITES[partner ? "customer" : "partner"];
  return (
    <footer className="border-t border-ink-100">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-5 px-5 py-8 text-sm text-ink-500">
        <Logo className="text-lg text-navy" />
        <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5 gap-y-3">
          <Link to={SITES[audience].help} className="hover:text-navy">Ajuda</Link>
          <Link to="/status" className="hover:text-navy">Status da plataforma</Link>
          <Link to="/termos" className="hover:text-navy">Termos de uso</Link>
          <Link to="/privacidade" className="hover:text-navy">Privacidade</Link>
          <Link to={other.home} className="font-semibold text-navy hover:underline">{partner ? "Site para clientes" : "Tem uma loja?"}</Link>
        </nav>
        <p>© {new Date().getFullYear()} Stamply</p>
      </div>
    </footer>
  );
}
