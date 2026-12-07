// Deja un celular argentino en 10 dígitos (código de área + número), sin 0, 15 ni 54 9.
// Los números de otro país se escriben con + y se respetan.
export function normalizarTelefono(texto: string): string {
  let d = texto.replace(/\D/g, '')
  if (texto.trim().startsWith('+') && !d.startsWith('54')) return `+${d}`
  if (d.length > 10 && d.startsWith('54')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('9')) d = d.slice(1)
  if (d.startsWith('0')) d = d.slice(1)
  if (d.length === 12) {
    const posicion = (d.startsWith('11') ? [2] : [3, 4]).find((i) => d.slice(i, i + 2) === '15')
    if (posicion) d = d.slice(0, posicion) + d.slice(posicion + 2)
  }
  return d
}

export function numeroWhatsApp(texto: string): string {
  const n = normalizarTelefono(texto)
  if (n.startsWith('+')) return n.slice(1)
  return n.length === 10 ? `549${n}` : n
}
