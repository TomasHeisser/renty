import { useState } from 'react'
import { useAlmacen, useDatos, useFoto, useGuardar } from '../almacen/contexto.tsx'
import { avisar } from '../comun/avisos.ts'
import botones from '../comun/botones.module.css'
import { Confirmar } from '../comun/Confirmar.tsx'
import { FilaElegir, FilaOpciones } from '../comun/campos.tsx'
import { useHoy } from '../comun/dia.ts'
import { descargarExcel } from '../comun/excel.ts'
import { haceCuanto } from '../comun/hace.ts'
import { Grupo, libro, Renglon } from '../comun/libro.tsx'
import { hayEnCamino } from '../comun/sincronia.ts'
import { ponerTema, TEMAS, useTema } from '../comun/tema.ts'
import { guardarGeneral } from '../dominio/ajustes.ts'
import { personas } from '../dominio/contratos.ts'
import { fechaLarga } from '../dominio/fechas.ts'
import { aHojas } from '../dominio/hojas.ts'
import { plataEntera } from '../dominio/plata.ts'
import { ocupacionDelDia } from '../dominio/reparto.ts'
import { plural } from '../dominio/textos.ts'
import { CASA } from '../dominio/tipos.ts'
import { salir } from '../ingreso/sesion.ts'
import { Pagina } from '../navegacion/Pagina.tsx'

export function Configuracion({ email }: { email: string }) {
  const datos = useDatos()
  const hoy = useHoy()
  const tema = useTema()
  const { servicio, pedidos } = useFoto()
  const almacen = useAlmacen()
  const { guardar } = useGuardar()
  const [sale, setSale] = useState(false)
  const { config } = datos
  const enCasa = ocupacionDelDia(datos.ocupacion, CASA, hoy)
  const respaldando = pedidos.some((p) => p.tipo === 'respaldo' && p.estado === 'pendiente')

  async function respaldar() {
    try {
      await almacen.pedir({ tipo: 'respaldo' })
    } catch (error) {
      avisar({ texto: error instanceof Error ? error.message : 'No se pudo pedir.', esError: true })
    }
  }

  async function descargar() {
    try {
      await descargarExcel(aHojas(datos), `Renty ${hoy}.xlsx`)
    } catch {
      avisar({ texto: 'No se pudo preparar el archivo.', esError: true })
    }
  }

  return (
    <Pagina titulo="Configuración">
      <div className={libro.pagina}>
        <Grupo titulo="Apariencia">
          <FilaOpciones nombre="Modo" opciones={TEMAS} valor={tema} alCambiar={ponerTema} />
        </Grupo>
        <Grupo titulo="Reparto de servicios">
          <Renglon
            titulo="Quién vive en cada unidad"
            sub={enCasa ? `Hoy, ${CASA}: ${personas(enCasa.personas)}` : undefined}
            a="/configuracion/ocupacion"
            flecha
          />
          <Renglon
            titulo="Gas y agua"
            sub="Los puntos y los porcentajes"
            a="/configuracion/reparto"
            flecha
          />
          <FilaElegir
            nombre="Se redondea a"
            valor={String(config.redondeo)}
            alCambiar={(valor) => guardar((d) => guardarGeneral(d, { redondeo: Number(valor) }))}
            opciones={[...new Set([10_000, 50_000, 100_000, config.redondeo])]
              .sort((a, b) => a - b)
              .map((n) => [String(n), plataEntera(n)])}
          />
        </Grupo>
        <Grupo titulo="Listas">
          <Renglon
            titulo="Categorías"
            cuanto={String(config.categorias.filter((c) => !c.archivada).length)}
            a="/configuracion/categorias"
            flecha
          />
          <Renglon
            titulo="Unidades y números de cliente"
            cuanto={String(config.unidades.length)}
            a="/configuracion/unidades"
            flecha
          />
          <Renglon
            titulo="Seguros"
            cuanto={String(datos.seguros.length)}
            a="/configuracion/seguros"
            flecha
          />
        </Grupo>
        <Grupo titulo="Mail y respaldo">
          <Renglon
            titulo="Boletas del mail"
            sub={
              servicio.mail
                ? `Revisado ${haceCuanto(servicio.mail.cuando)}: ${servicio.mail.texto}`
                : 'Se revisa solo cada hora'
            }
          />
          {servicio.respaldo?.error && (
            <Renglon
              titulo="No se pudo hacer el último respaldo"
              sub={servicio.respaldo.error}
              tonoSub="rojo"
            />
          )}
          {servicio.respaldo?.cuando ? (
            <Renglon
              titulo="Respaldo en Drive"
              sub={`Actualizado ${haceCuanto(servicio.respaldo.cuando)}. Hay una copia por día`}
              cuanto={
                <a href={servicio.respaldo.link} target="_blank" rel="noreferrer">
                  Abrir
                </a>
              }
            />
          ) : (
            <Renglon titulo="Respaldo en Drive" sub="Se hace solo una vez por día" />
          )}
          <Renglon
            titulo={
              <span className={libro.accion}>
                {respaldando ? 'Respaldando…' : 'Respaldar ahora'}
              </span>
            }
            alTocar={respaldar}
            deshabilitado={respaldando}
          />
          <Renglon
            titulo={<span className={libro.accion}>Descargar Excel</span>}
            sub="Todos los datos, con una hoja por lista"
            alTocar={descargar}
          />
        </Grupo>
        <Grupo
          titulo="Cuenta"
          nota={`Lo de antes del ${fechaLarga(config.fechaInicial)} está en el saldo inicial: ${plataEntera(config.bancoInicial)} en el banco y ${plataEntera(config.efectivoInicial)} en efectivo. ${plural(datos.movimientos.length, 'movimiento')} desde entonces.`}
        >
          <Renglon titulo={email} sub="Es la única cuenta que puede entrar" />
        </Grupo>
        <div className={libro.botones}>
          <button type="button" className={botones.danger} onClick={() => setSale(true)}>
            Cerrar sesión
          </button>
        </div>
        {sale && (
          <Confirmar
            titulo="¿Cerrar sesión en este dispositivo?"
            detalle={['Se borra la copia que tiene guardada. Tus datos siguen en tu cuenta.']}
            atencion={
              hayEnCamino()
                ? 'Hay cambios sin enviar: si salís ahora, se pierden. Esperá a tener conexión.'
                : undefined
            }
            accion="Cerrar sesión"
            peligro
            alCerrar={() => setSale(false)}
            alConfirmar={async () => {
              await salir()
              return true
            }}
          />
        )}
      </div>
    </Pagina>
  )
}
