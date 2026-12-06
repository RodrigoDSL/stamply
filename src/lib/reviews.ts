/** Avaliações: estatísticas e convite ao Google. Funções puras. */
export interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  customer_name: string | null;
}

export interface ReviewStats {
  count: number;
  avg: number | null;
  prevAvg: number | null;
  /** variação da média contra os 30 dias anteriores (null se faltar um dos lados) */
  delta: number | null;
  /** quantidade de notas 1..5 (índice 0 = 1 estrela) */
  dist: [number, number, number, number, number];
  recent: ReviewRow[];
}

const DAY = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Últimos 30 dias contra os 30 anteriores. `rows` pode trazer os 60 dias. */
export function reviewStats(rows: readonly ReviewRow[], now: Date = new Date()): ReviewStats {
  const t = now.getTime();
  const cur = rows.filter((r) => t - new Date(r.created_at).getTime() < 30 * DAY);
  const prev = rows.filter((r) => {
    const age = t - new Date(r.created_at).getTime();
    return age >= 30 * DAY && age < 60 * DAY;
  });
  const dist: ReviewStats["dist"] = [0, 0, 0, 0, 0];
  for (const r of cur) if (r.rating >= 1 && r.rating <= 5) dist[r.rating - 1]++;
  const avg = mean(cur.map((r) => r.rating));
  const prevAvg = mean(prev.map((r) => r.rating));
  return {
    count: cur.length,
    avg: avg === null ? null : round1(avg),
    prevAvg: prevAvg === null ? null : round1(prevAvg),
    delta: avg === null || prevAvg === null ? null : round1(avg - prevAvg),
    dist,
    recent: [...cur].filter((r) => r.comment).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  };
}

/** Convida a avaliar no Google só quem deu 4 ou 5 e se a loja tem um link https. */
export function showGoogleInvite(rating: number, url: string | null | undefined): boolean {
  return rating >= 4 && !!url && /^https:\/\/\S+$/.test(url);
}
