// Maquetas ilustrativas de la app, dibujadas con HTML y SVG. Los datos son de muestra.

function Ventana({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="ven">
      <div className="ven-bar"><i /><i /><i /><span>{titulo}</span></div>
      <div className="ven-cuerpo">{children}</div>
    </div>
  )
}

export function MockParaHoy() {
  const filas = [
    { n: 'Martín G.', a: 'Corolla XEI 2023', m: 'Tarea vencida', t: 'c', s: 82 },
    { n: 'Lucía P.', a: 'Hilux SRV 0 km', m: 'Parece calificar a crédito', t: 't', s: 58 },
    { n: 'Diego R.', a: 'Honda CB 300 0 km', m: 'Contactar hoy', t: 'f', s: 24 },
  ]
  return (
    <Ventana titulo="Para hoy">
      <div className="mp-tabs"><b>Para hoy <em>3</em></b><span>Leads</span><span>Stock</span><span>Resumen</span></div>
      <div className="mp-opor">
        <span className="pulso" />
        <div><b>¡Nueva oportunidad!</b><small>Entró una Amarok 2022 que le encaja a Lucía P.</small></div>
        <u>Enviar</u>
      </div>
      {filas.map((f) => (
        <div className={`mp-fila k-${f.t}`} key={f.n}>
          <div className="av">{f.n.split(' ').map((p) => p[0]).join('')}</div>
          <div className="d"><b>{f.n}</b><small>{f.a}</small><em>{f.m}</em></div>
          <div className="pt">{f.s}</div>
        </div>
      ))}
    </Ventana>
  )
}

export function MockFicha() {
  return (
    <Ventana titulo="Ficha del cliente">
      <div className="mf-cab">
        <div className="av g">MG</div>
        <div><b>Martín G.</b><small>WhatsApp · Asignado a Sofía</small></div>
        <span className="etiq k-c">Caliente · 82</span>
      </div>
      <div className="mf-etapas">
        {['Nuevo', 'Contactado', 'Visita', 'Cotización', 'Reservado'].map((e, i) => (
          <span key={e} className={i <= 2 ? 'ok' : ''}>{e}</span>
        ))}
      </div>
      <div className="mf-auto"><small>Vehículo de interés</small><b>Toyota Corolla XEI 2023</b><em>Disponible · 12 consultas en 30 días</em></div>
      <div className="mf-hist">
        <div><i />Hizo visita y probó la unidad <small>hoy</small></div>
        <div><i />Pidió precio y financiación <small>ayer</small></div>
        <div><i />Consulta por Instagram <small>hace 3 días</small></div>
      </div>
      <div className="mf-acc"><span>WhatsApp</span><span>Llamar</span><span className="p">Registrar</span></div>
    </Ventana>
  )
}

export function MockTienda() {
  const autos: { t: string; d: string; p: string; e: string; moto?: boolean }[] = [
    { t: 'Ford Ranger XLT', d: '2022 · 48.000 km', p: 'USD 34.500', e: '' },
    { t: 'VW Polo Highline', d: '2021 · 36.000 km', p: 'USD 18.900', e: 'Reservado' },
    { t: 'Honda CB 300F Twister', d: '0 km · 300 cc', p: 'Consultar', e: '', moto: true },
  ]
  return (
    <div className="tel">
      <div className="tel-nch" />
      <div className="tel-top"><b>Su Agencia</b><small>Catálogo</small></div>
      <div className="tel-filtros"><i className="on">Todos</i><i>Autos</i><i>Motos</i><i>Pickup</i></div>
      {autos.map((a, i) => (
        <div className="tel-card" key={a.t}>
          <div className={`tel-foto f${i}`}>
            {a.moto ? (
              <svg viewBox="0 0 120 50" aria-hidden><circle cx="26" cy="36" r="9" fill="none" stroke="currentColor" strokeWidth="4" /><circle cx="94" cy="36" r="9" fill="none" stroke="currentColor" strokeWidth="4" /><path d="M26 36 42 20h20l10 8h-18l-8 8M62 20l-6-8h-8M72 28l16-10h8l-2 18" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity=".9" /></svg>
            ) : (
              <svg viewBox="0 0 120 50" aria-hidden><path d="M6 36c0-6 3-9 9-10l12-11c3-3 6-4 10-4h30c5 0 8 1 11 4l11 10c9 1 14 3 14 11v3H6Z" fill="currentColor" opacity=".9" /><circle cx="32" cy="40" r="7" fill="#062255" /><circle cx="92" cy="40" r="7" fill="#062255" /></svg>
            )}
            {a.e && <em>{a.e}</em>}
          </div>
          <div className="tel-info"><b>{a.t}</b><small>{a.d}</small><strong>{a.p}</strong></div>
        </div>
      ))}
      <div className="tel-wsp">Consultar por WhatsApp</div>
    </div>
  )
}

export function MockGrafico() {
  const puntos = [18, 26, 22, 34, 30, 44, 40, 58, 52, 70, 66, 82]
  const w = 420
  const h = 170
  const xs = (i: number) => 14 + (i * (w - 28)) / (puntos.length - 1)
  const ys = (v: number) => h - 16 - (v / 100) * (h - 36)
  const linea = puntos.map((v, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join('')
  const area = `${linea}L${xs(puntos.length - 1)},${h - 16}L${xs(0)},${h - 16}Z`
  const barras = [34, 52, 41, 66, 58, 79]
  return (
    <div className="graf">
      <div className="graf-cab"><b>Rendimiento de la unidad</b><small>Últimos 30 días · datos de muestra</small></div>
      <svg viewBox={`0 0 ${w} ${h}`} className="graf-svg" aria-hidden>
        <defs>
          <linearGradient id="gArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0066ff" stopOpacity=".35" />
            <stop offset="1" stopColor="#0066ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => <line key={i} x1="14" x2={w - 14} y1={20 + i * 40} y2={20 + i * 40} stroke="#0066ff" strokeOpacity=".12" />)}
        <path d={area} fill="url(#gArea)" className="graf-area" />
        <path d={linea} fill="none" stroke="#0066ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="graf-linea" />
        <circle cx={xs(puntos.length - 1)} cy={ys(82)} r="5.5" fill="#fff" stroke="#0066ff" strokeWidth="3" className="graf-punto" />
      </svg>
      <div className="graf-barras">
        {barras.map((b, i) => <i key={i} style={{ height: `${b}%`, ['--i' as string]: i }} />)}
      </div>
      <div className="graf-leyenda"><span><i />Visitas</span><span><i className="b" />Consultas</span></div>
    </div>
  )
}
