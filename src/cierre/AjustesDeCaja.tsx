import { IconPlus } from '@tabler/icons-react'
import { type FormEvent, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useDatos, useGuardar } from '../almacen/contexto.tsx'
import botones from '../comun/botones.module.css'
import {
  campos,
  FilaFecha,
  FilaLarga,
  FilaOpciones,
  irAlPrimerProblema,
  MontoPrincipal,
  Opciones,
  Pie,
} from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Renglon, Vacio } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { Nota } from '../comun/Nota.tsx'
import { useBorrador } from '../comun/useBorrador.ts'
import estilosContratos from '../contratos/Contratos.module.css'
import { borrarAjuste, esPasaje, guardarAjuste } from '../dominio/cierre.ts'
import { estaCerrado } from '../dominio/cuentas.ts'
import { ddmm, type Mes, mayuscula, nombreMes, problemaDeFecha } from '../dominio/fechas.ts'
import { leerPlata, leerPlataExacta, plataEnCampo } from '../dominio/plata.ts'
import { type Ajuste, type CuentaReal, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { desdeAca, useVolver } from '../navegacion/Volver.tsx'
import { CUENTAS } from '../plata/Cargar.tsx'

/** Las diferencias de los cierres y lo que Tomás no quiere ver como gasto. */
export function AjustesDeCaja() {
  const datos = useDatos()
  const porMes = new Map<Mes, Ajuste[]>()
  const ajustes = datos.ajustes.filter((a) => !esPasaje(a))
  for (const a of ajustes.sort((x, y) => y.fecha.localeCompare(x.fecha))) {
    porMes.set(a.mes, [...(porMes.get(a.mes) ?? []), a])
  }
  return (
    <Pagina titulo="Ajustes de caja">
      <div className={libro.pagina}>
        <div>
          <Link
            to="/ajustes/nuevo"
            state={desdeAca}
            className={`${estilosContratos.nuevo} pressable`}
          >
            <IconPlus aria-hidden="true" size={20} />
            Nuevo ajuste
          </Link>
        </div>
        {porMes.size === 0 && <Vacio>No hay ninguno.</Vacio>}
        {[...porMes].map(([mes, suyos]) => (
          <Grupo
            key={mes}
            titulo={mayuscula(nombreMes(mes))}
            total={<Monto centavos={sumar(suyos, (a) => a.monto)} signo="siempre" />}
          >
            {suyos.map((a) => (
              <Renglon
                key={a.id}
                titulo={a.nota || 'Sin nota'}
                sub={`${ddmm(a.fecha)} · ${a.cuenta}`}
                cuanto={<Monto centavos={a.monto} signo="siempre" />}
                a={`/ajustes/${a.id}`}
              />
            ))}
          </Grupo>
        ))}
      </div>
    </Pagina>
  )
}

export function AjusteDeCaja() {
  const { id = '' } = useParams()
  const datos = useDatos()
  const hoy = useHoy()
  const { guardar } = useGuardar()
  const volver = useVolver('/ajustes')
  const a = datos.ajustes.find((x) => x.id === id)
  const inicial = {
    monto: a ? plataEnCampo(Math.abs(a.monto)) : '',
    signo: (a && a.monto > 0 ? 'mas' : 'menos') as 'mas' | 'menos',
    cuenta: a?.cuenta ?? ('Banco' as CuentaReal),
    fecha: a?.fecha ?? hoy,
    nota: a?.nota ?? '',
  }
  const { valores: v, poner, cambio, terminar } = useBorrador(`ajuste:${id}`, inicial, 'el ajuste')
  const [reviso, setReviso] = useState(false)
  if (!a && id !== 'nuevo') {
    return (
      <Pagina titulo="Ajuste" volver="/ajustes">
        <Vacio>Ese ajuste ya no está.</Vacio>
      </Pagina>
    )
  }
  const cerrado = a && estaCerrado(datos, a.mes)
  const leido = v.monto === inicial.monto ? leerPlataExacta(v.monto) : leerPlata(v.monto)
  const problemas = {
    monto: leido ? '' : 'Falta el monto.',
    fecha: problemaDeFecha(v.fecha),
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setReviso(true)
    if (!leido || problemas.fecha) {
      irAlPrimerProblema(evento.currentTarget)
      return
    }
    const nuevo = {
      monto: v.signo === 'mas' ? leido : -leido,
      cuenta: v.cuenta,
      fecha: v.fecha,
      nota: v.nota,
    }
    if (!guardar((d) => guardarAjuste(d, a?.id ?? null, nuevo))) return
    terminar()
    volver()
  }

  return (
    <Pagina titulo={a ? 'Ajuste' : 'Nuevo ajuste'} volver="/ajustes">
      <form className={campos.form} onSubmit={enviar} noValidate>
        {cerrado && (
          <Nota>
            Es de {nombreMes(a.mes)}, que está cerrado: para cambiarlo, corregí o reabrí el cierre.
          </Nota>
        )}
        <fieldset className={campos.grupo} disabled={cerrado}>
          <div className={campos.form}>
            <MontoPrincipal
              autoFocus={!a}
              valor={v.monto}
              alCambiar={(monto) => poner({ monto })}
              problema={reviso ? problemas.monto : ''}
              exacto={v.monto === inicial.monto}
            />
            <Opciones
              nombre="Qué hace"
              opciones={[
                ['menos', 'Resta plata'],
                ['mas', 'Suma plata'],
              ]}
              valor={v.signo}
              alCambiar={(signo) => poner({ signo })}
            />
            <Grupo>
              <FilaOpciones
                nombre="Cuenta"
                opciones={CUENTAS}
                valor={v.cuenta}
                alCambiar={(cuenta) => poner({ cuenta })}
              />
              <FilaFecha
                nombre="Fecha"
                valor={v.fecha}
                alCambiar={(fecha) => poner({ fecha })}
                problema={reviso ? problemas.fecha : ''}
              />
              <FilaLarga nombre="Por qué" valor={v.nota} alCambiar={(nota) => poner({ nota })} />
            </Grupo>
          </div>
        </fieldset>
        {!cerrado && (
          <Pie texto="Guardar" deshabilitado={Boolean(a) && !cambio}>
            {a && (
              <button
                type="button"
                className={botones.danger}
                onClick={() => {
                  if (!guardar((d) => borrarAjuste(d, a.id))) return
                  terminar()
                  volver()
                }}
              >
                Borrar
              </button>
            )}
          </Pie>
        )}
      </form>
    </Pagina>
  )
}
