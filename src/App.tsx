import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { RequireRole } from "./auth/guards";
import { FullScreenLoader } from "./components/ui";
import { OfflineBanner } from "./components/OfflineBanner";
import { CustomerLayout } from "./layouts/CustomerLayout";
import { RestaurantLayout } from "./layouts/RestaurantLayout";
import { supabaseConfigured } from "./lib/supabase";
import Landing from "./pages/Landing";
import AuthPage from "./pages/auth/AuthPage";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import RedeemInfo from "./pages/RedeemInfo";
const Status = lazy(() => import("./pages/Status"));
const Legal = lazy(() => import("./pages/Legal"));
const Help = lazy(() => import("./pages/Help"));
const AdminPanel = lazy(() => import("./pages/admin/AdminPanel"));
const CashierMode = lazy(() => import("./pages/restaurant/CashierMode"));

const Discover = lazy(() => import("./pages/customer/Discover"));
const StorePage = lazy(() => import("./pages/customer/StorePage"));
const MyStamps = lazy(() => import("./pages/customer/MyStamps"));
const Scan = lazy(() => import("./pages/customer/Scan"));
const RedeemScreen = lazy(() => import("./pages/customer/RedeemScreen"));
const History = lazy(() => import("./pages/customer/History"));
const ProfilePage = lazy(() => import("./pages/customer/ProfilePage"));
const Notifications = lazy(() => import("./pages/customer/Notifications"));

const Dashboard = lazy(() => import("./pages/restaurant/Dashboard"));
const Welcome = lazy(() => import("./pages/restaurant/Welcome"));
const CounterKit = lazy(() => import("./pages/restaurant/CounterKit"));
const SaleQR = lazy(() => import("./pages/restaurant/SaleQR"));
const ValidateRedemption = lazy(() => import("./pages/restaurant/ValidateRedemption"));
const Redemptions = lazy(() => import("./pages/restaurant/Redemptions"));
const Customers = lazy(() => import("./pages/restaurant/Customers"));
const Rewards = lazy(() => import("./pages/restaurant/Rewards"));
const Menu = lazy(() => import("./pages/restaurant/Menu"));
const Campaigns = lazy(() => import("./pages/restaurant/Campaigns"));
const Reports = lazy(() => import("./pages/restaurant/Reports"));
const Settings = lazy(() => import("./pages/restaurant/Settings"));
const AtRisk = lazy(() => import("./pages/restaurant/AtRisk"));
const Security = lazy(() => import("./pages/restaurant/Security"));
const Nps = lazy(() => import("./pages/restaurant/Nps"));
const Integrations = lazy(() => import("./pages/restaurant/Integrations"));
const Plan = lazy(() => import("./pages/restaurant/Plan"));

/** /scan?c=TOKEN: link do QR de venda aberto pela câmera do celular. */
function ScanLink() {
  const { search } = useLocation();
  return <Navigate to={`/app/escanear${search}`} replace />;
}

function LegacyStore() {
  const { slug } = useParams();
  return <Navigate to={`/app/loja/${slug}`} replace />;
}

export default function App() {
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
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<AuthPage kind="customer" />} />
        <Route path="/cadastro" element={<AuthPage kind="customer" initialMode="signup" />} />
        <Route path="/restaurant/login" element={<AuthPage kind="restaurant" />} />
        <Route path="/restaurant/cadastro" element={<AuthPage kind="restaurant" initialMode="signup" />} />
        <Route path="/esqueci-senha" element={<ForgotPassword />} />
        <Route path="/redefinir-senha" element={<ResetPassword />} />
        <Route path="/scan" element={<ScanLink />} />
        <Route path="/r/:token" element={<RedeemInfo />} />
        <Route path="/status" element={<Status />} />
        <Route path="/ajuda" element={<Help />} />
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
