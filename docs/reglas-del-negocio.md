# Reglas del negocio

Los ejemplos con números están en `pruebas/`.

## Movimientos
- **Período:** el mes al que corresponde; no cambia aunque se pague después. **Fecha:** el día en que se movió la plata; define en qué mes cuenta para la caja.
- **Estados:** Pendiente, Cobrado, Pagado y Anulado. "Debe" (desde el día 10) y "Vencido" se calculan.
- **Unidad de un gasto:** a qué parte de la propiedad corresponde, no quién paga.
- **Montos sin centavos,** salvo el de la boleta.

## Cobros
- **Parcial:** el movimiento se parte. Lo pagado queda con su fecha y su cuenta; el saldo sigue pendiente.
- **Mixto:** se reparte del concepto más viejo al más nuevo, primero banco y después efectivo.
- **Compensar:** lo que se le debe a esa persona se descuenta, aunque no entre plata. Quedan los dos movimientos enteros. Si uno debe más, la diferencia sigue pendiente.
- **Si sobra,** solo se cobra si va a ajuste.

## Cierre
- **Lo que tiene que coincidir es el total.** La plata va y viene entre el banco y el efectivo sin registrarse, y la app lo acomoda por dentro.
- La diferencia, al cerrar, va a un ajuste. Los ajustes no aparecen en el resumen.
- **Cierre anticipado:** lo que se mueve después de cerrar, con fecha de ese mes, se registra el 1° del siguiente con el día real anotado.
- Un mes cerrado queda bloqueado: para tocarlo hay que confirmarlo. Se puede reabrir solo el último.

## Reparto de servicios
- **Luz:** cada depto paga el 100% de su boleta. **Agua:** 20% por depto ocupado y la casa el resto.
- **Gas:** el cargo fijo se divide en 4. El consumo, por puntos × días según quién vive en cada unidad.
- Se redondea a $1.000 para arriba. Al inquilino se le muestra solo el total.
- Los servicios corren desde el día de entrada. Si hubo dos inquilinos, cada uno paga sus días; el del relevo, el que entra.

## Alquileres
- **Con índice:** ICL cada 4 meses, redondeado al mil más cercano, propuesto desde 10 días antes.
- **Con inmobiliaria:** varios contratos en una unidad, cada uno por el neto que transfiere.
- El primer mes se cobra entero o medio; el último, entero.
- **Liquidación de salida:** se cobra un estimado de lo que falta llegar. Si después da distinto, la diferencia es de la casa.

## Boletas
- Nada entra a las cuentas hasta aceptarlo. Lo que no se puede leer se muestra con el motivo: no se inventan montos.
- Si un proveedor bloquea las descargas automáticas, no se esquiva: se arma con el mail y se pide el PDF solo si puede cambiar la plata.
