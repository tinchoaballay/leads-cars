// Supabase entrega como máximo 1.000 filas por consulta: esto trae todas, de a tandas.
export async function todo<T>(
  consulta: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const filas: T[] = []
  for (;;) {
    const { data, error } = await consulta(filas.length, filas.length + 999)
    if (error) throw new Error(error.message)
    if (!data?.length) return filas
    filas.push(...data)
  }
}
