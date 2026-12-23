import { Link, Navigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Gift, QrCode, Store, Star } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { homeFor } from "@/auth/guards";
import { Logo } from "@/components/Logo";
import { FullScreenLoader } from "@/components/ui";

export default function Landing() {
  const { user, role, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user && role) return <Navigate to={homeFor(role)} replace />;

  return (
    <div className="min-h-[100svh] bg-ink-800 text-white">
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="mx-auto max-w-5xl px-5 safe-t">
          <header className="flex h-20 items-center justify-between">
            <Logo light />
            <Link to="/restaurant/login" className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-white/80 hover:bg-white/10">
              <Store className="h-4 w-4" /> Sou restaurante
            </Link>
          </header>

          <div className="grid items-center gap-10 pb-14 pt-6 md:grid-cols-2 md:pt-12">
            <div>
              <h1 className="font-display text-[40px] font-extrabold leading-[1.05] text-white sm:text-[52px]">
                O cartão fidelidade que não amassa nem se perde.
              </h1>
              <p className="mt-4 max-w-md text-lg text-white/75">
                Escaneie o QR no caixa, junte selos e troque por recompensas nos seus restaurantes e cafés favoritos.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/cadastro" className="inline-flex min-h-[54px] items-center gap-2 rounded-2xl bg-brand-500 px-6 text-lg font-semibold shadow-glow hover:bg-brand-600">
                  Criar conta grátis <ArrowRight className="h-5 w-5" />
                </Link>
                <Link to="/login" className="inline-flex min-h-[54px] items-center rounded-2xl border-2 border-white/25 px-6 text-lg font-semibold hover:bg-white/10">
                  Entrar
                </Link>
              </div>
            </div>

            {/* tíquete ilustrativo */}
            <motion.div initial={{ opacity: 0, y: 24, rotate: -4 }} animate={{ opacity: 1, y: 0, rotate: -3 }} transition={{ duration: 0.6 }} className="mx-auto w-full max-w-sm">
              <div className="ticket-wrap">
                <div className="ticket bg-white p-0 text-ink-800" style={{ ["--notch-y" as string]: "96px" }}>
                  <div className="flex h-24 items-center gap-4 px-6">
                    <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 font-display text-xl font-bold text-white">CG</div>
                    <div>
                      <p className="font-display text-lg font-bold">Café Grão Fino</p>
                      <p className="text-sm text-ink-400">7 de 10 selos</p>
                    </div>
                  </div>
                  <div className="mx-6 border-t-2 border-dashed border-ink-100" />
                  <div className="grid grid-cols-5 gap-2.5 p-6">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <motion.div
                        key={i}
                        initial={i < 7 ? { scale: 2, opacity: 0 } : false}
                        animate={{ scale: 1, opacity: 1, rotate: ((i * 37) % 17) - 8 }}
                        transition={{ delay: 0.5 + i * 0.12, type: "spring", stiffness: 380, damping: 14 }}
                        className={i < 7 ? "grid aspect-square place-items-center rounded-full bg-brand-500" : "aspect-square rounded-full border-2 border-dashed border-ink-200"}
                      >
                        {i < 7 && <Star className="h-1/2 w-1/2 text-white" fill="currentColor" />}
                        {i === 9 && <Gift className="m-auto mt-[25%] h-1/2 w-1/2 text-brand-400" />}
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-center text-xs text-white/50">Exemplo ilustrativo</p>
            </motion.div>
          </div>
        </div>
      </div>

      <section className="bg-ink-50 text-ink-800">
        <div className="mx-auto grid max-w-5xl gap-6 px-5 py-14 sm:grid-cols-3">
          {[
            { icon: QrCode, t: "Escaneie no caixa", d: "Depois de pagar, o atendente mostra um QR. Leia pelo app e os selos caem na hora." },
            { icon: Star, t: "Junte selos", d: "Acompanhe quantos faltam em cada loja. Nada de cartão esquecido em casa." },
            { icon: Gift, t: "Resgate prêmios", d: "Escolha a recompensa, mostre o QR de resgate e pronto: confirmado na sua tela." }
          ].map((s) => (
            <div key={s.t} className="card p-6">
              <s.icon className="h-7 w-7 text-brand-500" />
              <h3 className="mt-3 text-lg font-bold">{s.t}</h3>
              <p className="mt-1 text-ink-500">{s.d}</p>
            </div>
          ))}
        </div>
        <div className="mx-auto max-w-5xl px-5 pb-14">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-brand-500 p-6 text-white sm:p-8">
            <div>
              <h2 className="text-2xl font-bold text-white">Tem um restaurante ou café?</h2>
              <p className="mt-1 text-white/85">Crie seu programa de fidelidade em minutos e acompanhe quem volta.</p>
            </div>
            <Link to="/restaurant/cadastro" className="inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-white px-5 font-semibold text-brand-600">
              Cadastrar restaurante <ArrowRight className="h-5 w-5" />
            </Link>
          </div>
          <p className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-2 text-center text-sm text-ink-400">
            <Link to="/status" className="hover:text-ink-700">Status da plataforma</Link>
            <Link to="/ajuda" className="hover:text-ink-700">Ajuda</Link>
            <Link to="/termos" className="hover:text-ink-700">Termos de uso</Link>
            <Link to="/privacidade" className="hover:text-ink-700">Privacidade</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
