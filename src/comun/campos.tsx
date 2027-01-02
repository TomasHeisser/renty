import { IconChevronDown, IconSearch, IconX } from '@tabler/icons-react'
import {
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  useId,
  useRef,
} from 'react'
import { CampoPlata, type CampoPlataProps } from './CampoPlata.tsx'
import styles from './campos.module.css'

export { styles as campos }

export function Problema({ id, children }: { id?: string; children?: ReactNode }) {
  return (
    <p id={id} className={styles.problema} role="alert">
      {children}
    </p>
  )
}

type Comun = {
  nombre: string
  problema?: string | undefined
  ayuda?: ReactNode
}

const usarIds = (id: string, problema?: string) => ({
  id,
  'aria-invalid': Boolean(problema) || undefined,
  'aria-describedby': `${id}-p`,
})

function Fila({
  id,
  nombre,
  problema,
  ayuda,
  children,
}: Comun & { id: string; children: ReactNode }) {
  return (
    <div className={styles.fila}>
      <label className={styles.nombre} htmlFor={id}>
        {nombre}
      </label>
      {children}
      {ayuda && <p className={styles.ayuda}>{ayuda}</p>}
      <Problema id={`${id}-p`}>{problema}</Problema>
    </div>
  )
}

type Escribible = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  valor: string
  alCambiar: (valor: string) => void
}

export function FilaTexto({
  nombre,
  problema,
  ayuda,
  valor,
  alCambiar,
  ...campo
}: Comun & Escribible) {
  const id = useId()
  return (
    <Fila id={id} nombre={nombre} problema={problema} ayuda={ayuda}>
      <input
        className={styles.control}
        autoComplete="off"
        {...usarIds(id, problema)}
        {...campo}
        value={valor}
        onChange={(evento) => alCambiar(evento.target.value)}
      />
    </Fila>
  )
}

/** Una fecha: en el teléfono abre el calendario, y en la computadora también se escribe. */
export const FilaFecha = (props: Omit<Comun & Escribible, 'type'>) => (
  <FilaTexto {...props} type="date" />
)

export function FilaPlata({
  nombre,
  problema,
  ayuda,
  ...campo
}: Comun & Omit<CampoPlataProps, 'id' | 'className'>) {
  const id = useId()
  return (
    <Fila id={id} nombre={nombre} problema={problema} ayuda={ayuda}>
      <CampoPlata
        className={styles.control}
        placeholder="$0"
        {...usarIds(id, problema)}
        {...campo}
      />
    </Fila>
  )
}

export type OpcionLista = readonly [valor: string, texto: string]

export function FilaElegir({
  nombre,
  problema,
  ayuda,
  opciones,
  valor,
  alCambiar,
  ...campo
}: Comun &
  Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'> & {
    opciones: OpcionLista[]
    valor: string
    alCambiar: (valor: string) => void
  }) {
  const id = useId()
  return (
    <Fila id={id} nombre={nombre} problema={problema} ayuda={ayuda}>
      <div className={styles.elegir}>
        <select
          className={styles.control}
          {...usarIds(id, problema)}
          {...campo}
          value={valor}
          onChange={(evento) => alCambiar(evento.target.value)}
        >
          {opciones.map(([opcion, texto]) => (
            <option key={opcion} value={opcion}>
              {texto}
            </option>
          ))}
        </select>
        <IconChevronDown aria-hidden="true" size={18} />
      </div>
    </Fila>
  )
}

export function FilaLarga({
  nombre,
  valor,
  alCambiar,
  ayuda,
}: Comun & { valor: string; alCambiar: (valor: string) => void }) {
  const id = useId()
  return (
    <Fila id={id} nombre={nombre} ayuda={ayuda}>
      <textarea
        id={id}
        className={styles.largo}
        value={valor}
        rows={2}
        onChange={(evento) => alCambiar(evento.target.value)}
      />
    </Fila>
  )
}

type OpcionesProps<V extends string> = {
  nombre: string
  opciones: readonly (readonly [V, ReactNode])[]
  valor: V | ''
  alCambiar: (valor: V) => void
  problema?: string | undefined
}

/** Un selector con todo a la vista, para dos a cuatro opciones cortas. */
export function Opciones<V extends string>({
  nombre,
  opciones,
  valor,
  alCambiar,
  problema,
}: OpcionesProps<V>) {
  const id = useId()
  return (
    <fieldset className={styles.grupo} aria-describedby={`${id}-p`}>
      <legend className="visually-hidden">{nombre}</legend>
      <div className={styles.riel}>
        {opciones.map(([opcion, texto]) => (
          <label key={opcion} className={`${styles.opcion} pressable-row`}>
            <input
              className={styles.radio}
              type="radio"
              name={id}
              aria-invalid={Boolean(problema) || undefined}
              checked={opcion === valor}
              onChange={() => alCambiar(opcion)}
            />
            {texto}
          </label>
        ))}
      </div>
      <Problema id={`${id}-p`}>{problema}</Problema>
    </fieldset>
  )
}

export const FilaOpciones = <V extends string>(props: OpcionesProps<V> & { ayuda?: ReactNode }) => (
  <div className={styles.fila}>
    <span className={styles.nombre} aria-hidden="true">
      {props.nombre}
    </span>
    <Opciones {...props} />
    {props.ayuda && <p className={styles.ayuda}>{props.ayuda}</p>}
  </div>
)

export function FilaSiNo({
  nombre,
  valor,
  alCambiar,
  ayuda,
}: Comun & { valor: boolean; alCambiar: (valor: boolean) => void }) {
  const id = useId()
  return (
    <Fila id={id} nombre={nombre} ayuda={ayuda}>
      <input
        id={id}
        type="checkbox"
        role="switch"
        aria-checked={valor}
        className={styles.interruptor}
        checked={valor}
        onChange={(evento) => alCambiar(evento.target.checked)}
      />
    </Fila>
  )
}

/** El monto principal de una pantalla. */
export function MontoPrincipal({
  nombre = 'Monto',
  problema,
  valor,
  ...campo
}: { nombre?: string; problema?: string | undefined } & Omit<CampoPlataProps, 'id' | 'className'>) {
  const id = useId()
  return (
    <div
      className={styles.principal}
      data-mal={problema ? true : undefined}
      style={{ '--largo': Math.max(valor.length + 1, 6) } as CSSProperties}
    >
      <label htmlFor={id}>{nombre}</label>
      <CampoPlata placeholder="$0" {...usarIds(id, problema)} valor={valor} {...campo} />
      <Problema id={`${id}-p`}>{problema}</Problema>
    </div>
  )
}

export function Buscar({
  valor,
  alCambiar,
  nombre,
}: {
  valor: string
  alCambiar: (valor: string) => void
  nombre: string
}) {
  const campo = useRef<HTMLInputElement>(null)
  return (
    <search className={styles.buscar}>
      <IconSearch aria-hidden="true" size={18} />
      <input
        ref={campo}
        type="search"
        aria-label={nombre}
        placeholder="Buscar"
        autoComplete="off"
        enterKeyHint="search"
        value={valor}
        onChange={(evento) => alCambiar(evento.target.value)}
        onKeyDown={(evento) => evento.key === 'Enter' && evento.currentTarget.blur()}
      />
      {valor && (
        <button
          type="button"
          className={styles.limpiar}
          aria-label="Borrar lo buscado"
          onClick={() => {
            alCambiar('')
            campo.current?.focus()
          }}
        >
          <IconX aria-hidden="true" size={18} />
        </button>
      )}
    </search>
  )
}

/** Guardar, siempre a la vista. Dice por qué no se puede, si no se puede. */
export function Pie({
  texto,
  resumen,
  falta,
  incompleto,
  ocupado,
  deshabilitado,
  children,
}: {
  texto: string
  resumen?: ReactNode
  /** Qué falta para poder guardar. */
  falta?: string | undefined
  /** Se ve apagado, pero se puede tocar: lleva a lo que falta. */
  incompleto?: boolean | undefined
  ocupado?: boolean | undefined
  deshabilitado?: boolean | undefined
  children?: ReactNode
}) {
  return (
    <div className={styles.pie}>
      {resumen && <div className={styles.resumen}>{resumen}</div>}
      {falta && <p className={styles.falta}>{falta}</p>}
      <button
        type="submit"
        className={styles.guardar}
        disabled={ocupado || deshabilitado}
        aria-disabled={incompleto || undefined}
        aria-busy={ocupado || undefined}
      >
        {ocupado ? 'Guardando…' : texto}
      </button>
      {children}
    </div>
  )
}

/** Lleva al primer dato que falta corregir. Se llama después de mostrar los problemas. */
export function irAlPrimerProblema(form: HTMLFormElement) {
  requestAnimationFrame(() =>
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus({ preventScroll: false }),
  )
}
