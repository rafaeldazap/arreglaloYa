import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';
import { HORAS_MAXIMAS, HORAS_MINIMAS, TARIFA_MAXIMA, TARIFA_MINIMA } from '../../../common/utils/presupuesto';

// GET /trabajadores/:id/presupuesto?horas=3
export class CalcularPresupuestoQueryDto {
  @ApiProperty({ example: 3, description: 'Horas estimadas del servicio (de 0.5 a 12, de media en media hora)' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Las horas deben ser un número' })
  @Min(HORAS_MINIMAS, { message: `Las horas deben ser al menos ${HORAS_MINIMAS}` })
  @Max(HORAS_MAXIMAS, { message: `Las horas no pueden ser más de ${HORAS_MAXIMAS}` })
  horas: number;
}

// PATCH /trabajadores/mi-perfil/tarifa
export class ActualizarTarifaDto {
  @ApiProperty({ example: 60, description: 'Precio por hora en Bs' })
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El precio por hora debe ser un número con hasta 2 decimales' })
  @Min(TARIFA_MINIMA, { message: `El precio por hora debe ser al menos Bs ${TARIFA_MINIMA}` })
  @Max(TARIFA_MAXIMA, { message: `El precio por hora no puede ser más de Bs ${TARIFA_MAXIMA}` })
  tarifaHora: number;
}
