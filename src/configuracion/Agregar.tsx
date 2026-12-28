import { IconPlus } from '@tabler/icons-react'
import { Link } from 'react-router'
import estilos from '../contratos/Contratos.module.css'
import { desdeAca } from '../navegacion/Volver.tsx'

export const Agregar = ({ a, texto }: { a: string; texto: string }) => (
  <div>
    <Link to={a} state={desdeAca} className={`${estilos.nuevo} pressable`}>
      <IconPlus aria-hidden="true" size={20} />
      {texto}
    </Link>
  </div>
)
