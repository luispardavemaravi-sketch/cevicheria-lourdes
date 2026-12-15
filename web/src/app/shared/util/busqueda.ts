/**
 * Texto de busqueda comparable: sin acentos, sin mayusculas y sin espacios sobrantes. Es de presentacion
 * (filtros instantaneos de listas ya cargadas), no una regla de negocio.
 */
export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** true si `consulta` (vacia = todo) aparece en alguno de los textos. */
export function coincideBusqueda(consulta: string, ...textos: (string | null | undefined)[]): boolean {
  const q = normalizarBusqueda(consulta);
  return q === '' || textos.some((t) => normalizarBusqueda(t ?? '').includes(q));
}
