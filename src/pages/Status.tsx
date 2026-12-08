import { Link } from "react-router-dom";
import { Activity, CheckCircle2, Clock, Database, RefreshCw, TriangleAlert, XCircle } from "lucide-react";
import { rpc } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";
import { when } from "@/lib/format";
import { Logo } from "@/components/Logo";
import { Button, Skeleton } from "@/components/ui";

type PlatformStatus = {
  status: "operational" | "degraded" | "down";
  checked_at: string;
  database: "ok";
  daily_jobs: { state: "ok" | "late" | "failed" | "unknown"; last_run_at: string | null };
  errors: { state: "ok" | "high"; web_last_hour: number; server_last_hour: number; last_24h: number };
};

const HEAD = {
  operational: { t: "Tudo funcionando", c: "bg-emerald-500", i: CheckCircle2 },
  degraded: { t: "Instabilidade parcial", c: "bg-amber-500", i: TriangleAlert },
  down: { t: "Falha em andamento", c: "bg-red-500", i: XCircle },
  offline: { t: "Sem resposta do servidor", c: "bg-red-500", i: XCircle }
} as const;

function Row({ icon, name, ok, text }: { icon: React.ReactNode; name: string; ok: boolean | null; text: string }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="text-ink-400">{icon}</span>
      <span className="flex-1 font-semibold">{name}</span>
      <span className={`text-sm font-semibold ${ok === null ? "text-ink-400" : ok ? "text-emerald-600" : "text-amber-600"}`}>{text}</span>
    </li>
  );
}

/** Página pública: estado da plataforma em números, sem dados de clientes. */
export default function Status() {
  const { data, loading, error, reload } = useLoad(() => rpc<PlatformStatus>("platform_status"), []);
  const key = error ? "offline" : data?.status ?? "operational";
  const h = HEAD[key];
  const job = data?.daily_jobs;
  const jobText = !job ? "—" : job.state === "ok" ? `Ok · ${when(job.last_run_at!)}` : job.state === "late" ? "Atrasada" : job.state === "failed" ? "Falhou" : "Sem registro ainda";

  return (
    <div className="min-h-[100svh] bg-ink-50 p-5">
      <div className="mx-auto max-w-lg">
        <Link to="/"><Logo /></Link>
        <h1 className="mt-6 text-2xl font-bold">Status da plataforma</h1>
        {loading && !data && !error ? (
          <Skeleton className="mt-4 h-48" />
        ) : (
          <>
            <div className={`mt-4 flex items-center gap-3 rounded-3xl p-5 text-white ${h.c}`} role="status">
              <h.i className="h-7 w-7" />
              <p className="text-lg font-bold">{h.t}</p>
            </div>
            <ul className="card mt-4 divide-y divide-ink-100 px-5">
              <Row icon={<Activity className="h-5 w-5" />} name="App e site" ok={true} text="No ar" />
              <Row icon={<Database className="h-5 w-5" />} name="Banco de dados (selos e resgates)" ok={!error} text={error ? "Sem resposta" : "Ok"} />
              <Row icon={<Clock className="h-5 w-5" />} name="Tarefas diárias (aniversários, lembretes)" ok={job ? job.state === "ok" : null} text={jobText} />
              <Row icon={<TriangleAlert className="h-5 w-5" />} name="Erros na última hora" ok={data ? data.errors.state === "ok" : null}
                text={data ? String(data.errors.web_last_hour + data.errors.server_last_hour) : "—"} />
            </ul>
            <div className="mt-4 flex items-center justify-between text-sm text-ink-400">
              <span>{data ? `Verificado ${when(data.checked_at)}` : ""}</span>
              <Button variant="ghost" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => reload()}>Atualizar</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
