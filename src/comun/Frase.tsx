import { type InputHTMLAttributes, type ReactNode, useId } from 'react'
import { type OpcionLista, Problema } from './campos.tsx'
import styles from './Frase.module.css'

/** Un formulario corto escrito como una frase: las palabras subrayadas se cambian ahí mismo. */
export function Frase({ children, ayuda }: { children: ReactNode; ayuda?: ReactNode }) {
  return (
    <div className={styles.frase}>
      {children}
      {ayuda && <p className={styles.ayuda}>{ayuda}</p>}
    </div>
  )
}

/** Lo que se lee. Los problemas van aparte, abajo, y cada hueco apunta al suyo. */
export const Texto = ({ children }: { children: ReactNode }) => (
  <div className={styles.texto}>{children}</div>
)

/** Un identificador por hueco, para unirlo con su problema. */
export function useHuecos<K extends string>(...nombres: K[]) {
  const id = useId()
  return Object.fromEntries(nombres.map((n) => [n, `${id}-${n}`])) as Record<K, string>
}

type Comun = {
  id: string
  /** Lo que anuncia un lector de pantalla. */
  nombre: string
  valor: string
  alCambiar: (valor: string) => void
  problema?: string | undefined
}

const atributos = ({ id, nombre, problema }: Comun) => ({
  id,
  'aria-label': nombre,
  'aria-invalid': Boolean(problema) || undefined,
  'aria-describedby': `${id}-p`,
})

export function HuecoTexto({
  placeholder,
  autoCapitalize,
  ...hueco
}: Comun & Pick<InputHTMLAttributes<HTMLInputElement>, 'placeholder' | 'autoCapitalize'>) {
  return (
    <span
      className={`${styles.hueco} ${styles.escribir}`}
      data-mal={hueco.problema ? true : undefined}
    >
      <span className={styles.visible} aria-hidden="true">
        {hueco.valor || placeholder}
      </span>
      <input
        {...atributos(hueco)}
        size={1}
        autoComplete="off"
        placeholder={placeholder}
        autoCapitalize={autoCapitalize}
        value={hueco.valor}
        onChange={(evento) => hueco.alCambiar(evento.target.value)}
      />
    </span>
  )
}

export const HuecoFecha = (hueco: Comun) => (
  <span className={styles.hueco} data-mal={hueco.problema ? true : undefined}>
    <input
      {...atributos(hueco)}
      type="date"
      value={hueco.valor}
      onChange={(evento) => hueco.alCambiar(evento.target.value)}
    />
  </span>
)

/** Se ve la palabra elegida, y al tocarla se abre la lista del dispositivo. */
export function HuecoElegir({ opciones, ...hueco }: Comun & { opciones: OpcionLista[] }) {
  return (
    <span
      className={styles.hueco}
      data-vacio={!hueco.valor || undefined}
      data-mal={hueco.problema ? true : undefined}
    >
      <span className={styles.visible} aria-hidden="true">
        {opciones.find(([opcion]) => opcion === hueco.valor)?.[1]}
      </span>
      <select
        {...atributos(hueco)}
        value={hueco.valor}
        onChange={(evento) => hueco.alCambiar(evento.target.value)}
      >
        {opciones.map(([opcion, texto]) => (
          <option key={opcion} value={opcion}>
            {texto}
          </option>
        ))}
      </select>
    </span>
  )
}

export const ProblemaDe = ({ id, children }: { id: string; children?: ReactNode }) => (
  <Problema id={`${id}-p`}>{children}</Problema>
)
