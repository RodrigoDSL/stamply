/** Conquistas do cliente, calculadas a partir do próprio histórico de selos. Puro. */
export type Move = { kind: string; delta: number; restaurant_id: string; created_at: string };
export type Achievement = { id: string; title: string; text: string; done: boolean; progress: number; goal: number };

export function achievements(moves: Move[]): Achievement[] {
  const earned = moves.filter((m) => m.delta > 0 && m.kind !== "adjust");
  const totalStamps = earned.reduce((a, m) => a + m.delta, 0);
  const stores = new Set(earned.map((m) => m.restaurant_id)).size;
  const prizes = moves.filter((m) => m.kind === "redeem").length;
  // visitas = dias diferentes com selo, por loja
  const visitsBy = new Map<string, Set<string>>();
  for (const m of earned.filter((x) => x.kind === "earn")) {
    const s = visitsBy.get(m.restaurant_id) ?? new Set<string>();
    s.add(m.created_at.slice(0, 10));
    visitsBy.set(m.restaurant_id, s);
  }
  const loyal = Math.max(0, ...[...visitsBy.values()].map((s) => s.size));
  const birthday = moves.some((m) => m.kind === "birthday");
  const friend = moves.some((m) => m.kind === "referral");

  const mk = (id: string, title: string, text: string, progress: number, goal: number): Achievement =>
    ({ id, title, text, progress: Math.min(progress, goal), goal, done: progress >= goal });
  return [
    mk("first", "Primeiro selo", "Ganhe seu primeiro selo", totalStamps, 1),
    mk("prize", "Primeiro prêmio", "Resgate um prêmio", prizes, 1),
    mk("explorer", "Explorador", "Junte selos em 5 lojas diferentes", stores, 5),
    mk("loyal", "Cliente fiel", "Visite a mesma loja em 10 dias diferentes", loyal, 10),
    mk("collector", "Colecionador", "Some 50 selos", totalStamps, 50),
    mk("vip", "Caçador de prêmios", "Resgate 10 prêmios", prizes, 10),
    mk("friend", "Bom de indicação", "Ganhe selos indicando um amigo", friend ? 1 : 0, 1),
    mk("bday", "Parabéns!", "Ganhe selos de aniversário", birthday ? 1 : 0, 1)
  ];
}
