import { Link } from "react-router-dom";
import { ScanLine } from "lucide-react";
import { Logo } from "@/components/Logo";

/** Quem abrir o QR de resgate pela câmera comum cai aqui: ele é para o caixa ler no painel. */
export default function RedeemInfo() {
  return (
    <div className="grid min-h-[100svh] place-items-center bg-ink-50 p-6 text-center">
      <div className="max-w-sm">
        <Logo className="justify-center" />
        <div className="card mt-6 p-8">
          <ScanLine className="mx-auto h-12 w-12 text-brand-500" />
          <h1 className="mt-3 text-2xl font-bold">QR de resgate</h1>
          <p className="mt-2 text-ink-500">Este código é lido pelo atendente em “Validar resgate”, no painel do restaurante.</p>
          <Link to="/restaurant/validar" className="mt-6 inline-flex min-h-[46px] items-center rounded-2xl bg-ink-800 px-5 font-semibold text-white">Sou do restaurante</Link>
        </div>
      </div>
    </div>
  );
}
