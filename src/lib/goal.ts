/** Progresso da meta mensal. Puro. */
export function goalProgress(done: number, goal: number, today: Date) {
  const days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const day = today.getDate();
  const expected = Math.round((goal * day) / days);
  const pct = Math.round((done / goal) * 100);
  const expectedPct = Math.min(100, Math.round((day / days) * 100));
  const left = Math.max(0, goal - done);
  const daysLeft = days - day + 1;
  const message = done >= goal
    ? "Meta batida! Que tal subir a meta do mês que vem?"
    : done >= expected
      ? `No ritmo: faltam ${left} selos em ${daysLeft} dia(s).`
      : `Abaixo do ritmo: para bater a meta, cerca de ${Math.ceil(left / daysLeft)} selos por dia até o fim do mês.`;
  return { done, pct, expected, expectedPct, left, message };
}
