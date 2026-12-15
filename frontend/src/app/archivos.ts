// Lectura de archivos que el usuario elige en un <input type="file">, para enviarlos al backend en base64

const MAX_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

function leerComoDataUrl(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error('No se pudo leer el archivo'));
    lector.onload = () => resolve(lector.result as string);
    lector.readAsDataURL(archivo);
  });
}

// Reduce una imagen a un ancho/alto máximo y la convierte a JPEG (pesa mucho menos)
export async function achicarImagen(archivo: File, maximo = 800, calidad = 0.7): Promise<string> {
  const original = await leerComoDataUrl(archivo);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('El archivo no es una imagen válida'));
    img.onload = () => {
      const escala = Math.min(1, maximo / Math.max(img.width, img.height));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(img.width * escala);
      lienzo.height = Math.round(img.height * escala);
      lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height);
      resolve(lienzo.toDataURL('image/jpeg', calidad));
    };
    img.src = original;
  });
}

// Documento de verificación: imagen (se comprime) o PDF (hasta 2 MB)
export async function leerDocumento(archivo: File): Promise<string> {
  if (archivo.type.startsWith('image/')) return achicarImagen(archivo, 1400, 0.8);
  if (archivo.type === 'application/pdf') {
    if (archivo.size > MAX_PDF_BYTES) throw new Error(`"${archivo.name}" pesa más de 2 MB`);
    return leerComoDataUrl(archivo);
  }
  throw new Error(`"${archivo.name}" debe ser una imagen o un PDF`);
}

// Abre un documento en base64 en una pestaña nueva (los navegadores no permiten abrir "data:" directamente)
export async function abrirDocumento(dataUrlOUrl: string) {
  if (!dataUrlOUrl.startsWith('data:')) {
    window.open(dataUrlOUrl, '_blank', 'noopener');
    return;
  }
  const blob = await (await fetch(dataUrlOUrl)).blob();
  window.open(URL.createObjectURL(blob), '_blank', 'noopener');
}
