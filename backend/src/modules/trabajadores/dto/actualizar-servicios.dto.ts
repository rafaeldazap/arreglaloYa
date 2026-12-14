import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsInt, Min } from 'class-validator';

// Especialidades (categorías) y zonas donde el trabajador ofrece sus servicios
export class ActualizarServiciosDto {
  @ApiProperty({ example: [1, 2], type: [Number] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Elige al menos una especialidad' })
  @IsInt({ each: true })
  @Min(1, { each: true })
  categoriasIds: number[];

  @ApiProperty({ example: [1, 3], type: [Number] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Elige al menos una zona' })
  @IsInt({ each: true })
  @Min(1, { each: true })
  zonasIds: number[];
}
