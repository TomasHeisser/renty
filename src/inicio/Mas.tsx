import { IconChevronRight } from '@tabler/icons-react'
import { Link } from 'react-router'
import { Grupo, libro } from '../comun/libro.tsx'
import { DE_MAS } from '../navegacion/Navegacion.tsx'
import { Pagina } from '../navegacion/Pagina.tsx'
import { desdeAca } from '../navegacion/Volver.tsx'
import styles from './Mas.module.css'

/** Lo que no entra en la barra del teléfono. En la computadora está todo en el menú. */
export function Mas() {
  return (
    <Pagina titulo="Más">
      <div className={libro.pagina}>
        {DE_MAS.map((grupo) => (
          <Grupo key={grupo[0]?.a}>
            {grupo.map(({ a, nombre, Icono }) => (
              <Link
                key={a}
                to={a}
                state={desdeAca}
                className={`${libro.renglon} ${styles.renglon} pressable-row`}
              >
                <Icono aria-hidden="true" className={styles.icono} />
                <span className={libro.que}>{nombre}</span>
                <IconChevronRight aria-hidden="true" size={18} className={libro.flecha} />
              </Link>
            ))}
          </Grupo>
        ))}
      </div>
    </Pagina>
  )
}
