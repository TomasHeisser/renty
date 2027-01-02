# Seguridad y privacidad

| Riesgo | Qué lo evita |
|---|---|
| Entra otra persona | Las reglas de Firestore aceptan una sola cuenta de Google, con el mail verificado. Todo lo demás queda negado, con pruebas |
| Un dato inválido o manipulado | Las reglas validan la forma, el rango y el tamaño de cada dato, además de la app |
| Dos dispositivos se pisan | Cada cambio dice de qué versión parte. Si otro guardó antes, se rechaza entero y la app avisa |
| Código ajeno en la página | Política de contenido estricta, sin scripts de terceros salvo el ingreso de Google |
| Una dependencia vulnerable | Versiones fijadas, Dependabot, CodeQL y rechazo de las que traen fallas altas |
| Se filtra un dato propio | Los datos propios se ponen al publicar y nunca están en el código. GitHub bloquea las claves al subir |
| Se borra algo por error | Todo se puede deshacer, borrar deja una marca y hay un respaldo por día, con su fecha |
| El script toca de más en el mail | Solo lee los mails de los proveedores y les pone una etiqueta. Nunca borra ni manda |
| Un texto se vuelve fórmula en el respaldo | Se guarda siempre como texto |

La configuración web de Firebase no es secreta: viaja en la página. El acceso lo controlan el ingreso y las reglas. Igual queda fuera del repositorio.

Los índices (ICL y precios) se leen de fuentes públicas, sin mandarles ningún dato.

Hay dos proyectos de Firebase: uno con datos inventados y el real.
