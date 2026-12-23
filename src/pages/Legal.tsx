import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";

// Texto-base. Revise com um advogado e preencha a razão social e o CNPJ antes de divulgar.
const EMPRESA = "Stamply";
const CONTATO = "suporte@stamply.app";
const ATUALIZADO = "24 de dezembro de 2026";

type Sec = { t: string; p: string[] };

const PRIVACIDADE: Sec[] = [
  { t: "Quem somos", p: [`${EMPRESA} é a plataforma de cartão fidelidade digital usada pelas lojas parceiras. Para clientes, somos controladores dos dados da conta; cada loja é responsável pelo uso que faz das ofertas que envia.`] },
  { t: "Dados que guardamos", p: [
    "Conta: nome, e-mail, celular (opcional) e senha protegida.",
    "Fidelidade: selos ganhos e usados, resgates, lojas visitadas com data e hora, avaliações e lojas favoritas.",
    "Opcionais: data de nascimento (só com sua autorização, para presentes de aniversário) e aceite de ofertas.",
    "Técnicos: assinatura de notificações do aparelho e registros de erro, sem conteúdo pessoal."
  ] },
  { t: "Para que usamos", p: [
    "Creditar selos, liberar e confirmar prêmios e mostrar seu histórico.",
    "Enviar avisos das lojas dentro do app. WhatsApp, e-mail e notificações no celular só com o seu aceite.",
    "Dar à loja números agregados de visitas e retorno. A loja só vê seu e-mail e celular se você aceitou receber ofertas."
  ] },
  { t: "Localização", p: ["A localização serve só para ordenar lojas por distância, na hora, no seu aparelho. Ela não é salva no nosso banco."] },
  { t: "Com quem compartilhamos", p: ["Com a loja onde você junta selos, nos limites acima, e com fornecedores que operam o serviço (hospedagem, envio de e-mail e mensagens, carteira digital). Não vendemos dados."] },
  { t: "Seus direitos (LGPD)", p: [
    "No Perfil, em \"Privacidade e meus dados\", você baixa uma cópia de tudo o que guardamos e pode excluir a conta quando quiser.",
    `Para corrigir dados, revogar consentimentos ou tirar dúvidas, escreva para ${CONTATO}.`
  ] },
  { t: "Quanto tempo guardamos", p: ["Enquanto a conta existir. Ao excluir a conta, apagamos seus dados pessoais; a loja mantém apenas o registro anônimo das vendas, exigido para a contabilidade dela."] },
  { t: "Segurança", p: ["Cada pessoa e cada loja só acessam os próprios dados, com regras aplicadas no banco. As conexões são criptografadas."] }
];

const TERMOS: Sec[] = [
  { t: "O serviço", p: [`${EMPRESA} conecta clientes e lojas num programa de fidelidade: a cada compra a loja pode dar selos, que viram prêmios definidos por ela.`] },
  { t: "Conta", p: ["Você é responsável pela sua senha e pelas informações da conta. Uma conta é pessoal e não pode ser transferida."] },
  { t: "Selos e prêmios", p: [
    "Selos e prêmios não têm valor em dinheiro, não podem ser vendidos nem trocados entre pessoas.",
    "Cada loja define seus prêmios, quantidade de selos, estoque e regras, e responde pela entrega do prêmio.",
    "O QR de resgate é de uso único e vale por tempo limitado. Tentativas de fraude levam ao cancelamento dos selos e da conta."
  ] },
  { t: "Lojas parceiras", p: [
    "A loja se compromete a dar selos só por compras reais, a honrar os prêmios publicados e a usar os contatos dos clientes apenas com consentimento.",
    "Planos pagos são cobrados conforme a tela Plano; o cancelamento vale ao fim do período já pago."
  ] },
  { t: "Disponibilidade", p: ["Trabalhamos para manter o serviço no ar, mas podem ocorrer pausas para manutenção ou falhas de terceiros."] },
  { t: "Mudanças", p: ["Podemos atualizar estes termos. Mudanças importantes serão avisadas no app antes de valer."] },
  { t: "Contato", p: [`Dúvidas: ${CONTATO}. Fica eleito o foro do domicílio do consumidor.`] }
];

export default function Legal({ kind }: { kind: "termos" | "privacidade" }) {
  const nav = useNavigate();
  const secs = kind === "termos" ? TERMOS : PRIVACIDADE;
  const title = kind === "termos" ? "Termos de uso" : "Política de privacidade";
  return (
    <div className="min-h-[100svh] bg-canvas">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/95 backdrop-blur safe-t">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <button onClick={() => (history.length > 1 ? nav(-1) : nav("/"))} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-subtle" aria-label="Voltar">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <Link to="/"><Logo className="text-lg" /></Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-8">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted">Atualizado em {ATUALIZADO}</p>
        <div className="mt-8 space-y-7">
          {secs.map((s, i) => (
            <section key={s.t}>
              <h2 className="text-lg font-bold">{i + 1}. {s.t}</h2>
              {s.p.map((x) => <p key={x} className="mt-2 leading-relaxed text-muted">{x}</p>)}
            </section>
          ))}
        </div>
        <p className="mt-10 text-sm text-muted">
          {kind === "termos" ? <Link to="/privacidade" className="font-semibold text-accent">Ver a política de privacidade</Link> : <Link to="/termos" className="font-semibold text-accent">Ver os termos de uso</Link>}
        </p>
      </main>
    </div>
  );
}
