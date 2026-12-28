/** `1 boleta`, `3 boletas`. El número no se separa de lo que cuenta. */
export const plural = (n: number, uno: string, varios = `${uno}s`) =>
  `${n}\u00a0${n === 1 ? uno : varios}`
