import { Icono } from '../comun/Icono.tsx'
import { Grupo, libro, Renglon } from '../comun/libro.tsx'
import { DE_MAS } from '../navegacion/Navegacion.tsx'
import { Pagina } from '../navegacion/Pagina.tsx'

/** Lo que no entra en la barra del teléfono. En la computadora está todo en el menú. */
export function Mas() {
  return (
    <Pagina titulo="Más">
      <div className={libro.pagina}>
        {DE_MAS.map((grupo) => (
          <Grupo key={grupo[0]?.a}>
            {grupo.map(({ a, nombre, Icono: dibujo, matiz }) => (
              <Renglon
                key={a}
                icono={<Icono de={dibujo} matiz={matiz} />}
                titulo={nombre}
                a={a}
                flecha
              />
            ))}
          </Grupo>
        ))}
      </div>
    </Pagina>
  )
}
