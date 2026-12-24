import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "sonner";
import App from "./App";
import { AuthProvider } from "./auth/AuthProvider";
import "./index.css";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { UpdateNotice } from "./components/UpdateNotice";
import { installErrorReporting } from "./lib/monitor";
import { rpc } from "./lib/supabase";

// erros do navegador vão para o monitoramento (página /status e alerta do time)
const reportError = installErrorReporting((e) =>
  rpc("log_client_error", { p_message: e.message, p_detail: e.detail, p_where: e.where, p_release: import.meta.env.VITE_APP_VERSION ?? null })
);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary onError={reportError}>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <UpdateNotice />
        <Toaster position="top-center" richColors closeButton toastOptions={{ style: { borderRadius: 16, fontFamily: "Inter" } }} />
      </AuthProvider>
    </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
