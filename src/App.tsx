import { Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { useAuth } from "./auth/AuthProvider";
import { RequireRole } from "./auth/guards";
import { isAdmin } from "./lib/access";
import { FullScreenLoader } from "./components/ui";
import { OfflineBanner } from "./components/OfflineBanner";
import { CustomerLayout } from "./layouts/CustomerLayout";
import { RestaurantLayout } from "./layouts/RestaurantLayout";
import { lazyPage } from "./lib/lazyPage";
import { isStandalone } from "./lib/push";
import { supabaseConfigured } from "./lib/supabase";
import { useSiteMeta } from "./lib/useSiteMeta";
import PartnerLanding from "./pages/PartnerLanding";
import AuthPage from "./pages/auth/AuthPage";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import RedeemInfo from "./pages/RedeemInfo";
const Landing = lazyPage(() => import("./pages/Landing"));
const Status = lazyPage(() => import("./pages/Status"));
const Legal = lazyPage(() => import("./pages/Legal"));
const Help = lazyPage(() => import("./pages/Help"));
const AdminPanel = lazyPage(() => import("./pages/admin/AdminPanel"));
const StorePreview = lazyPage(() => import("./pages/restaurant/StorePreview"));
const Team = lazyPage(() => import("./pages/restaurant/Team"));
import { CounterWatch } from "@/components/PinGate";
const StoreNoticesPage = lazyPage(() => import("./pages/restaurant/StoreNoticesPage"));
const CashierMode = lazyPage(() => import("./pages/restaurant/CashierMode"));

const Discover = lazyPage(() => import("./pages/customer/Discover"));
const StorePage = lazyPage(() => import("./pages/customer/StorePage"));
const MyStamps = lazyPage(() => import("./pages/customer/MyStamps"));
const Scan = lazyPage(() => import("./pages/customer/Scan"));
const RedeemScreen = lazyPage(() => import("./pages/customer/RedeemScreen"));
const History = lazyPage(() => import("./pages/customer/History"));
const ProfilePage = lazyPage(() => import("./pages/customer/ProfilePage"));
const Notifications = lazyPage(() => import("./pages/customer/Notifications"));

const Dashboard = lazyPage(() => import("./pages/restaurant/Dashboard"));
const Welcome = lazyPage(() => import("./pages/restaurant/Welcome"));
const CounterKit = lazyPage(() => import("./pages/restaurant/CounterKit"));
const SaleQR = lazyPage(() => import("./pages/restaurant/SaleQR"));
const ValidateRedemption = lazyPage(() => import("./pages/restaurant/ValidateRedemption"));
const Redemptions = lazyPage(() => import("./pages/restaurant/Redemptions"));
const Customers = lazyPage(() => import("./pages/restaurant/Customers"));
const Rewards = lazyPage(() => import("./pages/restaurant/Rewards"));
const Menu = lazyPage(() => import("./pages/restaurant/Menu"));
const Campaigns = lazyPage(() => import("./pages/restaurant/Campaigns"));
const Reports = lazyPage(() => import("./pages/restaurant/Reports"));
const Settings = lazyPage(() => import("./pages/restaurant/Settings"));
const AtRisk = lazyPage(() => import("./pages/restaurant/AtRisk"));
const Security = lazyPage(() => import("./pages/restaurant/Security"));
const Nps = lazyPage(() => import("./pages/restaurant/Nps"));
const Integrations = lazyPage(() => import("./pages/restaurant/Integrations"));
const Plan = lazyPage(() => import("./pages/restaurant/Plan"));

/** /scan?c=TOKEN: link do QR de venda aberto pela câmera do celular. */
function ScanLink() {
  const { search } = useLocation();
  return <Navigate to={`/app/escanear${search}`} replace />;
}

function LegacyStore() {
  const { slug } = useParams();
  const { role, restaurant, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  // o dono abrindo o link da própria loja vê a página como cliente, em vez de voltar ao painel
  if (isAdmin(role) && restaurant?.slug === slug) return <Navigate to="/restaurant/ver-loja" replace />;
  return <Navigate to={`/app/loja/${slug}`} replace />;
}

/** /ajuda é do cliente; os links antigos com ?para=loja seguem para a ajuda do parceiro. */
function CustomerHelp() {
  const { search } = useLocation();
  return new URLSearchParams(search).get("para") === "loja" ? <Navigate to="/parceiros/ajuda" replace /> : <Help audience="customer" />;
}

/** Inicial: site para a loja. O app do cliente instalado antes da troca ainda abre em "/", e segue para o site dele. */
function Home() {
  // "default" = primeira tela ao abrir o app, e não um toque no logo
  const opening = useLocation().key === "default";
  return opening && isStandalone() ? <Navigate to="/clientes" replace /> : <PartnerLanding />;
}

/** Endereço antigo do site da loja, que pode estar salvo ou impresso: mantém a seção (#planos). */
function OldPartnerHome() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/", search, hash }} replace />;
}

export default function App() {
  useSiteMeta(useLocation().pathname);
  if (!supabaseConfigured) {
    return (
      <div className="grid min-h-[100svh] place-items-center p-6 text-center">
        <div className="card max-w-md p-8">
          <h1 className="text-2xl font-bold">Conecte o Supabase</h1>
          <p className="mt-2 text-ink-500">Defina VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (veja o README).</p>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<FullScreenLoader />}>
      <OfflineBanner />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/clientes" element={<Landing />} />
        <Route path="/parceiros" element={<OldPartnerHome />} />
        <Route path="/parceiros/ajuda" element={<Help audience="partner" />} />
        <Route path="/parceiros/*" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<AuthPage key="cliente" kind="customer" />} />
        <Route path="/cadastro" element={<AuthPage key="cliente" kind="customer" initialMode="signup" />} />
        <Route path="/restaurant/login" element={<AuthPage key="loja" kind="restaurant" />} />
        <Route path="/restaurant/cadastro" element={<AuthPage key="loja" kind="restaurant" initialMode="signup" />} />
        <Route path="/esqueci-senha" element={<ForgotPassword />} />
        <Route path="/redefinir-senha" element={<ResetPassword />} />
        <Route path="/scan" element={<ScanLink />} />
        <Route path="/r/:token" element={<RedeemInfo />} />
        <Route path="/status" element={<Status />} />
        <Route path="/ajuda" element={<CustomerHelp />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="/termos" element={<Legal kind="termos" />} />
        <Route path="/privacidade" element={<Legal kind="privacidade" />} />
        <Route path="/loja/:slug" element={<LegacyStore />} />

        <Route element={<RequireRole role="customer" />}>
          <Route element={<CustomerLayout />}>
            <Route path="/app" element={<Discover />} />
            <Route path="/app/loja/:slug" element={<StorePage />} />
            <Route path="/app/selos" element={<MyStamps />} />
            <Route path="/app/escanear" element={<Scan />} />
            <Route path="/app/resgate/:id" element={<RedeemScreen />} />
            <Route path="/app/historico" element={<History />} />
            <Route path="/app/perfil" element={<ProfilePage />} />
            <Route path="/app/avisos" element={<Notifications />} />
          </Route>
        </Route>

        <Route element={<RequireRole role="restaurant" />}>
          <Route path="/restaurant/boas-vindas" element={<Welcome />} />
          <Route path="/restaurant/ver-loja" element={<><CounterWatch /><StorePreview /></>} />
          <Route element={<RestaurantLayout />}>
            <Route path="/restaurant" element={<Dashboard />} />
            <Route path="/restaurant/qr-venda" element={<SaleQR />} />
            <Route path="/restaurant/caixa" element={<CashierMode />} />
            <Route path="/restaurant/validar" element={<ValidateRedemption />} />
            <Route path="/restaurant/resgates" element={<Redemptions />} />
            <Route path="/restaurant/clientes" element={<Customers />} />
            <Route path="/restaurant/recompensas" element={<Rewards />} />
            <Route path="/restaurant/cardapio" element={<Menu />} />
            <Route path="/restaurant/campanhas" element={<Campaigns />} />
            <Route path="/restaurant/relatorios" element={<Reports />} />
            <Route path="/restaurant/kit" element={<CounterKit />} />
            <Route path="/restaurant/configuracoes" element={<Settings />} />
            <Route path="/restaurant/avisos" element={<StoreNoticesPage />} />
            <Route path="/restaurant/equipe" element={<Team />} />
            <Route path="/restaurant/plano" element={<Plan />} />
            <Route path="/restaurant/risco" element={<AtRisk />} />
            <Route path="/restaurant/seguranca" element={<Security />} />
            <Route path="/restaurant/nps" element={<Nps />} />
            <Route path="/restaurant/integracoes" element={<Integrations />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
