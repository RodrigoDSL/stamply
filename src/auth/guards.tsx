import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import { FullScreenLoader } from "@/components/ui";
import type { Role } from "@/lib/types";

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
  if (current !== role) {
    return <Navigate to={current === "restaurant" ? "/restaurant" : current === "customer" ? "/app" : loginPath} replace />;
  }
  return <Outlet />;
}

/** Leva quem já está logado direto para a sua área. */
export function homeFor(role: Role | null) {
  return role === "restaurant" ? "/restaurant" : "/app";
}
