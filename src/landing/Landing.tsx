import { useEffect, useRef } from 'react'
import { CONTACTO_EMAIL } from '../config'
import Logo from './Logo'
import { Rombos, Franjas } from './Formas'
import { MockParaHoy, MockTienda, MockGrafico, MockFicha } from './Mockups'
import './landing.css'

const REGISTRO = '/?registro'
const INGRESO = '/?ingresar'

const FUENTES = ['WhatsApp', 'Instagram', 'Mercado Libre', 'Salón', 'Tienda web', 'Llamadas', 'Excel y CSV']

// Todos los efectos de la landing viven acá y se arman una sola vez.
// Usan el DOM directo (clases y variables CSS) para no re-renderizar al scrollear.
function useEfectos(raiz: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = raiz.current
    if (!el) return
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // 1. Aparición gradual al entrar en pantalla
    const rv = Array.from(el.querySelectorAll<HTMLElement>('.rv'))
    const contar = (n: HTMLElement) => {
      const fin = Number(n.dataset.count)
      const dur = 1400
      const t0 = performance.now()
      const paso = (t: number) => {
        const p = Math.min(1, (t - t0) / dur)
        const e = 1 - Math.pow(1 - p, 3)
        n.textContent = String(Math.round(fin * e))
        if (p < 1) requestAnimationFrame(paso)
      }
      if (calmo) n.textContent = String(fin)
      else requestAnimationFrame(paso)
    }
    const io = new IntersectionObserver(
      (items) => {
        for (const it of items) {
          if (!it.isIntersecting) continue
          const n = it.target as HTMLElement
          n.classList.add('in')
          n.querySelectorAll<HTMLElement>('[data-count]').forEach(contar)
          if (n.dataset.count) contar(n)
          io.unobserve(n)
        }
      },
      { threshold: 0.18, rootMargin: '0px 0px -6% 0px' },
    )
    rv.forEach((n) => io.observe(n))

    // 2. Barra de progreso, barra superior con vidrio y parallax
    const barra = el.querySelector<HTMLElement>('.lp-progreso')
    const nav = el.querySelector<HTMLElement>('.lp-nav')
    const par = Array.from(el.querySelectorAll<HTMLElement>('[data-speed]'))
    let marco = 0
    const alScrollear = () => {
      marco = 0
      const y = window.scrollY
      const max = document.documentElement.scrollHeight - window.innerHeight
      if (barra) barra.style.transform = `scaleX(${max > 0 ? y / max : 0})`
      nav?.classList.toggle('vidrio', y > 24)
      if (!calmo) {
        for (const p of par) {
          const r = p.getBoundingClientRect()
          const centro = r.top + r.height / 2 - window.innerHeight / 2
          p.style.setProperty('--py', `${(-centro * Number(p.dataset.speed)).toFixed(1)}px`)
        }
      }
    }
    const pedir = () => { if (!marco) marco = requestAnimationFrame(alScrollear) }
    alScrollear()
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)

    // 3. Inclinación 3D de las tarjetas con el puntero (solo con mouse)
    const limpiar: Array<() => void> = []
    if (!calmo && window.matchMedia('(hover: hover)').matches) {
      el.querySelectorAll<HTMLElement>('.tilt').forEach((t) => {
        const mover = (e: PointerEvent) => {
          const r = t.getBoundingClientRect()
          const x = (e.clientX - r.left) / r.width - 0.5
          const y = (e.clientY - r.top) / r.height - 0.5
          t.style.setProperty('--rx', `${(-y * 7).toFixed(2)}deg`)
          t.style.setProperty('--ry', `${(x * 9).toFixed(2)}deg`)
          t.style.setProperty('--gx', `${((x + 0.5) * 100).toFixed(0)}%`)
          t.style.setProperty('--gy', `${((y + 0.5) * 100).toFixed(0)}%`)
        }
        const salir = () => { t.style.setProperty('--rx', '0deg'); t.style.setProperty('--ry', '0deg') }
        t.addEventListener('pointermove', mover)
        t.addEventListener('pointerleave', salir)
        limpiar.push(() => { t.removeEventListener('pointermove', mover); t.removeEventListener('pointerleave', salir) })
      })
    }

    return () => {
      io.disconnect()
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
      if (marco) cancelAnimationFrame(marco)
      limpiar.forEach((f) => f())
    }
  }, [raiz])
}

function Etiqueta({ children, claro }: { children: string; claro?: boolean }) {
  return <p className={`lp-eyebrow ${claro ? 'claro' : ''}`}><i />{children}</p>
}

function Titulo({ fuerte, suave, claro }: { fuerte: string; suave: string; claro?: boolean }) {
  return (
    <h2 className={`lp-h2 ${claro ? 'claro' : ''}`}>
      <b>{fuerte}</b> <span>{suave}</span>
    </h2>
  )
}

export default function Landing() {
  const raiz = useRef<HTMLDivElement>(null)
  useEfectos(raiz)

  return (
    <div className="lp" ref={raiz}>
      <div className="lp-progreso" aria-hidden />

      {/* ───── Barra superior ───── */}
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <a href="/" className="lp-logo" aria-label="Gentork, inicio"><Logo alto={26} /></a>
          <nav className="lp-links" aria-label="Secciones">
            <a href="#leads">Leads</a>
            <a href="#score">Lead Score</a>
            <a href="#repesca">Repesca</a>
            <a href="#tienda">Stock y tienda</a>
            <a href="#indicadores">Indicadores</a>
          </nav>
          <div className="lp-nav-cta">
            <a href={INGRESO} className="lp-ingresar">Ingresar</a>
            <a href={REGISTRO} className="lp-btn lp-btn-p sm">Registrarse</a>
          </div>
        </div>
      </header>

      {/* ───── Hero ───── */}
      <section className="lp-hero">
        <div className="lp-hero-bg" aria-hidden>
          <Franjas className="fr fr-a" />
          <Franjas className="fr fr-b" invertido />
          <div className="malla" />
          <div className="halo h1" /><div className="halo h2" />
          <div className="romb-grande" data-speed="0.12"><Rombos /></div>
        </div>
        <div className="lp-wrap lp-hero-in">
          <div className="lp-hero-txt">
            <p className="lp-eyebrow claro rv" style={{ ['--i' as string]: 0 }}><i />Software para concesionarias</p>
            <h1 className="rv" style={{ ['--i' as string]: 1 }}>
              <b>Inteligencia comercial</b>
              <span>para el negocio automotor</span>
            </h1>
            <p className="lp-lead rv" style={{ ['--i' as string]: 2 }}>
              Clientes, equipo comercial, inventario y tienda web en una sola plataforma, para concesionarias de autos y de motos.
              Más contexto para cada decisión, más oportunidades para cada unidad.
            </p>
            <div className="lp-hero-btns rv" style={{ ['--i' as string]: 3 }}>
              <a href={REGISTRO} className="lp-btn lp-btn-p big">Probalo gratis 14 días</a>
              <a href="#leads" className="lp-btn lp-btn-g big">Ver cómo funciona</a>
            </div>
            <p className="lp-nota rv" style={{ ['--i' as string]: 4 }}>Sin tarjeta. Funciona desde el navegador, en celular o computadora.</p>
          </div>
          <div className="lp-hero-vis rv" style={{ ['--i' as string]: 2 }}>
            <div className="vis-base" data-speed="0.05"><MockParaHoy /></div>
            <div className="flota f-a" data-speed="-0.06">
              <span className="pulso" />
              <div><small>Nueva oportunidad</small><b>3 clientes buscan un SUV</b></div>
            </div>
            <div className="flota f-b" data-speed="0.09">
              <small>Lead Score</small>
              <div className="mini-barra"><i /></div>
              <b>Caliente · 82</b>
            </div>
          </div>
        </div>
        <a href="#fuentes" className="lp-scroll" aria-label="Bajar"><i /></a>
      </section>

      {/* ───── Fuentes ───── */}
      <section className="lp-fuentes" id="fuentes">
        <div className="lp-wrap">
          <p className="rv">Todas sus consultas, en un solo lugar</p>
        </div>
        <div className="marquee" aria-hidden>
          <div className="pista">
            {[...FUENTES, ...FUENTES, ...FUENTES, ...FUENTES].map((f, i) => <span key={i}><i />{f}</span>)}
          </div>
        </div>
      </section>

      {/* ───── Números ───── */}
      <section className="lp-numeros">
        <div className="lp-wrap lp-nums">
          {[
            { n: 14, t: 'días de prueba gratis' },
            { n: 100, t: 'puntos de Lead Score' },
            { n: 4, t: 'miradas de indicadores' },
            { n: 1, t: 'sola plataforma' },
          ].map((x, i) => (
            <div className="num rv" key={x.t} style={{ ['--i' as string]: i }}>
              <b data-count={x.n}>0</b>
              <span>{x.t}</span>
            </div>
          ))}
        </div>
      </section>

      {/* ───── Gestión de leads ───── */}
      <section className="lp-sec claro" id="leads">
        <div className="lp-rombos-fondo" aria-hidden><Rombos claro /></div>
        <div className="lp-wrap">
          <div className="lp-cab rv">
            <Etiqueta>Gestión de leads</Etiqueta>
            <Titulo fuerte="Cada consulta," suave="una oportunidad" />
            <p className="lp-sub">Del primer contacto al cierre, con trazabilidad. Centralice las consultas de WhatsApp, Instagram, Mercado Libre, salón y web.</p>
          </div>
          <div className="lp-dos">
            <div className="lp-cartas">
              {[
                ['Consultas', 'WhatsApp, Instagram, Mercado Libre, salón y tienda web, todas en la misma base.'],
                ['Ficha del cliente', 'Datos, vehículo de interés, etapa, tareas e historial en una sola pantalla.'],
                ['Importación', 'Traiga su base anterior desde Excel y CSV, sin volver a cargar nada.'],
                ['Agenda', 'Próximos contactos y registro rápido de avances.'],
                ['Contacto directo', 'Acceso a WhatsApp o llamada con un toque.'],
                ['Pérdidas', 'Registro de motivos para entender por qué no se cerró.'],
              ].map(([t, d], i) => (
                <article className="carta tilt rv" key={t} style={{ ['--i' as string]: i % 3 }}>
                  <span className="n">0{i + 1}</span>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </article>
              ))}
            </div>
            <div className="lp-mock-col rv">
              <div className="inclinada" data-speed="0.04"><MockFicha /></div>
            </div>
          </div>
        </div>
      </section>

      {/* ───── Lead Score ───── */}
      <section className="lp-sec oscuro" id="score">
        <div className="lp-rombos-fondo der" aria-hidden><Rombos /></div>
        <div className="lp-wrap lp-dos inv">
          <div className="lp-cab rv">
            <Etiqueta claro>Lead Score</Etiqueta>
            <Titulo claro fuerte="¿A quién contactar" suave="primero?" />
            <p className="lp-sub claro">
              Un puntaje según la actividad del cliente clasifica cada oportunidad en fría, tibia o caliente.
              La vista “Para hoy” ordena las prioridades del equipo.
            </p>
            <div className="escala rv">
              <div className="escala-b"><i /></div>
              <div className="marcas"><span>0 · Frío</span><span>Tibio</span><span>100 · Caliente</span></div>
            </div>
            <ul className="lp-ticks">
              <li className="rv" style={{ ['--i' as string]: 0 }}>Tareas vencidas primero, para que nada se enfríe.</li>
              <li className="rv" style={{ ['--i' as string]: 1 }}>Calientes sin contacto en 48 h, a la vista.</li>
              <li className="rv" style={{ ['--i' as string]: 2 }}>Puntos configurables por cada agencia.</li>
            </ul>
          </div>
          <div className="lp-score-vis">
            {[
              { n: 'Martín G.', a: 'Corolla 2023', s: 82, t: 'caliente', m: 'Pidió precio y agendó visita' },
              { n: 'Lucía P.', a: 'Hilux 0 km', s: 54, t: 'tibio', m: 'Consultó financiación' },
              { n: 'Diego R.', a: 'Yamaha MT-03 2022', s: 21, t: 'frio', m: 'Sin respuesta hace 6 días' },
            ].map((l, i) => (
              <div className={`lead-fila ${l.t} rv`} key={l.n} style={{ ['--i' as string]: i }}>
                <div className="av">{l.n.split(' ').map((p) => p[0]).join('')}</div>
                <div className="dato"><b>{l.n}</b><small>{l.a} · {l.m}</small></div>
                <div className="pts"><b data-count={l.s}>0</b><small>{l.t === 'frio' ? 'Frío' : l.t === 'tibio' ? 'Tibio' : 'Caliente'}</small></div>
                <div className="mini"><i style={{ width: `${l.s}%` }} /></div>
              </div>
            ))}
            <p className="aclaracion rv">Ejemplo ilustrativo con datos de muestra.</p>
          </div>
        </div>
      </section>

      {/* ───── Repesca inteligente ───── */}
      <section className="lp-sec claro hielo" id="repesca">
        <div className="lp-rombos-fondo" aria-hidden><Rombos claro /></div>
        <div className="lp-wrap">
          <div className="lp-cab ctr rv">
            <Etiqueta>Repesca inteligente</Etiqueta>
            <Titulo fuerte="Ingresa una unidad." suave="Aparecen sus posibles compradores." />
            <p className="lp-sub">GENTORK compara cada vehículo nuevo con lo que buscan sus clientes, identifica coincidencias y explica por qué son compatibles.</p>
          </div>
          <ol className="lp-pasos">
            {[
              ['1', 'Ingresa una unidad', 'El stock suma un vehículo.'],
              ['2', 'Detecta coincidencias', 'Lo compara con lo que busca cada lead.'],
              ['3', 'Explica el motivo', 'Muestra por qué es compatible.'],
              ['4', 'Para hoy', 'Oportunidad lista para contactar por WhatsApp.'],
            ].map(([n, t, d], i) => (
              <li className="paso rv" key={n} style={{ ['--i' as string]: i }}>
                <span className="bola">{n}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
          <div className="lp-detalle rv">
            <p><b>Cada detalle cuenta.</b> <span>Carrocería, año, puertas, marca, condición, transmisión, combustible y presupuesto.</span></p>
            <div className="pildoras">
              {['Carrocería', 'Año', 'Puertas', 'Marca', 'Usado / 0 km', 'Transmisión', 'Combustible', 'Presupuesto'].map((c) => <i key={c}>{c}</i>)}
            </div>
          </div>
        </div>
      </section>

      {/* ───── Stock y tienda ───── */}
      <section className="lp-sec oscuro" id="tienda">
        <div className="lp-rombos-fondo" aria-hidden><Rombos /></div>
        <div className="lp-wrap lp-dos">
          <div className="lp-mock-col rv">
            <div className="telefono" data-speed="0.05"><MockTienda /></div>
          </div>
          <div className="lp-cab rv">
            <Etiqueta claro>Stock + tienda web</Etiqueta>
            <Titulo claro fuerte="Su stock," suave="conectado con la demanda" />
            <p className="lp-sub claro">Publíquelo en una tienda web con la identidad de su agencia, donde cada consulta genera un lead.</p>
            <div className="lp-lista">
              {[
                ['Usados y 0 km', 'De cualquier marca, con fotografías y ficha completa.'],
                ['Estados', 'Disponible, reservado y vendido, siempre al día con el seguimiento de cada lead.'],
                ['Seguimiento', 'Días en stock y consultas abiertas por unidad.'],
                ['Catálogo propio', 'Adaptable a celulares, con filtros y contacto por WhatsApp.'],
                ['Cada consulta', 'Genera un lead y una tarea de primer contacto.'],
              ].map(([t, d], i) => (
                <div className="it rv" key={t} style={{ ['--i' as string]: i }}><b>{t}</b><span>{d}</span></div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ───── Indicadores ───── */}
      <section className="lp-sec claro" id="indicadores">
        <div className="lp-rombos-fondo" aria-hidden><Rombos claro /></div>
        <div className="lp-wrap">
          <div className="lp-cab ctr rv">
            <Etiqueta>Indicadores</Etiqueta>
            <Titulo fuerte="Decisiones" suave="con fundamento" />
            <p className="lp-sub">Conversión por período, antigüedad del stock, roles por usuario y respaldo en CSV.</p>
          </div>
          <div className="lp-miradas">
            {[
              ['01', 'Actividad', 'Consultas, contactos, tareas y evolución de leads.'],
              ['02', 'Conversión', 'Ventas y pérdidas por período, con reportes PDF.'],
              ['03', 'Inventario', 'Antigüedad del stock y unidades sin consultas.'],
              ['04', 'Tienda web', 'Visitas, búsquedas y comportamiento.'],
            ].map(([n, t, d], i) => (
              <article className="mirada tilt rv" key={n} style={{ ['--i' as string]: i }}>
                <span>{n}</span><h3>{t}</h3><p>{d}</p>
              </article>
            ))}
          </div>
          <div className="lp-alerta">
            <div className="rv"><MockGrafico /></div>
            <div className="lp-alerta-txt rv">
              <Etiqueta>Ejemplo de alerta</Etiqueta>
              <div className="trio">
                <div><b data-count="80">0</b><small>visitas</small></div>
                <div><b data-count="0">0</b><small>consultas</small></div>
                <div><b data-count="15">0</b><small>días</small></div>
              </div>
              <h3><b>¿Qué está</b> <span>pasando?</span></h3>
              <p>La señal se convierte en una acción: GENTORK detecta la situación y sugiere revisar el precio o las fotografías.</p>
              <p className="dim">Y lo que buscan y aún no tiene: las búsquedas sin resultados muestran modelos y segmentos que su stock todavía no cubre.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ───── Control y acceso ───── */}
      <section className="lp-sec oscuro corta">
        <div className="lp-wrap lp-control">
          <div className="bloque rv">
            <Etiqueta claro>Control</Etiqueta>
            <h3><b>Orden</b> <span>y seguridad</span></h3>
            <div className="it"><b>Roles</b><span>Cada vendedor ve sus leads; el gerente, toda la agencia.</span></div>
            <div className="it"><b>Datos</b><span>Separados por concesionaria, con respaldo en CSV.</span></div>
          </div>
          <div className="bloque rv" style={{ ['--i' as string]: 1 }}>
            <Etiqueta claro>Acceso</Etiqueta>
            <h3><b>Su agencia,</b> <span>donde esté</span></h3>
            <div className="it"><b>Desde el navegador</b><span>En celular o computadora, con fechas y moneda en formato argentino.</span></div>
            <div className="it"><b>Sin instalar nada</b><span>Ingrese con su cuenta y empiece a trabajar.</span></div>
          </div>
        </div>
      </section>

      {/* ───── Cierre ───── */}
      <section className="lp-cierre">
        <div className="lp-hero-bg" aria-hidden>
          <Franjas className="fr fr-a" />
          <Franjas className="fr fr-b" invertido />
          <div className="malla" />
          <div className="halo h1" />
          <div className="romb-grande" data-speed="0.1"><Rombos /></div>
        </div>
        <div className="lp-wrap cierre-in">
          <p className="lp-eyebrow claro rv"><i />Empiece hoy</p>
          <h2 className="rv" style={{ ['--i' as string]: 1 }}><b>Más contexto para cada decisión.</b><span>Más oportunidades para cada unidad.</span></h2>
          <p className="lp-lead rv" style={{ ['--i' as string]: 2 }}>Más inteligencia para cada venta. Pruebe GENTORK gratis durante 14 días, sin tarjeta.</p>
          <div className="lp-hero-btns ctr rv" style={{ ['--i' as string]: 3 }}>
            <a href={REGISTRO} className="lp-btn lp-btn-p big">Registrarse gratis</a>
            <a href={`mailto:${CONTACTO_EMAIL}?subject=Quiero conocer GENTORK`} className="lp-btn lp-btn-g big">Hablar con nosotros</a>
          </div>
        </div>
      </section>

      <footer className="lp-pie">
        <div className="lp-wrap pie-in">
          <Logo alto={22} />
          <p>Inteligencia comercial para el negocio automotor.</p>
          <nav>
            <a href={INGRESO}>Ingresar</a>
            <a href={REGISTRO}>Registrarse</a>
            <a href={`mailto:${CONTACTO_EMAIL}`}>Contacto</a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
