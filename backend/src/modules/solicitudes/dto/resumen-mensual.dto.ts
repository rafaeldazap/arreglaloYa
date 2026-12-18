import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

// Query opcional de GET /solicitudes/resumen-mensual. Sin valores se usa el mes actual (hora de Bolivia).
export class ResumenMensualDto {
  @ApiPropertyOptional({ example: 12, minimum: 1, maximum: 12, description: 'Mes (1-12). Por defecto, el actual' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El mes debe ser un número entero' })
  @Min(1, { message: 'El mes debe estar entre 1 y 12' })
  @Max(12, { message: 'El mes debe estar entre 1 y 12' })
  mes?: number;

  @ApiPropertyOptional({ example: 2026, minimum: 2024, description: 'Año. Por defecto, el actual' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El año debe ser un número entero' })
  @Min(2024, { message: 'El año debe ser 2024 o posterior' })
  anio?: number;
}
