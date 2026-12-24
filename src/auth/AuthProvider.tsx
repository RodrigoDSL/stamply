import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Profile, Restaurant, Role } from "@/lib/types";
import { pickRole, roleWithPin } from "@/lib/access";
import { roleAt, type Door } from "@/lib/door";
import { counterSession, onCounterChange, pinStore, rawSession, setCounterSession } from "@/lib/counter";

const DOOR = "stamply.door"; // área em uso neste aparelho, para quem é da equipe e também cliente

interface AuthState {
  session: Session | null;
  user: User | null;
  /** Papel lido da tabela protegida user_roles (nunca dos metadados). */
  role: Role | null;
  /** Todos os papéis da conta: o da loja primeiro, depois o de cliente. */
  roles: Role[];
  /** Passa para a outra área da mesma conta. */
  enter: (door: Door) => void;
  profile: Profile | null;
  restaurant: Restaurant | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

/** Busca os papéis na tabela de permissões: o da loja (dono ou equipe) e o de cliente. */
async function fetchRoles(userId: string): Promise<Role[]> {
  // liga convites de funcionário pendentes ao e-mail confirmado (idempotente; ignora falhas)
  await supabase.rpc("accept_staff_invite").then(() => undefined, () => undefined);
  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw error;
  const names = (data ?? []).map((r) => r.role as string);
  const r = pickRole(names);
  if (!r) return [];
  if (r !== "staff") return [r];
  const customer: Role[] = names.includes("customer") ? ["customer"] : [];
  // funcionário: caixa ou gerente (papel na tabela da equipe)
  const { data: staffRole } = await supabase.rpc("my_staff_role");
  // saiu da equipe: quem também é cliente continua no app do cliente
  if (!staffRole && customer.length) return customer;
  return [staffRole === "manager" ? "manager" : "staff", ...customer];
}

/** Papel da conta na porta pedida ou, se não tiver, o que ela tem. */
export async function fetchRole(userId: string, door: Door): Promise<Role | null> {
  const roles = await fetchRoles(userId);
  return roleAt(roles, door) ?? roles[0] ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [door, setDoor] = useState<Door>(() => (localStorage.getItem(DOOR) === "customer" ? "customer" : "restaurant"));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  // conta já carregada: o Supabase repete SIGNED_IN ao voltar para a aba; só outra conta pede recarga com carregador
  const loadedUser = useRef<string | null | undefined>(undefined);

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setRoles([]);
      setProfile(null);
      setRestaurant(null);
      setLoading(false);
      return;
    }
    try {
      // logo após o cadastro o gatilho do banco pode levar um instante: tenta algumas vezes
      let rs: Role[] = [];
      for (let i = 0; i < 4 && !rs.length; i++) {
        rs = await fetchRoles(s.user.id);
        if (!rs.length) await new Promise((res) => setTimeout(res, 400 * (i + 1)));
      }
      setRoles(rs);
      const r = rs[0];
      const { data: p } = await supabase.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
      setProfile((p as Profile) ?? null);
      if (r === "restaurant") {
        // o dono pode ter várias unidades: carrega a unidade atual
        const { data: rid } = await supabase.rpc("my_owned_restaurant_id");
        const { data: rest } = rid ? await supabase.from("restaurants").select("*").eq("id", rid).maybeSingle() : { data: null };
        setRestaurant((rest as Restaurant) ?? null);
      } else if (r === "staff" || r === "manager") {
        const { data: rid } = await supabase.rpc("my_staff_restaurant_id");
        const { data: rest } = rid ? await supabase.from("restaurants").select("*").eq("id", rid).maybeSingle() : { data: null };
        setRestaurant((rest as Restaurant) ?? null);
      } else {
        setRestaurant(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      loadedUser.current = data.session?.user.id ?? null;
      load(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      const id = s?.user.id ?? null;
      // fora do callback para não travar o cliente de auth
      if (event === "SIGNED_OUT" || (event === "SIGNED_IN" && id !== loadedUser.current)) {
        // entrou outra pessoa ou saiu: papel e perfil mudam, então mostra o carregador
        loadedUser.current = id;
        setLoading(true);
        setTimeout(() => load(s), 0);
      } else if (event === "USER_UPDATED") {
        // nome/e-mail mudou: recarrega em segundo plano, sem tirar a tela
        setTimeout(() => load(s), 0);
      }
      // SIGNED_IN da mesma conta (volta para a aba) e TOKEN_REFRESHED: só a sessão, em silêncio
    });
    return () => sub.subscription.unsubscribe();
  }, [load]);

  const account = roleAt(roles, door) ?? roles[0] ?? null;
  // aparelho do balcão com PIN: menus e telas seguem o cargo da pessoa, não o da conta aberta
  const pin = useSyncExternalStore(onCounterChange, pinStore);
  const person = counterSession(useSyncExternalStore(onCounterChange, rawSession));
  const role = account && account !== "customer" && restaurant && pin === restaurant.id
    ? roleWithPin(account, person?.store === restaurant.id ? person.role ?? "cashier" : null)
    : account;
  const enter = useCallback((d: Door) => {
    localStorage.setItem(DOOR, d);
    if (d === "customer") setCounterSession(null);
    setDoor(d);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      role,
      roles,
      enter,
      profile,
      restaurant: role === "customer" ? null : restaurant,
      loading,
      refresh: () => load(session),
      signOut: async () => {
        await supabase.auth.signOut();
      }
    }),
    [session, role, roles, enter, profile, restaurant, loading, load]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth precisa estar dentro de <AuthProvider>");
  return v;
}
