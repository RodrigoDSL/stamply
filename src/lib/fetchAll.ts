type Page<T> = { data: T[] | null; error: unknown };

/** O Supabase devolve no máximo 1000 linhas por resposta: busca em páginas. A consulta precisa de ordem fixa. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<Page<T>>, size = 1000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if ((data?.length ?? 0) < size) return out;
  }
}
