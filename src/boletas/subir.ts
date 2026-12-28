import type { Almacen } from '../almacen/almacen.ts'
import { avisar } from '../comun/avisos.ts'
import { plural } from '../dominio/textos.ts'

/** Un documento de Firestore entra hasta 1 MB, y en base64 un archivo ocupa un tercio más. */
const MAXIMO = 740_000

const enBase64 = (archivo: File) =>
  new Promise<string>((listo, mal) => {
    const lector = new FileReader()
    lector.onload = () => listo(String(lector.result).split(',')[1] ?? '')
    lector.onerror = () => mal(lector.error)
    lector.readAsDataURL(archivo)
  })

/** Manda los PDF al script, que los lee, los guarda en Drive y completa la boleta. */
export async function subirPdf(almacen: Almacen, archivos: Iterable<File>) {
  const todos = [...archivos]
  const pdf = todos.filter((a) => a.type === 'application/pdf' || /\.pdf$/i.test(a.name))
  const grandes = pdf.filter((a) => a.size > MAXIMO)
  const van = pdf.filter((a) => a.size <= MAXIMO)
  if (pdf.length < todos.length) avisar({ texto: 'Solo se pueden subir PDF.', esError: true })
  if (grandes.length) {
    avisar({
      texto: `${grandes.map((a) => a.name).join(', ')}: es demasiado pesado (hasta 700 KB).`,
      esError: true,
    })
  }
  try {
    for (const archivo of van) {
      await almacen.pedir({ tipo: 'pdf', nombre: archivo.name, pdf: await enBase64(archivo) })
    }
    if (van.length) avisar({ texto: `${plural(van.length, 'PDF enviado', 'PDF enviados')}` })
  } catch (error) {
    avisar({
      texto: error instanceof Error ? error.message : 'No se pudo mandar el PDF.',
      esError: true,
    })
  }
}
