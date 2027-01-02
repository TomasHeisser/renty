import { IconMinus, IconScale, IconX } from '@tabler/icons-react'
import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { useAlmacen, useDatos, useFoto, useGuardar } from '../almacen/contexto.tsx'
import { CampoPlata } from '../comun/CampoPlata.tsx'
import { Pie } from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Monto } from '../comun/Monto.tsx'
import { useAfuera } from '../comun/useAfuera.ts'
import { comparar, guardarControl, textoDiferencia, ultimoControl } from '../dominio/cierre.ts'
import { esCero, esperadoHoy, mesDeControl } from '../dominio/cuentas.ts'
import { fechaLarga, mesDe, nombreCorto } from '../dominio/fechas.ts'
import { leerPlata, plataEnCampo, plataEntera } from '../dominio/plata.ts'
import { useAncho } from '../navegacion/useAncho.ts'
import { useAbrirSaldos, useCerrarSaldos, useSaldosAbierto } from './abrirSaldos.ts'
import styles from './Saldos.module.css'

const GUARDAR_BORRADOR_MS = 700

export function ControlarSaldos() {
  const abierto = useSaldosAbierto()
  const abrir = useAbrirSaldos()
  const cerrar = useCerrarSaldos()
  const datos = useDatos()
  const hoy = useHoy()
  const { borrador } = useFoto()

  if (abierto) return <Panel cerrar={cerrar} />
  if (!borrador) return null

  const real = { banco: leerPlata(borrador.banco), efectivo: leerPlata(borrador.efectivo) }
  const diferencia =
    real.banco === null || real.efectivo === null
      ? null
      : comparar({ banco: real.banco, efectivo: real.efectivo }, esperadoHoy(datos, hoy)).total
  return (
    <button type="button" className={`${styles.minimo} pressable`} onClick={abrir}>
      <IconScale aria-hidden="true" size={18} />
      Controlar saldos{diferencia === null ? '' : ` · ${textoDiferencia(diferencia)}`}
    </button>
  )
}

function Panel({ cerrar }: { cerrar: () => void }) {
  const datos = useDatos()
  const hoy = useHoy()
  const almacen = useAlmacen()
  const { borrador } = useFoto()
  const { guardar } = useGuardar()
  const ultimo = ultimoControl(datos)
  // Abre con lo último que se controló: se cambia solo lo que se movió.
  const inicial = {
    banco: ultimo ? plataEnCampo(ultimo.banco) : '',
    efectivo: ultimo ? plataEnCampo(ultimo.efectivo) : '',
  }
  const [escrito, setEscrito] = useState(borrador ?? inicial)
  const [reviso, setReviso] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const afuera = useAfuera(cerrar)
  const ancho = useAncho()
  const cambio = escrito.banco !== inicial.banco || escrito.efectivo !== inicial.efectivo

  useEffect(() => {
    // Si ya se tocó un campo, el foco se queda ahí.
    if (!caja.current?.contains(document.activeElement))
      caja.current?.focus({ preventScroll: true })
  }, [])

  // Lo escrito queda guardado y aparece también en el otro dispositivo.
  const ultimoEscrito = useRef({ escrito, cambio })
  ultimoEscrito.current = { escrito, cambio }
  const yaGuardo = useRef(false)
  useEffect(() => {
    if (!cambio) return
    const reloj = setTimeout(() => almacen.guardarBorrador(escrito), GUARDAR_BORRADOR_MS)
    return () => clearTimeout(reloj)
  }, [escrito, cambio, almacen])
  useEffect(
    () => () => {
      if (yaGuardo.current) return
      const { escrito: queda, cambio: quedaAlgo } = ultimoEscrito.current
      const antes = almacen.leer().borrador
      if (quedaAlgo) almacen.guardarBorrador(queda)
      else if (antes) almacen.guardarBorrador(null)
    },
    [almacen],
  )

  const banco = leerPlata(escrito.banco)
  const efectivo = leerPlata(escrito.efectivo)
  const esperado = esperadoHoy(datos, hoy)
  const listo = banco !== null && efectivo !== null
  const cuenta = listo ? comparar({ banco, efectivo }, esperado) : null
  const mes = mesDeControl(datos, hoy)

  function descartar() {
    yaGuardo.current = true
    if (borrador) almacen.guardarBorrador(null)
    cerrar()
  }

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    setReviso(true)
    if (!listo) return
    if (!guardar((d) => guardarControl(d, { banco, efectivo }, hoy))) return
    yaGuardo.current = true
    almacen.guardarBorrador(null)
    cerrar()
  }

  return (
    <div className={styles.velo}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className={styles.afuera}
        onClick={afuera}
      />
      <div
        ref={caja}
        role="dialog"
        // En la computadora queda al costado y se puede seguir usando la app.
        aria-modal={ancho ? undefined : true}
        aria-label="Controlar saldos"
        tabIndex={-1}
        className={styles.panel}
        onKeyDown={(evento) => {
          if (evento.key !== 'Escape') return
          evento.preventDefault()
          cerrar()
        }}
      >
        <header className={styles.cabeza}>
          <h2>Controlar saldos</h2>
          <button type="button" className={styles.boton} aria-label="Minimizar" onClick={cerrar}>
            <IconMinus aria-hidden="true" size={20} />
          </button>
          <button
            type="button"
            className={styles.boton}
            aria-label="Borrar lo escrito y cerrar"
            onClick={descartar}
          >
            <IconX aria-hidden="true" size={20} />
          </button>
        </header>
        {mes !== mesDe(hoy) && (
          <p className={styles.nota}>
            {nombreCorto(mesDe(hoy))} ya está cerrado: se compara con lo de {nombreCorto(mes)}.
          </p>
        )}
        <form className={styles.form} onSubmit={enviar}>
          <div className={styles.cuentas}>
            <Cuenta
              nombre="Banco"
              valor={escrito.banco}
              alCambiar={(valor) => setEscrito({ ...escrito, banco: valor })}
              real={banco}
              falta={reviso}
            />
            <Cuenta
              nombre="Efectivo"
              valor={escrito.efectivo}
              alCambiar={(valor) => setEscrito({ ...escrito, efectivo: valor })}
              real={efectivo}
              falta={reviso}
            />
          </div>
          <dl className={styles.totales}>
            <div>
              <dt>Total real</dt>
              <dd>{listo ? <Monto centavos={banco + efectivo} /> : '—'}</dd>
            </div>
            <div>
              <dt>Debería haber</dt>
              <dd>
                <Monto centavos={esperado.banco + esperado.efectivo} />
              </dd>
            </div>
          </dl>
          <p
            className={styles.diferencia}
            data-falta={(cuenta && !esCero(cuenta.total) && cuenta.total < 0) || undefined}
          >
            <span>Diferencia</span>
            <strong>{cuenta ? textoDiferencia(cuenta.total) : '—'}</strong>
          </p>
          <Pie texto="Guardar control" />
          {ultimo && (
            <p className={styles.nota}>
              Último control: {fechaLarga(ultimo.fecha)} · banco {plataEntera(ultimo.banco)} ·
              efectivo {plataEntera(ultimo.efectivo)} ({textoDiferencia(ultimo.total)})
            </p>
          )}
        </form>
      </div>
    </div>
  )
}

function Cuenta({
  nombre,
  valor,
  alCambiar,
  real,
  falta,
}: {
  nombre: string
  valor: string
  alCambiar: (valor: string) => void
  real: number | null
  falta: boolean
}) {
  const id = useId()
  const problema = falta && real === null
  return (
    <div className={styles.cuenta}>
      <label htmlFor={id}>{nombre}</label>
      <CampoPlata
        id={id}
        valor={valor}
        alCambiar={alCambiar}
        placeholder="$0"
        aria-describedby={problema ? `${id}-d` : undefined}
        aria-invalid={problema || undefined}
        // Al tocarlo se escribe el número nuevo encima.
        onFocus={(evento) => evento.target.select()}
      />
      {problema && (
        <p id={`${id}-d`} className={styles.mal}>
          Falta cuánto hay (0 si no hay nada)
        </p>
      )}
    </div>
  )
}
