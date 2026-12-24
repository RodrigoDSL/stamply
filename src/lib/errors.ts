/** Mensagens para os códigos de erro devolvidos pelas funções do banco. */

export type ErrorView = { title: string; text: string; tone: "warn" | "error" };

const SALE: Record<string, ErrorView> = {
  not_found: { title: "QR Code não encontrado", text: "Este código não existe no Stamply. Confira se é o QR de venda do caixa.", tone: "error" },
  expired: { title: "QR Code expirado", text: "Este QR passou do prazo. Peça ao atendente para gerar um novo.", tone: "warn" },
  already_used: { title: "QR Code já utilizado", text: "Os selos deste QR já foram entregues. Cada QR vale uma única vez.", tone: "warn" },
  inactive: { title: "QR Code inativo", text: "Este QR foi cancelado pela loja ou o programa está pausado.", tone: "error" },
  not_customer: { title: "Conta de restaurante", text: "Contas de restaurante não acumulam selos. Entre com uma conta de cliente.", tone: "error" },
  not_authenticated: { title: "Entre na sua conta", text: "Faça login para receber os selos.", tone: "warn" }
};

const REDEEM: Record<string, ErrorView> = {
  not_found: { title: "Resgate não encontrado", text: "Nenhum resgate desta loja com esse código. Confira as letras ou peça para o cliente gerar de novo.", tone: "error" },
  expired: { title: "Resgate expirado", text: "O QR de resgate vale 15 minutos. Peça ao cliente para gerar um novo.", tone: "warn" },
  already_used: { title: "Resgate já confirmado", text: "Esta recompensa já foi entregue. Nenhum selo foi descontado de novo.", tone: "warn" },
  inactive: { title: "Resgate cancelado", text: "O cliente cancelou este pedido.", tone: "error" },
  insufficient_stamps: { title: "Selos insuficientes", text: "O cliente não tem selos suficientes para esta recompensa. Nada foi descontado.", tone: "error" },
  out_of_stock: { title: "Recompensa esgotada", text: "O estoque desta recompensa acabou. Ajuste em Recompensas.", tone: "error" },
  daily_limit: { title: "Limite do dia atingido", text: "Esta recompensa já teve todos os resgates permitidos hoje. Nada foi descontado.", tone: "warn" },
  customer_daily_limit: { title: "Cliente já resgatou hoje", text: "Este cliente atingiu o limite diário desta recompensa. Nada foi descontado.", tone: "warn" },
  not_restaurant: { title: "Sem permissão", text: "Só a conta do restaurante pode validar resgates.", tone: "error" },
  // QR do cartão da carteira
  other_store: { title: "Código de outra loja", text: "Este cartão ou resgate é de outra loja do Stamply. Peça o cartão desta loja.", tone: "error" },
  bad_code: { title: "Código incompleto", text: "O código do cartão tem 7 letras e números, e o do resgate tem 6. Confira na tela do cliente.", tone: "warn" },
  code_not_found: { title: "Código não encontrado", text: "Nenhum cartão, resgate ou vale tem este código. Confira as letras e os números na tela do cliente.", tone: "error" },
  card_replaced: { title: "Este código foi trocado", text: "O cliente gerou um código novo e este não vale mais. Peça para abrir o cartão no app.", tone: "warn" },
  invalid_card_stamps: { title: "Quantidade inválida", text: "Pelo cartão, dê de 1 a 10 selos por visita.", tone: "error" },
  self_card: { title: "Este cartão é seu", text: "Ninguém pode confirmar o próprio resgate. Peça a outra pessoa da equipe.", tone: "error" },
  reward_paused: { title: "Recompensa pausada", text: "Esta recompensa não está disponível agora. Nada foi descontado.", tone: "warn" },
  no_program: { title: "Programa pausado", text: "Ative o programa de fidelidade em Recompensas para dar selos.", tone: "warn" },
  unknown_qr: { title: "QR não reconhecido", text: "Leia o QR de resgate do app do cliente ou o QR do cartão na carteira do celular.", tone: "error" },
  card_not_found: { title: "Cartão não reconhecido", text: "Este cartão não existe no Stamply. Peça ao cliente para abrir o cartão pelo app.", tone: "error" },
  old_card: { title: "Cartão desatualizado", text: "Este cartão foi salvo antes da leitura no caixa. Peça ao cliente para tocar em \"Adicionar ao Google Wallet\" de novo no app.", tone: "warn" },
  card_daily_limit: { title: "Limite do cartão atingido hoje", text: "Este cliente já ganhou os selos do dia pelo cartão. Para mais selos, use o QR de venda.", tone: "warn" }
};

const GENERIC: Record<string, string> = {
  not_owner: "Só o dono da loja pode mudar a equipe.",
  invalid_name: "Escreva o nome, com até 40 letras.",
  invalid_pin: "O PIN precisa ter 4 números.",
  invalid_role: "Escolha o cargo: Atendente ou Gerente.",
  weak_pin: "Este PIN é fácil de adivinhar. Evite números repetidos ou em sequência.",
  name_taken: "Já existe alguém com este nome no balcão.",
  people_limit: "O balcão aceita até 30 pessoas.",
  invalid_stamps: "Escolha entre 1 e 50 selos.",
  invalid_ttl: "A validade deve ficar entre 1 e 30 minutos.",
  subscription_blocked: "Painel bloqueado: regularize o plano em Plano para voltar a gerar QR.",
  no_program: "Ative o programa de fidelidade em Recompensas antes de gerar QR.",
  not_restaurant: "Só contas de restaurante podem fazer isso.",
  not_customer: "Só contas de cliente podem fazer isso.",
  insufficient_stamps: "Você ainda não tem selos suficientes.",
  inactive: "Esta recompensa não está disponível agora.",
  out_of_stock: "Esta recompensa esgotou.",
  daily_limit: "Os resgates desta recompensa acabaram por hoje. Volte amanhã!",
  customer_daily_limit: "Você já atingiu o limite de hoje para esta recompensa. Volte amanhã!",
  not_found: "Não encontrado.",
  already_used: "Já foi feito antes.",
  expired: "Este vale venceu.",
  rotate_limit: "Você já trocou o código 5 vezes hoje. Tente de novo amanhã.",
  campaign_invalid: "Esta cartela de campanha não está ativa nesta loja.",
  campaign_not_today: "Esta cartela de campanha não vale hoje (fora dos dias ou do período).",
  campaign_min_amount: "Informe o valor da venda: a cartela de campanha só vale acima do valor mínimo."
};

export const saleError = (code: string): ErrorView =>
  SALE[code] ?? { title: "Não deu certo", text: "Tente de novo em instantes.", tone: "error" };

export const redeemError = (code: string): ErrorView =>
  REDEEM[code] ?? { title: "Não deu certo", text: "Tente de novo em instantes.", tone: "error" };

export const errorText = (code: string) => GENERIC[code] ?? "Algo deu errado. Tente de novo.";

/** Erros técnicos (rede, Supabase) em linguagem simples. */
export function techError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? "";
  if (/subscription_blocked/.test(m)) return "Painel bloqueado: regularize o plano em Plano para voltar a usar este recurso.";
  if (/counter_session_ended/.test(m)) return "Sua identificação no caixa terminou. Digite o PIN de novo.";
  if (/self_stamp/.test(m)) return "Ninguém pode dar selos a si mesmo. Peça a outra pessoa da equipe.";
  if (/staff_limit/.test(m)) return "O plano Essencial permite até 2 funcionários. Mude para o Pro em Plano.";
  if (/Invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  if (/Email not confirmed/i.test(m)) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (/User already registered/i.test(m)) return "Já existe uma conta com este e-mail.";
  if (/Password should be/i.test(m)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/rate limit/i.test(m)) return "Muitas tentativas. Aguarde um minuto e tente de novo.";
  if (/RESEND_API_KEY/.test(m)) return "O envio por e-mail ainda não está disponível no Stamply. Use o aviso no app ou o WhatsApp.";
  if (/LOVABLE_API_KEY|OPENAI_API_KEY/.test(m)) return "As recomendações com IA ainda não estão disponíveis no Stamply. Você pode criar a campanha à mão.";
  if (/non-2xx/i.test(m)) return "O serviço não respondeu como esperado. Tente de novo em instantes.";
  if (/Failed to fetch|Failed to send a request|NetworkError/i.test(m)) return "Sem conexão. Verifique a internet.";
  if (/permission denied|row-level security/i.test(m)) return "Você não tem permissão para isso.";
  return m || "Algo deu errado. Tente de novo.";
}
