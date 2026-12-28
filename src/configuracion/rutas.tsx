import { Route } from 'react-router'
import { Categorias, UnaCategoria } from './Categorias.tsx'
import { OcupacionDeUnidades, UnaOcupacion } from './Ocupacion.tsx'
import { Reparto } from './Reparto.tsx'
import { Seguros, UnSeguro } from './Seguros.tsx'
import { UnaUnidad, Unidades } from './Unidades.tsx'

export const rutasDeConfiguracion = (
  <>
    <Route path="/configuracion/categorias" element={<Categorias />} />
    <Route path="/configuracion/categorias/:nombre" element={<UnaCategoria />} />
    <Route path="/configuracion/unidades" element={<Unidades />} />
    <Route path="/configuracion/unidades/:nombre" element={<UnaUnidad />} />
    <Route path="/configuracion/reparto" element={<Reparto />} />
    <Route path="/configuracion/ocupacion" element={<OcupacionDeUnidades />} />
    <Route path="/configuracion/ocupacion/:id" element={<UnaOcupacion />} />
    <Route path="/configuracion/seguros" element={<Seguros />} />
    <Route path="/configuracion/seguros/:id" element={<UnSeguro />} />
  </>
)
