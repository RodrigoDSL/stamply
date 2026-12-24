import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { FullScreenLoader } from "@/components/ui";
import type { Role } from "@/lib/types";
import { canOpen, homeForRole } from "@/lib/access";

/** Protege uma área por papel. Restaurante nunca entra no app do cliente e vice-versa. */
export function RequireRole({ role }: { role: Role }) {
  const { user, role: current, loading } = useAuth();
  const loc = useLocation();

  if (loading) return <FullScreenLoader />;

  const loginPath = role === "restaurant" ? "/restaurant/login" : "/login";
  if (!user) {
    const next = encodeURIComponent(loc.pathname + loc.search);
    return <Navigate to={`${loginPath}?next=${next}`} replace />;
  }
  // funcionário entra na área do restaurante, mas só nas telas do caixa
  if (role === "restaurant" && (current === "staff" || current === "manager")) {
    return canOpen(current, loc.pathname) ? <Outlet /> : <Navigate to={homeForRole(current)} replace />;
  }
  if (current !== role) {
    return <Navigate to={current ? homeForRole(current) : loginPath} replace />;
  }
  return <Outlet />;
}

/** Leva quem já está logado direto para a sua área. */
export function homeFor(role: Role | null) {
  return homeForRole(role);
}

/** Páginas públicas dos dois sites: quem já entrou vai direto para a própria área. */
export function SignedOutOnly({ children }: { children: ReactNode }) {
  const { user, role, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user && role) return <Navigate to={homeFor(role)} replace />;
  return <>{children}</>;
}
