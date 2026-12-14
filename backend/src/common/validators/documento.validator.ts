import { applyDecorators } from '@nestjs/common';
import { Matches, MaxLength } from 'class-validator';

// Un documento puede ser una URL (http/https) o el archivo en base64 (imagen JPG/PNG/WEBP o PDF).
export const PATRON_DOCUMENTO = /^(https?:\/\/|data:(image\/(png|jpe?g|webp)|application\/pdf);base64,)/;
// ~2 MB de archivo ocupan ~2,7 millones de caracteres en base64
export const MAX_CARACTERES_DOCUMENTO = 2_800_000;

export function EsDocumento(nombre: string) {
  return applyDecorators(
    Matches(PATRON_DOCUMENTO, {
      message: `${nombre} debe ser una imagen (JPG, PNG, WEBP), un PDF o una URL http(s)`,
    }),
    MaxLength(MAX_CARACTERES_DOCUMENTO, { message: `${nombre} no debe pesar más de 2 MB` }),
  );
}
