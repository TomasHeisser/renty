# Decisiones

De la más nueva a la más vieja.

## 02/01/2027 — Nuevo aspecto
- Fondo de un color parejo, tarjetas casi blancas y el saldo sin tarjeta, como dato principal. El durazno es solo del botón de cargar; el verde, de lo que entró; el rojo, de lo que se debe o venció.
- La barra del teléfono conserva los nombres, las deudas van en lista y la letra es la del sistema: se entiende sin adivinar, no esconde a nadie y abre al instante.
- Un gasto se carga como una frase. Cobrar sigue en renglones, porque puede entrar banco y efectivo a la vez.
- Una boleta sin avisos se acepta desde la lista, que muestra cómo se reparte. Si hay algo para leer, hay que abrirla.

## 02/01/2027 — Cobros de menos, y entradas y salidas cargadas tarde
- Al bajar un cobro, la app propone dejar pendiente lo que falta. Si fue una rebaja, se destilda.
- Una entrada o una salida cargada tarde corrige los servicios ya aceptados de esa persona, también el gas. La diferencia la pone la casa: a los demás inquilinos no se les cambia un monto por algo que se cargó tarde.

## 02/01/2027 — Una copia del respaldo por día
- Una sola planilla no alcanzaba: un error que no se nota enseguida también llega al respaldo. Con copias fechadas se vuelve al día anterior al error.
- Son la excepción a "un solo ejemplar de cada archivo". Se conservan 30 días y la primera de cada mes; el script borra solo las que hizo.

## 02/01/2027 — Cerrar un mes ya terminado
- Se cuenta la plata que hay el día del cierre. Renty descuenta lo que se movió después de fin de mes y compara con lo que tenía que haber ese día.

## 02/01/2027 — Corregir un pago en partes
- El total del concepto no cambia: lo que se corrige en una parte pasa al saldo pendiente.

## 28/12/2026 — Repositorio propio y público
- Renty reemplazó a una app en Google Apps Script sobre una planilla y compartía repositorio con ella. Se separó, sin el historial anterior, que tenía datos personales.
- La app ya estaba escrita: se incorporó por partes, con la fecha real de cada una.
- Los datos propios se ponen al publicar. El código que se publica es el mismo.

## 27/12/2026 — Firebase en lugar de la planilla
- Leer y escribir la planilla en cada paso era lo que hacía lenta a la app anterior. Firestore guarda en el dispositivo y sincroniza solo.
- Las cuentas se compararon con las de la app anterior con miles de casos al azar antes de reemplazarla.

## 27/12/2026 — Deshacer antes que confirmar
- Cobrar y pagar guardan directo, con Deshacer. Se confirma aparte solo lo delicado: cerrar o reabrir, tocar un mes cerrado, un sobrante a ajuste o que alguien se va.

## 27/12/2026 — Qué se puede sin señal
- Ver todo, cobrar, pagar y anotar. Cerrar un mes, aceptar boletas y cambiar contratos piden conexión, para no pisar lo hecho en otro dispositivo.

## 27/12/2026 — Un script de Google por detrás
- Gmail y Drive se leen desde la cuenta de quien la usa, sin un servidor propio ni claves guardadas. La app le deja pedidos en Firestore.
- El respaldo es una planilla que se actualiza todos los días, con una hoja por lista y otra oculta para restaurar. Además queda una copia por día con su fecha: las de los últimos 30 días y la primera de cada mes.
