import { IconPlus } from '@tabler/icons-react'
import { Link } from 'react-router'
import { useDatos } from '../almacen/contexto.tsx'
import { useHoy } from '../comun/dia.ts'
import { Grupo, libro, Plegado, Renglon } from '../comun/libro.tsx'
import { Monto } from '../comun/Monto.tsx'
import { type ContratoVisto, esDeInmobiliaria, vacias, verContratos } from '../dominio/contratos.ts'
import { ddmm, diasEntre, type Fecha, fechaLarga } from '../dominio/fechas.ts'
import { LOCALES, sumar } from '../dominio/tipos.ts'
import { Pagina } from '../navegacion/Pagina.tsx'
import { desdeAca } from '../navegacion/Volver.tsx'
import styles from './Contratos.module.css'

/** Lo próximo que pasa con un contrato, y si ya hay que hacer algo. */
export function queSigue(c: ContratoVisto, hoy: Fecha): { texto: string; urge: boolean } {
  if (c.salida && !c.vigente) return { texto: `Terminó el ${fechaLarga(c.salida)}`, urge: false }
  if (c.tocaAumento && c.proximo) {
    return { texto: `Aumento del ${ddmm(c.proximo)} para confirmar`, urge: true }
  }
  if (c.salida) {
    const texto = `${esDeInmobiliaria(c) ? 'Termina' : 'Se va'} el ${fechaLarga(c.salida)}`
    return { texto, urge: c.terminaPronto }
  }
  if (c.entrada > hoy) return { texto: `Entra el ${fechaLarga(c.entrada)}`, urge: false }
  if (c.proximo) return { texto: `Próximo aumento el ${fechaLarga(c.proximo)}`, urge: false }
  return { texto: 'Sin fecha de fin', urge: false }
}

export function Contratos() {
  const datos = useDatos()
  const hoy = useHoy()
  const todos = verContratos(datos, hoy)
  const activos = todos.filter((c) => c.vigente)
  const mios = activos.filter((c) => !esDeInmobiliaria(c))
  const inmobiliaria = activos.filter(esDeInmobiliaria)
  const paraRenovar = todos.filter((c) => !c.vigente && c.puedeRenovar)
  const viejos = todos.filter((c) => !c.vigente && !c.puedeRenovar)
  const libres = vacias(datos, hoy)

  const renglon = (c: ContratoVisto) => {
    const { texto, urge } = queSigue(c, hoy)
    return (
      <Renglon
        key={c.id}
        titulo={esDeInmobiliaria(c) ? c.inquilino : c.unidad}
        sub={esDeInmobiliaria(c) ? texto : `${c.inquilino} · ${texto}`}
        tonoSub={urge ? 'naranja' : undefined}
        cuanto={<Monto centavos={c.monto} />}
        apagado={!c.vigente}
        a={`/contratos/${c.id}`}
      />
    )
  }

  return (
    <Pagina titulo="Contratos">
      <div className={libro.pagina}>
        <Grupo titulo="Alquilados" total={<Monto centavos={sumar(mios, (c) => c.monto)} privado />}>
          {mios.length === 0 && <Renglon titulo="No hay ninguno" apagado />}
          {mios.map(renglon)}
        </Grupo>
        {inmobiliaria.length > 0 && (
          <Grupo
            titulo={`${LOCALES} (inmobiliaria)`}
            total={<Monto centavos={sumar(inmobiliaria, (c) => c.monto)} privado />}
          >
            {inmobiliaria.map(renglon)}
          </Grupo>
        )}
        {paraRenovar.length > 0 && (
          <Grupo titulo="Terminaron hace poco">{paraRenovar.map(renglon)}</Grupo>
        )}
        {libres.length > 0 && (
          <Grupo titulo="Vacíos">
            {libres.map(({ unidad, ultimo }) => (
              <Renglon
                key={unidad}
                titulo={unidad}
                sub={ultimo && `${ultimo.inquilino} se fue el ${fechaLarga(ultimo.salida)}`}
                a={{
                  pathname: '/contratos/nuevo',
                  search: `?unidad=${encodeURIComponent(unidad)}`,
                }}
                flecha
              />
            ))}
          </Grupo>
        )}
        <div>
          <Link to="/contratos/nuevo" state={desdeAca} className={`${styles.nuevo} pressable`}>
            <IconPlus aria-hidden="true" size={20} />
            Nuevo inquilino
          </Link>
        </div>
        {datos.seguros.length > 0 && (
          <Grupo titulo="Seguros">
            {datos.seguros.map((s) => {
              const faltan = diasEntre(hoy, s.hasta)
              return (
                <Renglon
                  key={s.id}
                  titulo={s.concepto}
                  sub={`${s.proveedor} · ${faltan < 0 ? 'venció' : 'hasta'} el ${fechaLarga(s.hasta)}`}
                  tonoSub={faltan < 0 ? 'rojo' : faltan <= 15 ? 'naranja' : undefined}
                  cuanto={<Monto centavos={s.monto} />}
                  a={`/configuracion/seguros/${s.id}`}
                />
              )
            })}
          </Grupo>
        )}
        {viejos.length > 0 && (
          <Grupo>
            <Plegado titulo="Anteriores">{viejos.map(renglon)}</Plegado>
          </Grupo>
        )}
      </div>
    </Pagina>
  )
}
