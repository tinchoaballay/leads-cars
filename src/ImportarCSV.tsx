
import { useEffect, useState, type ChangeEvent } from 'react'
import { supabase } from './supabase'
import { normalizarTelefono } from './dominio/telefono'
import {
  CAMPOS_CSV,
  leerCSV,
  decodificarCSV,
  mapearConsultasCSV,
  agruparConsultasCSV,
  type CampoCSV,
  type ConsultaCSV,
  type GrupoCSV,
  type MapeoCSV,
  type ResultadoCSV,
} from './dominio/csv'
import './ImportarCSV.css'

type Duplicado = {
  cliente: string
  telefono: string
  lead_id: string | null
  auto: string | null
  etapa: string | null
  vendedor: string | null
}

type Persona = {
  id: string
  nombre: string
}

type Resolucion = 'unificar' | 'separados' | 'agregar'

type ResumenImportacion = {
  creados: number
  agregados: number
  errores: string[]
}

const ETIQUETAS: Record<CampoCSV, string> = {
  nombre: 'Nombre del cliente',
  telefono: 'Teléfono',
  dni: 'DNI',
  marca: 'Marca',
  modelo: 'Modelo',
  anio: 'Año',
  origen: 'Origen',
  presupuesto: 'Presupuesto',
  forma_pago: 'Forma de pago',
  email: 'Email',
  usado: 'Entrega usado',
  nota: 'Notas u observaciones',
}

const CAMPOS_OBLIGATORIOS: CampoCSV[] = ['nombre', 'telefono']

const FORMAS_PAGO_VALIDAS = ['Contado', 'Financiado', 'Mixto'] as const

function formaPagoValida(valor: string): string {
  const normalizado = valor.trim().toLocaleLowerCase()

  return (
    FORMAS_PAGO_VALIDAS.find(
      (forma) => forma.toLocaleLowerCase() === normalizado,
    ) ?? ''
  )
}

function formaPagoNoReconocida(consulta: ConsultaCSV): boolean {
  return (
    consulta.forma_pago.trim() !== '' &&
    formaPagoValida(consulta.forma_pago) === ''
  )
}

function notaConFormaPagoNoReconocida(consulta: ConsultaCSV): string {
  if (!formaPagoNoReconocida(consulta)) {
    return consulta.nota
  }

  return [
    consulta.nota,
    `Forma de pago informada en el CSV: ${consulta.forma_pago} (valor no reconocido por el CRM).`,
  ]
    .filter(Boolean)
    .join('\n')
}

function detalleConsulta(consulta: ConsultaCSV): string {
  const detalles = [
    `Consulta importada desde CSV (fila ${consulta.fila})`,
    consulta.marca ? `Marca: ${consulta.marca}` : '',
    consulta.modelo ? `Modelo: ${consulta.modelo}` : '',
    consulta.anio ? `Año: ${consulta.anio}` : '',
    consulta.presupuesto ? `Presupuesto: ${consulta.presupuesto}` : '',
    consulta.forma_pago ? `Forma de pago: ${consulta.forma_pago}` : '',
    consulta.email ? `Email: ${consulta.email}` : '',
    consulta.usado ? 'Quiere entregar un usado' : '',
    consulta.nota ? `Observaciones: ${consulta.nota}` : '',
    formaPagoNoReconocida(consulta)
      ? `Forma de pago informada en el CSV: ${consulta.forma_pago} (valor no reconocido por el CRM).`
      : '',
  ].filter(Boolean)

  return detalles.join('\n')
}

function Opcion({
  grupo,
  elegida,
  elegir,
  titulo,
  detalle,
}: {
  grupo: string
  elegida: boolean
  elegir: () => void
  titulo: string
  detalle: string
}) {
  return (
    <label className="opcion">
      <input type="radio" name={grupo} checked={elegida} onChange={elegir} />
      <span className="opcion-marca" aria-hidden="true" />
      <span className="opcion-texto">
        <strong>{titulo}</strong>
        <small>{detalle}</small>
      </span>
    </label>
  )
}

export default function ImportarCSV({
  esGerente,
  cerrar,
  guardado,
}: {
  esGerente: boolean
  cerrar: () => void
  guardado: (mensaje: string) => void
}) {
  const db = supabase!

  const [paso, setPaso] = useState<'archivo' | 'mapeo' | 'revision' | 'resultado'>('archivo')
  const [archivo, setArchivo] = useState('')
  const [resultadoCSV, setResultadoCSV] = useState<ResultadoCSV | null>(null)
  const [mapeo, setMapeo] = useState<MapeoCSV>({})
  const [consultas, setConsultas] = useState<ConsultaCSV[]>([])
  const [erroresFilas, setErroresFilas] = useState<{ fila: number; mensaje: string }[]>([])
  const [grupos, setGrupos] = useState<GrupoCSV[]>([])
  const [duplicados, setDuplicados] = useState<Record<string, Duplicado | null>>({})
  const [resoluciones, setResoluciones] = useState<Record<string, Resolucion>>({})
  const [vendedores, setVendedores] = useState<Persona[]>([])
  const [vendedor, setVendedor] = useState('')
  const [baseAnterior, setBaseAnterior] = useState(false)
  const [cargandoArchivo, setCargandoArchivo] = useState(false)
  const [buscandoDuplicados, setBuscandoDuplicados] = useState(false)
  const [importando, setImportando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [resumen, setResumen] = useState<ResumenImportacion | null>(null)

  useEffect(() => {
    if (!esGerente) return

    let vigente = true

    async function cargarVendedores() {
      const [perfiles, sesion] = await Promise.all([
        db.from('perfiles').select('id,nombre').eq('activo', true).order('creado_en'),
        db.auth.getSession(),
      ])

      if (!vigente) return

      const lista = (perfiles.data ?? []) as Persona[]
      setVendedores(lista)
      setVendedor(sesion.data.session?.user.id ?? lista[0]?.id ?? '')
    }

    void cargarVendedores()

    return () => {
      vigente = false
    }
  }, [db, esGerente])

  async function seleccionarArchivo(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget
    const archivoSeleccionado = input.files?.[0]

    if (!archivoSeleccionado) return

    setCargandoArchivo(true)
    setAviso('')
    setArchivo(archivoSeleccionado.name)

    try {
      const texto = decodificarCSV(await archivoSeleccionado.arrayBuffer())
      const resultado = leerCSV(texto)

      if (resultado.errores.length > 0) {
        setAviso(resultado.errores.join(' '))
        setResultadoCSV(null)
        return
      }

      setResultadoCSV(resultado)
      setMapeo(resultado.sugerencias)
      setPaso('mapeo')
    } catch {
      setAviso('No pudimos leer el archivo. Verificá que sea un CSV válido.')
    } finally {
      setCargandoArchivo(false)
      input.value = ''
    }
  }

  function cambiarMapeo(campo: CampoCSV, valor: string) {
    setMapeo((actual) => ({
      ...actual,
      [campo]: valor === '' ? null : Number(valor),
    }))
  }

  async function prepararRevision() {
    if (!resultadoCSV) return

    setAviso('')

    const mapeado = mapearConsultasCSV(resultadoCSV, mapeo)

    setErroresFilas(mapeado.errores)
    setConsultas(mapeado.consultas)

    if (mapeado.errores.some((error) => error.fila === 0)) {
      setAviso(
        mapeado.errores
          .filter((error) => error.fila === 0)
          .map((error) => error.mensaje)
          .join(' '),
      )
      return
    }

    if (mapeado.consultas.length === 0) {
      setAviso('No encontramos consultas válidas para importar.')
      return
    }

    const gruposNuevos = agruparConsultasCSV(mapeado.consultas)
    setGrupos(gruposNuevos)
    setBuscandoDuplicados(true)

    try {
      const resultados = await Promise.all(
        gruposNuevos.map(async (grupo) => {
          try {
            const { data, error } = await db.rpc('buscar_duplicado', {
              p_telefono: grupo.consultas[0].telefonoNormalizado,
            })

            if (error) {
              return {
                clave: grupo.clave,
                duplicado: null as Duplicado | null,
                error: error.message,
              }
            }

            return {
              clave: grupo.clave,
              duplicado: (data as Duplicado[] | null)?.[0] ?? null,
              error: null,
            }
          } catch {
            return {
              clave: grupo.clave,
              duplicado: null as Duplicado | null,
              error: 'No se pudo consultar este teléfono.',
            }
          }
        }),
      )

      const fallidos = resultados.filter((resultado) => resultado.error)

      if (fallidos.length > 0) {
        setAviso(
          `No pudimos verificar ${fallidos.length} teléfono(s). Revisá tu conexión e intentá nuevamente.`,
        )
        return
      }

      const mapaDuplicados: Record<string, Duplicado | null> = {}
      const mapaResoluciones: Record<string, Resolucion> = {}

      resultados.forEach(({ clave, duplicado }) => {
        mapaDuplicados[clave] = duplicado
        mapaResoluciones[clave] = duplicado?.lead_id ? 'agregar' : 'unificar'
      })

      setDuplicados(mapaDuplicados)
      setResoluciones(mapaResoluciones)
      setPaso('revision')
    } catch {
      setAviso('Ocurrió un error al verificar los teléfonos. Intentá nuevamente.')
    } finally {
      setBuscandoDuplicados(false)
    }
  }

  function cambiarResolucion(clave: string, resolucion: Resolucion) {
    setResoluciones((actual) => ({
      ...actual,
      [clave]: resolucion,
    }))
  }

  async function guardarConsulta(
    consulta: ConsultaCSV,
    agregarA: string | null,
  ): Promise<{ id: string | null; error: string | null }> {
    const nota = agregarA
      ? detalleConsulta(consulta)
      : notaConFormaPagoNoReconocida(consulta)

    const datos: Record<string, unknown> = {
      nombre: consulta.nombre,
      telefono: normalizarTelefono(consulta.telefono),
      dni: consulta.dni,
      marca: consulta.marca,
      modelo: consulta.modelo,
      anio: consulta.anio,
      origen: consulta.origen,
      presupuesto: consulta.presupuesto,
      forma_pago: formaPagoValida(consulta.forma_pago),
      email: consulta.email,
      usado: consulta.usado,
      nota,
      agregar_a: agregarA,
      base_anterior: baseAnterior,
    }

    if (esGerente && vendedor) {
      datos.vendedor = vendedor
    }

    try {
      const { data, error } = await db.rpc('crear_lead', {
        d: datos,
      })

      if (error) {
        return { id: null, error: error.message }
      }

      return { id: data as string, error: null }
    } catch {
      return {
        id: null,
        error: 'Error de conexión al guardar el registro.',
      }
    }
  }

  async function ejecutarImportacion() {
    if (importando) return

    setImportando(true)
    setAviso('')

    const resultado: ResumenImportacion = {
      creados: 0,
      agregados: 0,
      errores: [],
    }

    try {
      for (const grupo of grupos) {
        const resolucion = resoluciones[grupo.clave] ?? 'unificar'
        const duplicado = duplicados[grupo.clave]

        if (resolucion === 'agregar' && duplicado?.lead_id) {
          for (const consulta of grupo.consultas) {
            const guardado = await guardarConsulta(consulta, duplicado.lead_id)

            if (guardado.error) {
              resultado.errores.push(
                `Fila ${consulta.fila} (${consulta.nombre}): ${guardado.error}`,
              )
            } else {
              resultado.agregados += 1
            }
          }

          continue
        }

        if (resolucion === 'separados') {
          for (const consulta of grupo.consultas) {
            const guardado = await guardarConsulta(consulta, null)

            if (guardado.error) {
              resultado.errores.push(
                `Fila ${consulta.fila} (${consulta.nombre}): ${guardado.error}`,
              )
            } else {
              resultado.creados += 1
            }
          }

          continue
        }

        const primera = grupo.consultas[0]
        const primerGuardado = await guardarConsulta(primera, null)

        if (primerGuardado.error || !primerGuardado.id) {
          resultado.errores.push(
            `Fila ${primera.fila} (${primera.nombre}): ${primerGuardado.error ?? 'No se pudo obtener el ID del lead.'}`,
          )
          continue
        }

        resultado.creados += 1

        for (const consulta of grupo.consultas.slice(1)) {
          const guardado = await guardarConsulta(consulta, primerGuardado.id)

          if (guardado.error) {
            resultado.errores.push(
              `Fila ${consulta.fila} (${consulta.nombre}): ${guardado.error}`,
            )
          } else {
            resultado.agregados += 1
          }
        }
      }
    } catch {
      resultado.errores.push('Ocurrió un error inesperado durante la importación.')
    } finally {
      setImportando(false)
    }

    setResumen(resultado)
    setPaso('resultado')
  }

  function volverAlMapeo() {
    setAviso('')
    setPaso('mapeo')
  }

  function finalizar() {
    const mensaje = resumen
      ? `Importación finalizada: ${resumen.creados} leads creados y ${resumen.agregados} consultas agregadas.`
      : 'Importación finalizada.'

    cerrar()
    guardado(mensaje)
  }

  const cantidadFormasPagoNoReconocidas = consultas.filter(
    formaPagoNoReconocida,
  ).length

  return (
    <div className="fondo">
      <div
        className="hoja importador"
        role="dialog"
        aria-modal="true"
        aria-label="Importar leads desde CSV"
      >
        <div className="fila importador-cabecera">
          <div>
            <h1>Importar CSV</h1>
            <p className="importador-subtitulo">
              Incorporá consultas de clientes a tu CRM.
            </p>
          </div>

          <button
            className="btn sm"
            type="button"
            onClick={cerrar}
            disabled={importando}
          >
            Cerrar
          </button>
        </div>

        <div className="importador-pasos">
          <span className={paso === 'archivo' ? 'activo' : ''}>1. Archivo</span>
          <span className={paso === 'mapeo' ? 'activo' : ''}>2. Columnas</span>
          <span className={paso === 'revision' ? 'activo' : ''}>3. Revisión</span>
          <span className={paso === 'resultado' ? 'activo' : ''}>4. Resultado</span>
        </div>

        {aviso && (
          <div className="notice importador-aviso" role="alert">
            {aviso}
          </div>
        )}

        {paso === 'archivo' && (
          <section className="importador-seccion">
            <h2>Seleccioná tu archivo</h2>

            <p>
              Podés importar archivos CSV exportados desde Excel,
              Google Sheets u otros sistemas.
            </p>

            <label className="importador-archivo">
              <span className="importador-icono">↑</span>
              <strong>
                {cargandoArchivo ? 'Leyendo archivo…' : 'Elegir archivo CSV'}
              </strong>
              <small>
                Seleccioná un archivo .csv desde tu computadora
              </small>

              <input
                type="file"
                accept=".csv,text/csv"
                onChange={seleccionarArchivo}
                disabled={cargandoArchivo}
              />
            </label>

            {archivo && (
              <p className="importador-nombre-archivo">{archivo}</p>
            )}
          </section>
        )}

        {paso === 'mapeo' && resultadoCSV && (
          <section className="importador-seccion">
            <h2>Relacionar columnas</h2>

            <p>
              Detectamos los encabezados del archivo. Revisá que cada
              campo esté asociado con la columna correcta.
              Nombre y teléfono son obligatorios.
            </p>

            <div className="importador-mapeo">
              {CAMPOS_CSV.map((campo) => (
                <label key={campo}>
                  <span>
                    {ETIQUETAS[campo]}
                    {CAMPOS_OBLIGATORIOS.includes(campo) && <b> *</b>}
                  </span>

                  <select
                    value={
                      mapeo[campo] == null
                        ? ''
                        : String(mapeo[campo])
                    }
                    onChange={(e) => cambiarMapeo(campo, e.target.value)}
                  >
                    <option value="">No importar este campo</option>

                    {resultadoCSV.encabezados.map((encabezado, indice) => (
                      <option
                        key={`${indice}-${encabezado}`}
                        value={indice}
                      >
                        {encabezado || `Columna ${indice + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            <p className="importador-cantidad">
              {resultadoCSV.filas.length} filas encontradas en el archivo.
            </p>

            <div className="importador-acciones">
              <button
                className="btn"
                type="button"
                onClick={() => setPaso('archivo')}
              >
                Volver
              </button>

              <button
                className="btn p"
                type="button"
                onClick={prepararRevision}
                disabled={buscandoDuplicados}
              >
                {buscandoDuplicados ? 'Revisando teléfonos…' : 'Continuar'}
              </button>
            </div>
          </section>
        )}

        {paso === 'revision' && (
          <section className="importador-seccion">
            <h2>Revisar consultas</h2>

            <p>
              Encontramos {consultas.length} consultas válidas agrupadas
              en {grupos.length} teléfonos. Elegí cómo querés procesar
              cada grupo.
            </p>

            <fieldset className="importador-opciones">
              <legend>¿Qué estás importando?</legend>

              <Opcion
                grupo="tipo-importacion"
                elegida={!baseAnterior}
                elegir={() => setBaseAnterior(false)}
                titulo="Son consultas nuevas"
                detalle="Aparecen en Para hoy con la tarea de primer contacto."
              />

              <Opcion
                grupo="tipo-importacion"
                elegida={baseAnterior}
                elegir={() => setBaseAnterior(true)}
                titulo="Es mi base anterior"
                detalle="Quedan guardados sin tarea urgente y no cuentan como ingresados este mes."
              />
            </fieldset>

            {erroresFilas.length > 0 && (
              <div className="importador-errores">
                <strong>
                  {erroresFilas.length} filas no se podrán importar:
                </strong>

                <ul>
                  {erroresFilas.map((error) => (
                    <li key={`${error.fila}-${error.mensaje}`}>
                      Fila {error.fila}: {error.mensaje}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {cantidadFormasPagoNoReconocidas > 0 && (
              <div className="importador-aviso notice" role="status">
                <strong>
                  Atención: {cantidadFormasPagoNoReconocidas}{' '}
                  {cantidadFormasPagoNoReconocidas === 1
                    ? 'consulta tiene'
                    : 'consultas tienen'}{' '}
                  una forma de pago no reconocida.
                </strong>
                <p>
                  El CRM admite Contado, Financiado y Mixto.
                  Los otros valores se conservarán en las observaciones
                  y no se asignarán al campo estructurado de forma de pago.
                </p>
              </div>
            )}

            {esGerente && (
              <label className="importador-vendedor">
                Asignar leads al vendedor

                <select
                  value={vendedor}
                  onChange={(e) => setVendedor(e.target.value)}
                >
                  {vendedores.map((persona) => (
                    <option key={persona.id} value={persona.id}>
                      {persona.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="importador-grupos">
              {grupos.map((grupo) => {
                const duplicado = duplicados[grupo.clave]
                const resolucion = resoluciones[grupo.clave] ?? 'unificar'

                return (
                  <article
                    className="importador-grupo"
                    key={grupo.clave}
                  >
                    <div className="importador-grupo-titulo">
                      <div>
                        <strong>{grupo.consultas[0].nombre}</strong>
                        <small>{grupo.consultas[0].telefono}</small>
                      </div>

                      <span>
                        {grupo.consultas.length}{' '}
                        {grupo.consultas.length === 1
                          ? 'consulta'
                          : 'consultas'}
                      </span>
                    </div>

                    {duplicado ? (
                      <div className="importador-duplicado">
                        <strong>
                          Este teléfono ya existe en el CRM
                        </strong>

                        <span>Cliente: {duplicado.cliente}</span>

                        {duplicado.lead_id ? (
                          <span>
                            Lead abierto: {duplicado.auto || 'Sin vehículo'}.
                            {duplicado.etapa
                              ? ` Etapa: ${duplicado.etapa}.`
                              : ''}
                            {duplicado.vendedor
                              ? ` Vendedor: ${duplicado.vendedor}.`
                              : ''}
                          </span>
                        ) : (
                          <span>
                            El cliente existe, pero no tiene un lead abierto.
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="importador-sin-duplicado">
                        No encontramos este teléfono en el CRM.
                      </p>
                    )}

                    <fieldset className="importador-opciones">
                      <legend>¿Qué hacemos con {grupo.consultas.length === 1 ? 'esta consulta' : 'estas consultas'}?</legend>

                      {duplicado?.lead_id && (
                        <Opcion
                          grupo={`resolucion-${grupo.clave}`}
                          elegida={resolucion === 'agregar'}
                          elegir={() => cambiarResolucion(grupo.clave, 'agregar')}
                          titulo="Sumar al lead que ya existe"
                          detalle="Queda en su historial. No se duplica el cliente."
                        />
                      )}

                      <Opcion
                        grupo={`resolucion-${grupo.clave}`}
                        elegida={resolucion === 'unificar'}
                        elegir={() => cambiarResolucion(grupo.clave, 'unificar')}
                        titulo="Crear un lead nuevo"
                        detalle={grupo.consultas.length > 1
                          ? 'Las consultas de este teléfono quedan juntas en uno solo.'
                          : 'Se abre otra oportunidad para este teléfono.'}
                      />

                      {grupo.consultas.length > 1 && (
                        <Opcion
                          grupo={`resolucion-${grupo.clave}`}
                          elegida={resolucion === 'separados'}
                          elegir={() => cambiarResolucion(grupo.clave, 'separados')}
                          titulo="Un lead por cada consulta"
                          detalle={`Se crean ${grupo.consultas.length} leads separados.`}
                        />
                      )}
                    </fieldset>

                    <details className="importador-detalle">
                      <summary>Ver consultas de este teléfono</summary>

                      {grupo.consultas.map((consulta) => (
                        <div
                          className="importador-consulta"
                          key={consulta.fila}
                        >
                          <strong>
                            Fila {consulta.fila}: {consulta.nombre}
                          </strong>

                          <span>
                            {[
                              consulta.marca,
                              consulta.modelo,
                              consulta.anio,
                            ]
                              .filter(Boolean)
                              .join(' ') || 'Sin vehículo informado'}
                          </span>

                          {consulta.nota && (
                            <small>{consulta.nota}</small>
                          )}

                          {formaPagoNoReconocida(consulta) && (
                            <small>
                              Forma de pago no reconocida: {consulta.forma_pago}.
                              Se conservará en las observaciones.
                            </small>
                          )}
                        </div>
                      ))}
                    </details>
                  </article>
                )
              })}
            </div>

            <div className="importador-acciones">
              <button
                className="btn"
                type="button"
                onClick={volverAlMapeo}
              >
                Volver
              </button>

              <button
                className="btn p"
                type="button"
                onClick={ejecutarImportacion}
                disabled={importando || grupos.length === 0}
              >
                {importando ? 'Importando…' : 'Importar consultas'}
              </button>
            </div>
          </section>
        )}

        {paso === 'resultado' && resumen && (
          <section className="importador-seccion">
            <h2>Importación finalizada</h2>

            <div className="importador-resumen">
              <div>
                <strong>{resumen.creados}</strong>
                <span>Leads creados</span>
              </div>

              <div>
                <strong>{resumen.agregados}</strong>
                <span>Consultas agregadas</span>
              </div>

              <div>
                <strong>{resumen.errores.length}</strong>
                <span>Errores</span>
              </div>
            </div>

            {resumen.errores.length > 0 && (
              <div className="importador-errores">
                <strong>
                  Registros que no se pudieron procesar:
                </strong>

                <ul>
                  {resumen.errores.map((error, indice) => (
                    <li key={`${indice}-${error}`}>{error}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="importador-acciones">
              <button
                className="btn p"
                type="button"
                onClick={finalizar}
              >
                Finalizar
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
