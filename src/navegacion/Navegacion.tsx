import {
  IconAdjustmentsHorizontal,
  IconCalendarCheck,
  IconChartBar,
  IconDots,
  IconFileText,
  IconHome,
  IconKey,
  IconList,
  IconMessageCircle,
  IconPlus,
  IconScale,
  IconTrendingUp,
} from '@tabler/icons-react'
import { NavLink, useLocation } from 'react-router'
import { useAtajosActivos } from './atajos.ts'
import styles from './Navegacion.module.css'
import { useAchicar } from './useAchicar.ts'
import { subir } from './useDesplazar.ts'
import { desdeAca } from './Volver.tsx'

const PRINCIPALES = [
  { a: '/', nombre: 'Inicio', Icono: IconHome },
  { a: '/movimientos', nombre: 'Movimientos', Icono: IconList },
  { a: '/boletas', nombre: 'Boletas', Icono: IconFileText },
]
/** En la computadora van en el menú. En el teléfono, dentro de Más. */
export const DE_MAS = [
  [
    { a: '/cuentas', nombre: 'Estado de cuenta', Icono: IconMessageCircle },
    { a: '/contratos', nombre: 'Contratos', Icono: IconKey },
  ],
  [
    { a: '/cierre', nombre: 'Cerrar mes', Icono: IconCalendarCheck },
    { a: '/resumen', nombre: 'Resumen', Icono: IconChartBar },
    { a: '/inflacion', nombre: 'Alquileres e inflación', Icono: IconTrendingUp },
  ],
  [
    { a: '/ajustes', nombre: 'Ajustes de caja', Icono: IconScale },
    { a: '/configuracion', nombre: 'Configuración', Icono: IconAdjustmentsHorizontal },
  ],
]
const SOLO_EN_MAS = DE_MAS.flat().map(({ a }) => a)

/** Barra inferior en el teléfono y menú lateral en la computadora. */
export function Navegacion() {
  const { pathname, state } = useLocation()
  const chica = useAchicar()
  const conLetras = useAtajosActivos()
  const enMas = SOLO_EN_MAS.some((a) => pathname.startsWith(a))

  return (
    <nav className={styles.nav} aria-label="Principal" data-chica={chica || undefined}>
      <span className={styles.marca}>Renty</span>
      <NavLink
        to="/cargar"
        state={pathname === '/cargar' ? state : desdeAca}
        className={`${styles.mas} pressable`}
        aria-keyshortcuts={conLetras ? 'N' : undefined}
      >
        <IconPlus aria-hidden="true" />
        <span className={styles.nombreMas}>Gasto nuevo</span>
      </NavLink>
      <div className={styles.secciones}>
        {PRINCIPALES.map(({ a, nombre, Icono }) => (
          <NavLink
            key={a}
            to={a}
            end={a === '/'}
            className={`${styles.enlace} pressable`}
            onClick={() => pathname === a && subir()}
          >
            <Icono aria-hidden="true" />
            <span className={styles.nombre}>{nombre}</span>
          </NavLink>
        ))}
        <NavLink
          to="/mas"
          className={`${styles.enlace} ${styles.soloMovil} pressable`}
          aria-current={enMas ? 'page' : undefined}
          data-actual={enMas || undefined}
        >
          <IconDots aria-hidden="true" />
          <span className={styles.nombre}>Más</span>
        </NavLink>
      </div>
      {DE_MAS.map((grupo) => (
        <div key={grupo[0]?.a} className={styles.grupo}>
          {grupo.map(({ a, nombre, Icono }) => (
            <NavLink key={a} to={a} className={`${styles.enlace} pressable`}>
              <Icono aria-hidden="true" />
              <span className={styles.nombre}>{nombre}</span>
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  )
}
