/** Lo mínimo que ocupa un teclado en pantalla. Menos que eso es la barra del navegador. */
const TECLADO_MIN_PX = 150

/**
 * Marca la página mientras el teclado del teléfono está abierto. En iPhone el teclado no achica la
 * página: la corre, y lo que está fijo abajo aparece flotando en el medio. Con esta marca los estilos
 * lo ocultan, como en cualquier app.
 */
export function seguirTeclado() {
  const vista = window.visualViewport
  if (!vista) return

  const mirar = () => {
    // Al acercar la pantalla con dos dedos también se ve menos, pero no hay teclado.
    const seVe = vista.height * vista.scale
    const abierto = document.documentElement.clientHeight - seVe > TECLADO_MIN_PX
    document.documentElement.toggleAttribute('data-teclado', abierto)
  }
  mirar()
  vista.addEventListener('resize', mirar)
  return () => {
    vista.removeEventListener('resize', mirar)
    document.documentElement.removeAttribute('data-teclado')
  }
}
