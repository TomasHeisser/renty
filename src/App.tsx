import { useEffect, useMemo } from 'react'
import { Link, Route } from 'react-router'
import type { Almacen } from './almacen/almacen.ts'
import { ConAlmacen, useFoto } from './almacen/contexto.tsx'
import { enFirestore } from './almacen/firestore.ts'
import { Boletas } from './boletas/Boletas.tsx'
import { UnaBoleta } from './boletas/UnaBoleta.tsx'
import { AjusteDeCaja, AjustesDeCaja } from './cierre/AjustesDeCaja.tsx'
import { CerrarMes } from './cierre/CerrarMes.tsx'
import styles from './comun/Avisador.module.css'
import { Avisador } from './comun/Avisador.tsx'
import { conservarDatos } from './comun/almacenamiento.ts'
import { avisar } from './comun/avisos.ts'
import { libro } from './comun/libro.tsx'
import { SiFalla } from './comun/SiFalla.tsx'
import { seguirTeclado } from './comun/teclado.ts'
import { Configuracion } from './configuracion/Configuracion.tsx'
import { rutasDeConfiguracion } from './configuracion/rutas.tsx'
import { Contratos } from './contratos/Contratos.tsx'
import { InquilinoNuevo } from './contratos/InquilinoNuevo.tsx'
import { UnContrato } from './contratos/UnContrato.tsx'
import { Cuentas } from './cuentas/Cuentas.tsx'
import { UnaCuenta } from './cuentas/UnaCuenta.tsx'
import { db } from './firebase.ts'
import { Ingreso, SinDatos } from './ingreso/Ingreso.tsx'
import { useSesion } from './ingreso/sesion.ts'
import { Esqueleto } from './inicio/Esqueleto.tsx'
import { Inicio } from './inicio/Inicio.tsx'
import { Mas } from './inicio/Mas.tsx'
import { EditarMovimiento } from './movimientos/EditarMovimiento.tsx'
import { Movimientos } from './movimientos/Movimientos.tsx'
import { useAtajos } from './navegacion/atajos.ts'
import { Navegacion } from './navegacion/Navegacion.tsx'
import { Pagina } from './navegacion/Pagina.tsx'
import { Paneles } from './navegacion/Paneles.tsx'
import { Cargar } from './plata/Cargar.tsx'
import { Cobrar, CobrarA } from './plata/Cobrar.tsx'
import { Pagar } from './plata/Pagar.tsx'
import { ControlarSaldos } from './plata/Saldos.tsx'
import { UpdateNotice } from './pwa/UpdateNotice.tsx'
import { Inflacion } from './resumen/Inflacion.tsx'
import { Resumen } from './resumen/Resumen.tsx'

export function App() {
  return (
    <>
      <div className={styles.pila}>
        <UpdateNotice />
        <Avisador />
      </div>
      <SiFalla>{import.meta.env.VITE_DEMO ? <Demo /> : <ConSesion />}</SiFalla>
    </>
  )
}

function ConSesion() {
  const sesion = useSesion()
  // Mientras se busca la sesión no se muestra nada: tarda un instante.
  if (sesion === undefined) return null
  if (sesion === null) return <Ingreso />
  return <DelDueno email={sesion.email} />
}

const rechazado = (mensaje: string) =>
  avisar({
    texto: `Quedó sin guardar algo que hiciste sin conexión: ${mensaje}. Hacelo de nuevo.`,
    queda: true,
  })

function DelDueno({ email }: { email: string }) {
  const almacen = useMemo(() => enFirestore(db, rechazado), [])
  return <Todo almacen={almacen} email={email} />
}

/** Con datos inventados y sin conexión: para probar la app y las pantallas. */
function Demo() {
  const almacen = window.rentyDemo
  return almacen ? <Todo almacen={almacen} email="demo@example.com" /> : null
}

function Todo({ almacen, email }: { almacen: Almacen; email: string }) {
  return (
    <ConAlmacen almacen={almacen}>
      <ConDatos email={email} />
    </ConAlmacen>
  )
}

function ConDatos({ email }: { email: string }) {
  const { datos, problema } = useFoto()
  const viejos = Boolean(datos && problema)
  useEffect(() => {
    if (!viejos) return
    avisar({
      texto:
        'Se cortó la lectura de los datos: lo que ves puede no ser lo último. Cerrá Renty y volvé a abrirla.',
      queda: true,
    })
  }, [viejos])
  if (datos) return <Pantallas email={email} />
  if (problema) return <SinDatos motivo={problema} email={email} />
  return <Esqueleto />
}

function Pantallas({ email }: { email: string }) {
  useEffect(conservarDatos, [])
  useEffect(seguirTeclado, [])
  useAtajos()

  return (
    <>
      <Navegacion />
      <Paneles>
        <Route path="/" element={<Inicio />} />
        <Route path="/movimientos" element={<Movimientos />} />
        <Route path="/movimientos/:id" element={<EditarMovimiento />} />
        <Route path="/boletas" element={<Boletas />} />
        <Route path="/boletas/:id" element={<UnaBoleta />} />
        <Route path="/mas" element={<Mas />} />
        <Route path="/cargar" element={<Cargar />} />
        <Route path="/cobrar" element={<Cobrar />} />
        <Route path="/cobrar/:persona" element={<CobrarA />} />
        <Route path="/pagar" element={<Pagar />} />
        <Route path="/cuentas" element={<Cuentas />} />
        <Route path="/cuentas/:persona" element={<UnaCuenta />} />
        <Route path="/contratos" element={<Contratos />} />
        <Route path="/contratos/nuevo" element={<InquilinoNuevo />} />
        <Route path="/contratos/:id" element={<UnContrato />} />
        <Route path="/cierre" element={<CerrarMes />} />
        <Route path="/cierre/:mes" element={<CerrarMes />} />
        <Route path="/ajustes" element={<AjustesDeCaja />} />
        <Route path="/ajustes/:id" element={<AjusteDeCaja />} />
        <Route path="/resumen" element={<Resumen />} />
        <Route path="/inflacion" element={<Inflacion />} />
        <Route path="/configuracion" element={<Configuracion email={email} />} />
        {rutasDeConfiguracion}
        <Route
          path="*"
          element={
            <Pagina titulo="No está esta pantalla">
              <p className={libro.texto}>
                Puede que el enlace esté mal escrito. <Link to="/">Volver al inicio</Link>
              </p>
            </Pagina>
          }
        />
      </Paneles>
      <ControlarSaldos />
    </>
  )
}
