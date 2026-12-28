const MINUTO = 60_000
const HORA = 60 * MINUTO
const DIA = 24 * HORA

/** `recién`, `hace 5 minutos`, `hace 3 horas`, `el 21/12` */
export function haceCuanto(cuando: number, ahora = Date.now()): string {
  const paso = ahora - cuando
  const de = (n: number, uno: string, varios: string) => `hace ${n} ${n === 1 ? uno : varios}`
  if (paso < 2 * MINUTO) return 'recién'
  if (paso < HORA) return de(Math.floor(paso / MINUTO), 'minuto', 'minutos')
  if (paso < DIA) return de(Math.floor(paso / HORA), 'hora', 'horas')
  return `el ${new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit' }).format(cuando)}`
}
