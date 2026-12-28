import { IconBrandWhatsapp, IconCopy } from '@tabler/icons-react'
import { useId, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useDatos } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import { campos, FilaElegir } from '../comun/campos.tsx'
import { copiar } from '../comun/compartir.ts'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Renglon } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { pendientesDe } from '../dominio/cobros.ts'
import { estadoDeCuenta, telefonoDe } from '../dominio/estadoCuenta.ts'
import { ddmm, type Mes, mayuscula, mesDe, nombreMes, sumarMeses } from '../dominio/fechas.ts'
import { vencido } from '../dominio/inicio.ts'
import { partirConcepto } from '../dominio/lista.ts'
import { enlaceDeWhatsApp } from '../dominio/telefono.ts'
import { falta } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { desdeAca } from '../navegacion/Volver.tsx'
import styles from './UnaCuenta.module.css'

export function UnaCuenta() {
  const { persona = '' } = useParams()
  const datos = useDatos()
  const hoy = useHoy()
  const actual = mesDe(hoy)
  const pendientes = pendientesDe(datos, persona)
  const ultimo = pendientes.reduce<Mes>((u, m) => (m.periodo > u ? m.periodo : u), actual)
  // Si ahora no debe nada, se muestra lo que viene.
  const [hasta, setHasta] = useState<Mes>(() =>
    pendientes.some((m) => m.periodo <= actual) ? actual : ultimo,
  )
  const { texto, total, debe, descuentos } = estadoDeCuenta(datos, persona, hasta, hoy)
  // Lo que se corrige a mano vale para ese texto: si cambia lo que debe, se arma de nuevo.
  const [corregido, setCorregido] = useState<{ de: string; texto: string }>()
  const mensaje = corregido?.de === texto ? corregido.texto : texto
  const id = useId()
  const telefono = telefonoDe(datos, persona)

  const meses: Mes[] = []
  for (let m = actual; m <= sumarMeses(ultimo, 1); m = sumarMeses(m, 1)) meses.push(m)

  return (
    <Pagina titulo={persona} sub="Estado de cuenta" volver="/cuentas">
      <div className={libro.pagina}>
        <Grupo>
          <FilaElegir
            nombre="Hasta"
            valor={hasta}
            alCambiar={setHasta}
            opciones={meses.map((m) => [m, mayuscula(nombreMes(m))])}
          />
        </Grupo>
        <Grupo titulo="Debe" total={<Monto centavos={total} />}>
          {debe.length === 0 && <Renglon titulo="Nada hasta ese mes" apagado />}
          {debe.map((m) => {
            const { titulo, detalle } = partirConcepto(m.concepto)
            const vencio = vencido(m, hoy)
            return (
              <Renglon
                key={m.id}
                titulo={titulo}
                sub={mayuscula(
                  [detalle, vencio && `venció el ${ddmm(m.fecha)}`].filter(Boolean).join(' · '),
                )}
                tonoSub={vencio ? 'rojo' : undefined}
                cuanto={<Monto centavos={falta(m)} />}
                a={`/movimientos/${m.id}`}
              />
            )
          })}
          {descuentos.map((m) => (
            <Renglon
              key={m.id}
              titulo={partirConcepto(m.concepto).titulo}
              sub="A descontar"
              cuanto={<Monto centavos={falta(m)} signo="gasto" />}
              a={`/movimientos/${m.id}`}
            />
          ))}
        </Grupo>
        <Grupo
          titulo="Mensaje"
          total={
            corregido?.de === texto && corregido.texto !== texto ? (
              <button
                type="button"
                className={botones.link}
                onClick={() => setCorregido(undefined)}
              >
                Volver al original
              </button>
            ) : undefined
          }
        >
          <div className={campos.fila}>
            <label className="visually-hidden" htmlFor={id}>
              Mensaje para {persona}
            </label>
            <textarea
              id={id}
              className={campos.largo}
              rows={Math.min(14, mensaje.split('\n').length + 1)}
              value={mensaje}
              onChange={(evento) => setCorregido({ de: texto, texto: evento.target.value })}
            />
          </div>
        </Grupo>
        <div className={libro.botones}>
          {telefono ? (
            <a
              className={`${styles.mandar} pressable`}
              href={enlaceDeWhatsApp(telefono, mensaje)}
              target="_blank"
              rel="noreferrer"
            >
              <IconBrandWhatsapp aria-hidden="true" size={20} />
              Mandar
            </a>
          ) : (
            <Link className={botones.secondary} to="/contratos" state={desdeAca}>
              Cargar su teléfono
            </Link>
          )}
          <button
            type="button"
            className={styles.copiar}
            onClick={() => copiar(mensaje, 'Mensaje copiado')}
          >
            <IconCopy aria-hidden="true" size={20} />
            Copiar
          </button>
          {pendientes.length > 0 && (
            <Link
              className={`${botones.secondary} pressable`}
              to={`/cobrar/${encodeURIComponent(persona)}`}
              state={desdeAca}
            >
              Cobrar
            </Link>
          )}
        </div>
      </div>
    </Pagina>
  )
}
