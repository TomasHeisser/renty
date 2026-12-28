/**
 * Pide que el navegador no borre los datos de Renty cuando le falta espacio: puede haber cambios que
 * todavía no llegaron al servidor. Si no lo concede, todo sigue igual.
 */
export function conservarDatos() {
  // No existe en navegadores viejos ni fuera de una conexión segura.
  navigator.storage?.persist?.().catch(() => {})
}
