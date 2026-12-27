import { CONTACTO_EMAIL } from './config'
import { avisoPrueba } from './dominio/prueba'

// Franja bajo la cabecera: avisa cuándo vence la prueba gratis. Solo el gerente ve el botón para activar el plan.
export default function AvisoPrueba({ venceEn, agencia, esGerente }: { venceEn: string; agencia: string; esGerente: boolean }) {
  const a = avisoPrueba(new Date(venceEn))
  if (!a) return null
  const asunto = encodeURIComponent(`Quiero activar mi plan - ${agencia}`)
  return (
    <div className={`prueba ${a.nivel}`} role="status">
      <span className="prueba-txt"><i aria-hidden="true" />{a.texto}</span>
      {esGerente && <a href={`mailto:${CONTACTO_EMAIL}?subject=${asunto}`}>Activar mi plan</a>}
    </div>
  )
}
