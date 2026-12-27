// Aviso de la prueba gratis: crece a medida que se acerca el vencimiento.
export type NivelPrueba = 'info' | 'aviso' | 'urgente'

export type AvisoPrueba = { dias: number; nivel: NivelPrueba; texto: string }

const diaDe = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

// "jueves 8 de enero"
export function fechaLarga(d: Date) {
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')
}

// Días que quedan contando por día de calendario: 0 es hoy, 1 mañana. Si ya venció, null (ahí la cuenta se bloquea).
export function avisoPrueba(venceEn: Date, ahora: Date = new Date()): AvisoPrueba | null {
  if (venceEn.getTime() < ahora.getTime()) return null
  const dias = Math.round((diaDe(venceEn) - diaDe(ahora)) / 86_400_000)
  const nivel: NivelPrueba = dias <= 3 ? 'urgente' : dias <= 7 ? 'aviso' : 'info'
  const fecha = fechaLarga(venceEn)
  const texto =
    dias === 0 ? 'Tu prueba gratis vence hoy'
    : dias === 1 ? `Tu prueba gratis vence mañana (${fecha})`
    : `Tu prueba gratis vence el ${fecha} · quedan ${dias} días`
  return { dias, nivel, texto }
}
