import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { EsDocumento } from '../../../common/validators/documento.validator';

// El trabajador observado vuelve a subir los documentos que el administrador le pidió corregir
export class ActualizarDocumentosDto {
  @ApiPropertyOptional({ description: 'Foto o PDF del carnet de identidad (base64 o URL)' })
  @IsOptional()
  @EsDocumento('urlCi')
  urlCi?: string;

  @ApiPropertyOptional({ description: 'Certificado de antecedentes (base64 o URL)' })
  @IsOptional()
  @EsDocumento('urlAntecedentes')
  urlAntecedentes?: string;

  @ApiPropertyOptional({ description: 'Respaldo de experiencia (base64 o URL)' })
  @IsOptional()
  @EsDocumento('urlExperiencia')
  urlExperiencia?: string;
}
